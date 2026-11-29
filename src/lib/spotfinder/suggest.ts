import { angleDiff, compassWord } from "./geo";
import type { SpotInput } from "./types";

/*
 * Turning a room scan into suggested spots (PRD 3.1 step 6: "App suggests candidate spots automatically").
 *
 * The scan gives us, by compass direction: bright openings (likely windows or doorways, found from
 * brightness on the phone) and everyday objects recognised on the phone (TV, sofa, fridge…). We pair
 * those with the tower direction to guess what's between each spot and the tower, then let the user
 * confirm with one tap. Everything here is pure, so it's unit-tested.
 */

export interface RoomOpening {
  headingDeg: number;
  strength: number; // 0–1, how bright/open
}

export interface RoomObject {
  label: string; // COCO-SSD class, e.g. "tv", "couch", "refrigerator"
  headingDeg: number;
  score: number;
}

export interface RoomModel {
  openings: RoomOpening[];
  objects: RoomObject[];
  coverage: number; // 0–1 of the full turn that was scanned
  tooDark: boolean;
  source: "camera" | "sample";
}

export type SuggestionKind = "window" | "tv" | "sofa" | "table";

export interface Suggestion {
  id: string;
  kind: SuggestionKind;
  headingDeg: number;
  title: string;
  detail: string;
  spot: SpotInput;
  /** One-tap check, e.g. "Is this a window?" */
  question?: string;
}

const SOCKET_HINTS: Record<string, SuggestionKind> = { tv: "tv", couch: "sofa", "dining table": "table" };
const BLOCKERS = new Set(["refrigerator", "oven", "microwave"]);
const BLOCKER_NAME: Record<string, string> = { refrigerator: "fridge", oven: "oven", microwave: "microwave" };

/** How the tower direction relates to a spot: facing it, to the side, or behind. */
function relation(headingDeg: number, towerDeg: number) {
  const d = Math.abs(angleDiff(headingDeg, towerDeg));
  return d < 45 ? "towards" : d < 110 ? "side" : "away";
}

const relationWords = { towards: "towards the tower", side: "to the side of the tower", away: "away from the tower" } as const;

/** Walls between a spot and the tower, from where the spot is relative to the tower direction. */
function wallsFor(rel: ReturnType<typeof relation>, atWindow: boolean): Pick<SpotInput, "walls" | "window"> {
  if (atWindow && rel === "towards") return { walls: 0, window: "clear" };
  if (rel === "away") return { walls: 2, window: "none" };
  return { walls: 1, window: "none" };
}

export function suggestSpots(room: RoomModel, towerDeg: number, floor: number): { suggestions: Suggestion[]; cautions: string[] } {
  const candidates: Suggestion[] = [];

  // Windows: the best spot is usually a window facing the tower
  for (const o of [...room.openings].sort((a, b) => Math.abs(angleDiff(a.headingDeg, towerDeg)) - Math.abs(angleDiff(b.headingDeg, towerDeg)))) {
    const rel = relation(o.headingDeg, towerDeg);
    candidates.push({
      id: `win-${Math.round(o.headingDeg)}`,
      kind: "window",
      headingDeg: o.headingDeg,
      title: rel === "towards" ? "Window facing the tower" : "Window",
      detail: `To the ${compassWord(o.headingDeg)}, ${relationWords[rel]}`,
      question: "Is this a window?",
      spot: {
        id: `win-${Math.round(o.headingDeg)}`,
        name: rel === "towards" ? "Window facing the tower" : `${cap(compassWord(o.headingDeg))} window`,
        floor,
        grille: false,
        height: "table",
        socketNearby: false, // unknown: asked on the card
        ...wallsFor(rel, true),
      },
    });
  }

  // TV / sofa / dining table: there's usually a socket nearby
  for (const obj of room.objects) {
    const kind = SOCKET_HINTS[obj.label];
    if (!kind) continue;
    const rel = relation(obj.headingDeg, towerDeg);
    const name = kind === "tv" ? "By the TV" : kind === "sofa" ? "Sofa corner" : "Dining table";
    candidates.push({
      id: `${kind}-${Math.round(obj.headingDeg)}`,
      kind,
      headingDeg: obj.headingDeg,
      title: kind === "tv" ? "By the TV (sockets likely)" : kind === "sofa" ? "Sofa corner (sockets likely)" : "Dining table",
      detail: `To the ${compassWord(obj.headingDeg)}, ${relationWords[rel]}`,
      spot: { id: `${kind}-${Math.round(obj.headingDeg)}`, name, floor, grille: false, height: kind === "tv" ? "shelf" : "table", socketNearby: kind !== "table", ...wallsFor(rel, false) },
    });
  }

  // Order: windows facing the tower, then socket-friendly spots, then any other windows.
  // Keep the best few, at least 25° apart so they're genuinely different places.
  const towards = (c: Suggestion) => relation(c.headingDeg, towerDeg) === "towards";
  const ordered = [
    ...candidates.filter((c) => c.kind === "window" && towards(c)),
    ...candidates.filter((c) => c.kind !== "window").sort((a, b) => Math.abs(angleDiff(a.headingDeg, towerDeg)) - Math.abs(angleDiff(b.headingDeg, towerDeg))),
    ...candidates.filter((c) => c.kind === "window" && !towards(c)),
  ];
  const suggestions: Suggestion[] = [];
  for (const c of ordered) {
    if (suggestions.length >= 3) break;
    if (suggestions.some((s) => Math.abs(angleDiff(s.headingDeg, c.headingDeg)) < 25)) continue;
    suggestions.push(c);
  }

  // Things to avoid: metal appliances, especially in the tower direction
  const cautions: string[] = [];
  for (const obj of room.objects.filter((o) => BLOCKERS.has(o.label))) {
    const name = BLOCKER_NAME[obj.label];
    cautions.push(
      relation(obj.headingDeg, towerDeg) === "towards"
        ? `The ${name} is between you and the tower. Don't put the router behind it.`
        : `Keep the router away from the ${name}: metal blocks signal.`,
    );
  }
  if (room.tooDark) cautions.unshift("It's quite dark, so windows may have been missed. Open the curtains and scan again, or add spots yourself.");
  if (room.coverage < 0.7) cautions.unshift("Only part of the room was scanned. Turn all the way round for better suggestions.");

  return { suggestions, cautions: [...new Set(cautions)] };
}

/** Apply the user's answer to "Is this a window?": a "no" turns it into a wall in that direction. */
export function answerWindow(s: Suggestion, isWindow: boolean, towerDeg: number): Suggestion {
  if (isWindow) return s;
  const rel = relation(s.headingDeg, towerDeg);
  return {
    ...s,
    title: `Wall to the ${compassWord(s.headingDeg)}`,
    question: undefined,
    spot: { ...s.spot, name: `${cap(compassWord(s.headingDeg))} wall`, ...wallsFor(rel, false) },
  };
}

/** A believable scan for demos and devices without a compass or camera, laid out around the tower. */
export function sampleRoom(towerDeg: number): RoomModel {
  const at = (offset: number) => (towerDeg + offset + 360) % 360;
  return {
    openings: [
      { headingDeg: at(8), strength: 0.62 },
      { headingDeg: at(178), strength: 0.34 },
    ],
    objects: [
      { label: "tv", headingDeg: at(-78), score: 0.86 },
      { label: "couch", headingDeg: at(-125), score: 0.8 },
      { label: "refrigerator", headingDeg: at(140), score: 0.74 },
    ],
    coverage: 1,
    tooDark: false,
    source: "sample",
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
