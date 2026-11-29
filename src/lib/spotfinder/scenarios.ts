import { destination, inverse, type LatLng } from "./geo";
import type { Obstacle, Scenario, ScenarioId, Sector } from "./types";

/*
 * Demo tower data and path obstacles. There is no real tower database in the prototype, so each
 * scenario places towers and obstacles around the chosen home. The shapes match the PRD's D-01
 * fields, so a real site list can replace this later. Scenarios mirror the PRD edge cases (section 7).
 */

/** Fallback home when there's no GPS fix (Colombo 05). */
export const DEMO_HOME: LatLng = { lat: 6.8935, lng: 79.8558 };

/**
 * Demo scenarios, each at a fitting real place (matching the PRD's beta sampling strata, section 8.1).
 * Towers are placed inland of each home so none ends up offshore.
 */
export const SCENARIOS: { id: ScenarioId; name: string; blurb: string; home?: LatLng }[] = [
  { id: "auto", name: "My location", blurb: "Towers generated around where you are" },
  { id: "suburban", name: "Suburban home", blurb: "Nugegoda: the nearest tower isn't the best one", home: { lat: 6.8649, lng: 79.8997 } },
  { id: "urban", name: "Colombo high-rise", blurb: "Colombo 03: tall buildings next door", home: { lat: 6.9105, lng: 79.8545 } },
  { id: "foliage", name: "Monsoon trees", blurb: "Ratnapura: thick canopy, worse in wet months", home: { lat: 6.6828, lng: 80.3992 } },
  { id: "hill", name: "Hill country", blurb: "Kandy: a ridge hides the nearest tower", home: { lat: 7.2906, lng: 80.6337 } },
  { id: "noviable", name: "No good spot", blurb: "Remote valley: an honest 'won't work'", home: { lat: 6.3421, lng: 80.559 } },
];

export const scenarioHome = (id: ScenarioId) => SCENARIOS.find((s) => s.id === id)?.home;

interface SiteSpec {
  name: string;
  bearing: number; // from home
  distM: number;
  groundM: number;
  antennaM?: number;
  /** degrees the sector points away from facing the home (0 = home on boresight) */
  offBoresight?: number;
  tilt?: number;
  ageDays?: number;
  obstacles?: Obstacle[];
}

function build(id: ScenarioId, name: string, home: LatLng, homeGroundM: number, sites: SiteSpec[], extra: Partial<Scenario> = {}): Scenario {
  const sectors: Sector[] = [];
  const obstacles: Record<string, Obstacle[]> = {};
  sites.forEach((s, i) => {
    const position = destination(home, s.bearing, s.distM);
    const towardsHome = inverse(position, home).bearingDeg;
    const sector: Sector = {
      id: `S${i + 1}`,
      siteName: s.name,
      position,
      groundM: s.groundM,
      antennaHeightM: s.antennaM ?? 30,
      azimuthDeg: (towardsHome + (s.offBoresight ?? 0) + 360) % 360,
      tiltDeg: s.tilt ?? 4,
      totalPowerW: 200,
      beamGainDbi: 24,
      lastModifiedDaysAgo: s.ageDays ?? 2,
    };
    sectors.push(sector);
    obstacles[sector.id] = s.obstacles ?? [];
  });
  return { id, name, home, homeGroundM, sectors, obstacles, maxFloor: 3, ...extra };
}

const bldg = (distFromHomeM: number, topM: number, label: string): Obstacle => ({ type: "building", distFromHomeM, topM, label });
const trees = (distFromHomeM: number, topM: number, depthM: number, label = "Trees"): Obstacle => ({ type: "vegetation", distFromHomeM, topM, depthM, label });
const hill = (distFromHomeM: number, topM: number, label = "A hill"): Obstacle => ({ type: "terrain", distFromHomeM, topM, label });

export function buildScenario(id: ScenarioId, home: LatLng = DEMO_HOME): Scenario {
  switch (id) {
    case "suburban":
      return build("suburban", "Suburban home", home, 10, [
        { name: "Demo site A", bearing: 200, distM: 750, groundM: 10, offBoresight: 120, obstacles: [bldg(90, 17, "Neighbouring house")] },
        {
          name: "Demo site B",
          bearing: 45,
          distM: 1400,
          groundM: 10,
          obstacles: [bldg(150, 15, "Neighbouring house"), bldg(350, 20, "3-storey building"), trees(700, 26, 20, "Trees")],
        },
        { name: "Demo site C", bearing: 120, distM: 2600, groundM: 12, offBoresight: 15, obstacles: [bldg(500, 35, "Apartment block")] },
      ]);

    case "urban":
      return build(
        "urban",
        "Colombo high-rise",
        home,
        5,
        [
          { name: "Demo site A", bearing: 90, distM: 1200, groundM: 5, antennaM: 50, obstacles: [bldg(40, 35, "10-storey building"), bldg(400, 33, "Office tower")] },
          { name: "Demo site B", bearing: 165, distM: 900, groundM: 5, antennaM: 45, offBoresight: 35, obstacles: [bldg(60, 45, "13-storey building")] },
          { name: "Demo site C", bearing: 30, distM: 1600, groundM: 5, antennaM: 50, obstacles: [bldg(120, 40, "Hotel tower")] },
        ],
        { urbanCanyon: true, maxFloor: 9 },
      );

    case "foliage":
      return build("foliage", "Monsoon trees", home, 20, [
        { name: "Demo site A", bearing: 110, distM: 1100, groundM: 25, obstacles: [trees(40, 42, 35, "Coconut palms"), trees(350, 40, 60, "Rubber plantation")] },
        { name: "Demo site B", bearing: 250, distM: 2000, groundM: 22, offBoresight: 20, obstacles: [trees(120, 45, 80, "Forest patch")] },
      ]);

    case "hill":
      return build("hill", "Hill country", home, 500, [
        { name: "Demo site A (nearest)", bearing: 30, distM: 1600, groundM: 470, obstacles: [hill(800, 560, "A ridge")] },
        { name: "Demo site B", bearing: 210, distM: 3400, groundM: 640, tilt: 2, obstacles: [hill(1500, 560, "Tea estate slope")] },
        { name: "Demo site C", bearing: 120, distM: 2500, groundM: 480, obstacles: [hill(1100, 535, "A hill")] },
      ]);

    case "noviable":
      return build("noviable", "No good spot", home, 100, [
        { name: "Demo site A", bearing: 0, distM: 6500, groundM: 120, obstacles: [hill(2000, 260, "A ridge")] },
        { name: "Demo site B", bearing: 150, distM: 7500, groundM: 110, obstacles: [hill(1500, 280, "A hill")] },
        { name: "Demo site C", bearing: 260, distM: 8000, groundM: 130, obstacles: [hill(3000, 300, "Hills")] },
      ]);

    case "auto":
    default:
      return autoScenario(home);
  }
}

/** A plausible suburban layout generated from the location, so the same place always gives the same towers. */
function autoScenario(home: LatLng): Scenario {
  const rng = mulberry32(Math.round(home.lat * 1e4) * 73856093 ^ Math.round(home.lng * 1e4) * 19349663);
  const r = (min: number, max: number) => min + rng() * (max - min);
  const base = r(0, 360);
  const ground = Math.round(r(5, 40));
  return build("auto", "My location", home, ground, [
    {
      name: "Demo site A",
      bearing: base,
      distM: r(600, 1000),
      groundM: ground + r(-3, 3),
      offBoresight: r(80, 130), // nearest, but pointing elsewhere
      obstacles: [bldg(r(50, 120), ground + r(6, 10), "Neighbouring house")],
    },
    {
      name: "Demo site B",
      bearing: base + r(100, 160),
      distM: r(1100, 1900),
      groundM: ground + r(-3, 5),
      obstacles: [bldg(r(120, 220), ground + r(4, 6), "Neighbouring house"), trees(r(400, 900), ground + r(12, 18), r(10, 25), "Trees")],
    },
    {
      name: "Demo site C",
      bearing: base + r(200, 260),
      distM: r(2000, 3200),
      groundM: ground + r(-2, 8),
      offBoresight: r(0, 30),
      obstacles: [bldg(r(200, 600), ground + r(14, 25), "Apartment block")],
    },
  ]);
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
