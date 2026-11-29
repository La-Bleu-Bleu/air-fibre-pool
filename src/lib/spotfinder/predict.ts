import { angleDiff, inverse } from "./geo";
import {
  antennaAttenuation,
  classRank,
  earthBulge,
  foliageLoss,
  fresnelRadius,
  fresnelV,
  fspl,
  isViable,
  knifeEdgeLoss,
  NOISE_PER_RE_DBM,
  normalCdf,
  signalClass,
  ssEpre,
  type SignalClass,
} from "./rf";
import type { Obstacle, ObstructionHit, Scenario, Sector, SectorLink, SpotInput, SpotPrediction } from "./types";

/*
 * Prediction engine (PRD F-03, F-07, F-08). Physics baseline only (Stage 0): the PRD's ML residual
 * model would adjust these numbers once real install data exists.
 */

const CPE_GAIN_DBI = 8; // PRD assumption until the CPE datasheet arrives (A4)
const FLOOR_HEIGHT_M = 3;
const SPOT_HEIGHT_M = { floor: 0.2, table: 0.9, shelf: 1.8 } as const;
const INTERFERENCE_LOAD = 0.3; // neighbour cells assumed 30 % loaded (typical off-peak)
const MAX_RANGE_M = 10_000;

/** Receiver height above ground for a spot. */
export const rxHeight = (floor: number, height: SpotInput["height"] = "table") => floor * FLOOR_HEIGHT_M + SPOT_HEIGHT_M[height];

/** Monsoon months (PRD EC-2): south-west May–Sep, north-east Dec–Feb. */
export const isMonsoon = (date = new Date()) => [0, 1, 4, 5, 6, 7, 8, 11].includes(date.getMonth());

interface Edge {
  x: number; // distance from home (m)
  top: number; // effective top incl. earth bulge (m AMSL)
  obstacle: Obstacle;
}

/**
 * Multiple knife-edge diffraction, Deygout method (ITU-R P.526): find the edge with the largest v
 * between two endpoints, add its loss, then recurse on each side (two levels deep).
 */
function deygout(edges: Edge[], x0: number, h0: number, x1: number, h1: number, depth: number, hits: ObstructionHit[]): number {
  if (depth > 2 || edges.length === 0) return 0;
  let best: { edge: Edge; v: number } | null = null;
  for (const e of edges) {
    const d1 = e.x - x0, d2 = x1 - e.x;
    if (d1 <= 0 || d2 <= 0) continue;
    const lineH = h0 + ((h1 - h0) * d1) / (x1 - x0);
    const v = fresnelV(e.top - lineH, d1, d2);
    if (!best || v > best.v) best = { edge: e, v };
  }
  if (!best || best.v <= -0.78) return 0;
  const loss = knifeEdgeLoss(best.v);
  if (loss >= 1)
    hits.push({ label: best.edge.obstacle.label, type: best.edge.obstacle.type, distFromHomeM: best.edge.x, lossDb: loss });
  const left = edges.filter((e) => e.x < best.edge.x);
  const right = edges.filter((e) => e.x > best.edge.x);
  return (
    loss +
    deygout(left, x0, h0, best.edge.x, best.edge.top, depth + 1, hits) +
    deygout(right, best.edge.x, best.edge.top, x1, h1, depth + 1, hits)
  );
}

/** Outdoor signal from one sector at a given receiver height (PRD: RSRP = SS-EPRE + Gtx − Ltotal + Gcpe). */
export function linkFor(scenario: Scenario, sector: Sector, rxAglM: number, date = new Date()): SectorLink {
  const { distanceM: d } = inverse(scenario.home, sector.position);
  const { bearingDeg } = inverse(scenario.home, sector.position);
  const towerToHome = inverse(sector.position, scenario.home).bearingDeg;
  const rxH = scenario.homeGroundM + rxAglM;
  const txH = sector.groundM + sector.antennaHeightM;

  const elevationDeg = (Math.atan2(txH - rxH, d) * 180) / Math.PI;
  const depressionFromTower = -elevationDeg;
  const offBoresightDeg = Math.abs(angleDiff(towerToHome, sector.azimuthDeg));
  const gain = sector.beamGainDbi - antennaAttenuation(offBoresightDeg, depressionFromTower - sector.tiltDeg);

  const obstacles = scenario.obstacles[sector.id] ?? [];
  const hits: ObstructionHit[] = [];

  // Terrain and buildings: knife edges with earth bulge added (PRD F-03)
  const edges: Edge[] = obstacles
    .filter((o) => o.type !== "vegetation" && o.distFromHomeM > 0 && o.distFromHomeM < d)
    .map((o) => ({ x: o.distFromHomeM, top: o.topM + earthBulge(o.distFromHomeM, d - o.distFromHomeM), obstacle: o }));
  let diffraction = deygout(edges, 0, rxH, d, txH, 0, hits);

  // EC-1 urban canyon: a single-bounce reflection off nearby building faces can rescue a blocked path
  if (scenario.urbanCanyon && diffraction > 15) diffraction = Math.max(15, diffraction - 10);

  // Vegetation: foliage loss for the part of the canopy inside 60 % of the first Fresnel zone
  const wet = isMonsoon(date);
  let foliage = 0;
  let foliageOnPath = false;
  for (const o of obstacles.filter((o) => o.type === "vegetation" && o.distFromHomeM < d)) {
    const x = o.distFromHomeM;
    const lineH = rxH + ((txH - rxH) * x) / d;
    const r1 = fresnelRadius(x, d - x);
    const h = o.topM + earthBulge(x, d - x) - lineH;
    if (h <= -0.6 * r1) continue; // canopy well clear of the path
    foliageOnPath = true;
    const fraction = Math.min(1, (h + 0.6 * r1) / (0.6 * r1 + 4));
    const loss = foliageLoss((o.depthM ?? 10) * fraction, wet);
    foliage += loss;
    if (loss >= 1) hits.push({ label: o.label, type: "vegetation", distFromHomeM: x, lossDb: loss });
  }

  const outdoorRsrp = ssEpre(sector.totalPowerW) + gain - (fspl(d / 1000) + diffraction + foliage) + CPE_GAIN_DBI;
  return {
    sector,
    distanceM: d,
    bearingDeg,
    elevationDeg,
    offBoresightDeg,
    outdoorRsrp,
    obstructions: hits.sort((a, b) => b.lossDb - a.lossDb),
    foliageOnPath,
  };
}

/** Sectors within range, best predicted signal first (PRD F-02: don't rely on the nearest tower). */
export function rankSectors(scenario: Scenario, rxAglM: number, date = new Date()): SectorLink[] {
  return scenario.sectors
    .map((s) => linkFor(scenario, s, rxAglM, date))
    .filter((l) => l.distanceM <= MAX_RANGE_M)
    .sort((a, b) => b.outdoorRsrp - a.outdoorRsrp)
    .slice(0, 3);
}

export const nearestSector = (scenario: Scenario) =>
  scenario.sectors
    .map((s) => ({ s, d: inverse(scenario.home, s.position).distanceM }))
    .sort((a, b) => a.d - b.d)[0]?.s;

/** Building entry loss for a spot (ITU-R P.2109-style starting values, to be calibrated in the field). */
export function indoorLoss(spot: SpotInput) {
  let loss = 0;
  if (spot.window === "clear") loss += 4;
  else if (spot.window === "tinted") loss += 22; // metallised / tinted glazing
  else loss += 14; // exterior masonry wall
  if (spot.walls >= 1 && spot.window !== "none") loss += 7 * spot.walls; // walls in addition to the window
  if (spot.walls === 2 && spot.window === "none") loss += 9; // second (interior) wall
  if (spot.grille) loss += 2;
  if (spot.height === "floor") loss += 3; // furniture and people in the way
  if (spot.height === "shelf") loss -= 1;
  return loss;
}

/** Full prediction for one spot: serving signal, quality, class, calibrated-style confidence and reasons. */
export function predictSpot(scenario: Scenario, spot: SpotInput, date = new Date()): SpotPrediction {
  const rxAgl = rxHeight(spot.floor, spot.height);
  const links = rankSectors(scenario, rxAgl, date);
  const serving = links[0];
  const indoor = indoorLoss(spot);
  const rsrp = serving.outdoorRsrp - indoor;

  // SINR: serving signal over noise plus the other sectors' signals (same indoor loss), partly loaded
  const mw = (dbm: number) => 10 ** (dbm / 10);
  const interference = links.slice(1).reduce((s, l) => s + mw(l.outdoorRsrp - indoor) * INTERFERENCE_LOAD, 0);
  const sinr = Math.min(30, 10 * Math.log10(mw(rsrp) / (mw(NOISE_PER_RE_DBM) + interference)));

  // Uncertainty: physics baseline (~6 dB) + manual marking instead of a depth scan (Tier C, +2 dB),
  // + seasonal foliage, + stale tower data (PRD F-07)
  const stale = serving.sector.lastModifiedDaysAgo > 7;
  const rsrpSigma = 6 + 2 + (serving.foliageOnPath ? 1.5 : 0) + (stale ? 2 : 0);
  const confidence = normalCdf((rsrp + 95) / rsrpSigma) * normalCdf((sinr - 5) / 3);
  const cls = signalClass(rsrp, sinr);

  return {
    spot,
    link: serving,
    rsrp,
    sinr,
    rsrpSigma,
    cls,
    confidence,
    reasons: reasonsFor(serving, spot, scenario, sinr, date),
    tradeoff: tradeoffFor(spot),
    score: 0,
  };
}

function reasonsFor(link: SectorLink, spot: SpotInput, scenario: Scenario, sinr: number, date: Date): string[] {
  const out: string[] = [];
  const top = link.obstructions[0];
  const where = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
  if (!top || top.lossDb < 3) out.push("Clear path to the tower");
  else if (top.type === "terrain") out.push(`Blocked by ${top.label.toLowerCase()} ${where(top.distFromHomeM)} away`);
  else if (top.type === "building") out.push(`${top.label} ${where(top.distFromHomeM)} away is in the way`);
  else out.push(`${top.label} ${where(top.distFromHomeM)} away${isMonsoon(date) ? " (worse in the monsoon)" : ", seasonal"}`);
  const veg = link.obstructions.find((o) => o.type === "vegetation" && o !== top);
  if (veg) out.push(`${veg.label} ${where(veg.distFromHomeM)} away, seasonal`);
  if (scenario.urbanCanyon && top?.type === "building") out.push("Reflections off nearby buildings help a little");

  if (spot.window === "clear" && spot.walls === 0) out.push("Clear window facing the tower");
  else if (spot.window === "tinted") out.push("Tinted glass blocks a lot of signal");
  else if (spot.walls === 2) out.push("Two or more walls in the way");
  else if (spot.walls === 1 || spot.window === "none") out.push(spot.window === "none" ? "A wall in the way" : "One wall in the way");
  if (spot.grille) out.push("Window grille adds a little loss");
  if (spot.floor > 0 && (top?.type === "building" || top?.type === "terrain")) out.push(`Being on floor ${spot.floor} helps clear obstacles`);
  if (link.offBoresightDeg > 60) out.push("At the edge of the tower's coverage");
  if (sinr < 5) out.push("Other towers interfere here");
  return out.slice(0, 4);
}

function tradeoffFor(spot: SpotInput): string {
  if (!spot.socketNearby) return "No socket within 1.5 m, so you'd need an extension cable";
  if (spot.height === "floor") return "On the floor, so it's easy to knock over and signal is weaker";
  if (spot.window !== "none") return "Near a window: keep it out of direct sun and rain";
  if (spot.height === "shelf") return "Up high, out of the way, with good signal";
  return "Socket nearby and a stable surface";
}

// ─── Ranking (PRD F-08) ─────────────────────────────────────────────────────

export interface RankedResult {
  top: SpotPrediction[]; // 2–3 spots, best first
  viable: boolean; // false → no spot reached Good; show alternatives (AC-F08-4)
  warning?: string;
}

const W = { pViable: 0.5, sinr: 0.2, practicality: 0.2, aesthetic: 0.1 };

export function rankSpots(preds: SpotPrediction[]): RankedResult {
  const scored = preds.map((p) => {
    const practicality =
      (p.spot.socketNearby ? 1 : 0.3) * (p.spot.height === "table" ? 1 : p.spot.height === "shelf" ? 0.85 : 0.5);
    const normSinr = Math.max(0, Math.min(1, (p.sinr + 5) / 30));
    return { ...p, score: W.pViable * p.confidence + W.sinr * normSinr + W.practicality * practicality - W.aesthetic * 0 };
  });
  const byScore = (a: SpotPrediction, b: SpotPrediction) => b.score - a.score;
  // Hard filters: Good or better, and a socket within cable reach
  const viable = scored.filter((p) => isViable(p.cls)).sort(byScore);
  const withSocket = viable.filter((p) => p.spot.socketNearby);
  if (withSocket.length) return { top: [...withSocket, ...viable.filter((p) => !p.spot.socketNearby)].slice(0, 3), viable: true };
  if (viable.length)
    return { top: viable.slice(0, 3), viable: true, warning: "None of the good spots has a socket nearby, so you'll need an extension cable." };

  // Fallback: best marginal spot with a warning, otherwise nothing viable
  const marginal = scored.filter((p) => p.cls === "marginal").sort(byScore);
  if (marginal.length)
    return { top: marginal.slice(0, 2), viable: false, warning: "No spot reached Good. The best one is usable but may be inconsistent." };
  return { top: scored.sort((a, b) => classRank(b.cls) - classRank(a.cls) || b.rsrp - a.rsrp).slice(0, 1), viable: false };
}

// ─── Pre-sale eligibility (PRD F-11) ────────────────────────────────────────

export type Eligibility = "likely" | "possible" | "unlikely";

/** Address-only check: the best realistic spot per floor (a clear window facing the tower, table height). */
export function eligibility(scenario: Scenario, date = new Date()): { verdict: Eligibility; best: SpotPrediction; reason: string } {
  const candidates = Array.from({ length: Math.min(scenario.maxFloor, 3) + 1 }, (_, floor) =>
    predictSpot(scenario, { id: `f${floor}`, name: `Floor ${floor}`, floor, walls: 0, window: "clear", grille: false, height: "table", socketNearby: true }, date),
  );
  // Highest confidence wins; near-ties (within 2 points) go to the lowest floor, which is more practical
  const best = candidates.sort((a, b) => (Math.abs(b.confidence - a.confidence) > 0.02 ? b.confidence - a.confidence : a.spot.floor - b.spot.floor))[0];
  const verdict: Eligibility = isViable(best.cls) && best.confidence >= 0.65 ? "likely" : best.cls !== "not_viable" && best.confidence >= 0.25 ? "possible" : "unlikely";
  return { verdict, best, reason: best.reasons[0] };
}

export const CLASS_LABEL: Record<SignalClass, string> = {
  excellent: "Excellent",
  good: "Good",
  marginal: "Marginal",
  not_viable: "Not viable",
};
