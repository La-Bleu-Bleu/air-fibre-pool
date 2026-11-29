import { describe, expect, it } from "vitest";
import { classRank } from "./rf";
import { eligibility, nearestSector, predictSpot, rankSectors, rankSpots, rxHeight } from "./predict";
import { buildScenario, DEMO_HOME } from "./scenarios";
import type { SpotInput } from "./types";

// A fixed dry-season date so foliage results don't depend on when the tests run.
const DRY = new Date("2026-03-15");
const WET = new Date("2026-07-15");

const spot = (over: Partial<SpotInput> = {}): SpotInput => ({
  id: "s",
  name: "Spot",
  floor: 0,
  walls: 0,
  window: "clear",
  grille: false,
  height: "table",
  socketNearby: true,
  ...over,
});

describe("scenarios behave like the PRD edge cases", () => {
  it("suburban: best predicted tower is not the nearest (F-02)", () => {
    const s = buildScenario("suburban");
    const best = rankSectors(s, rxHeight(0), DRY)[0];
    expect(best.sector.id).not.toBe(nearestSector(s)!.id);
  });

  it("suburban: a window spot beats a spot behind two walls", () => {
    const s = buildScenario("suburban");
    const win = predictSpot(s, spot(), DRY);
    const deep = predictSpot(s, spot({ window: "none", walls: 2 }), DRY);
    expect(win.rsrp).toBeGreaterThan(deep.rsrp + 15);
    expect(classRank(win.cls)).toBeGreaterThanOrEqual(classRank(deep.cls));
  });

  it("urban: higher floors get better signal (EC-1)", () => {
    const s = buildScenario("urban");
    const ground = predictSpot(s, spot({ floor: 0 }), DRY);
    const high = predictSpot(s, spot({ floor: 8 }), DRY);
    expect(high.rsrp).toBeGreaterThan(ground.rsrp + 5);
  });

  it("foliage: the monsoon makes it worse (EC-2)", () => {
    const s = buildScenario("foliage");
    expect(predictSpot(s, spot(), WET).rsrp).toBeLessThan(predictSpot(s, spot(), DRY).rsrp - 2);
  });

  it("hill: a farther tower beats the nearest one behind a ridge (EC-3)", () => {
    const s = buildScenario("hill");
    const best = rankSectors(s, rxHeight(0), DRY)[0];
    expect(best.sector.siteName).not.toContain("nearest");
    expect(best.obstructions.every((o) => o.lossDb < 3)).toBe(true);
  });

  it("no good spot: nothing reaches Good, ranking says so (AC-F08-4)", () => {
    const s = buildScenario("noviable");
    const preds = [spot(), spot({ id: "b", floor: 1 }), spot({ id: "c", window: "none", walls: 1 })].map((p) => predictSpot(s, p, DRY));
    expect(rankSpots(preds).viable).toBe(false);
    expect(eligibility(s, DRY).verdict).toBe("unlikely");
  });

  it("auto: the same place always gives the same towers", () => {
    const a = buildScenario("auto", DEMO_HOME), b = buildScenario("auto", DEMO_HOME);
    expect(a.sectors.map((s) => s.position)).toEqual(b.sectors.map((s) => s.position));
  });

  it("ranking prefers viable spots with a socket nearby", () => {
    const s = buildScenario("suburban");
    const preds = [
      predictSpot(s, spot({ id: "a", socketNearby: false }), DRY),
      predictSpot(s, spot({ id: "b" }), DRY),
      predictSpot(s, spot({ id: "c", window: "none", walls: 2, height: "floor" }), DRY),
    ];
    const ranked = rankSpots(preds);
    expect(ranked.top[0].spot.id).toBe("b");
  });
});
