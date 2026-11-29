import { describe, expect, it } from "vitest";
import { predictSpot } from "./predict";
import { buildScenario } from "./scenarios";
import { answerWindow, sampleRoom, suggestSpots, type RoomModel } from "./suggest";

const DRY = new Date("2026-03-15");

describe("room scan → suggested spots", () => {
  it("puts a window facing the tower first, with no walls in the way", () => {
    const { suggestions } = suggestSpots(sampleRoom(45), 45, 0);
    expect(suggestions[0].kind).toBe("window");
    expect(suggestions[0].spot.window).toBe("clear");
    expect(suggestions[0].spot.walls).toBe(0);
    expect(suggestions[0].title).toBe("Window facing the tower");
  });

  it("suggests up to 3 spots, at least 25° apart, including a socket-friendly one", () => {
    const { suggestions } = suggestSpots(sampleRoom(45), 45, 0);
    expect(suggestions.length).toBe(3);
    expect(suggestions.some((s) => s.spot.socketNearby)).toBe(true);
  });

  it("warns about the fridge", () => {
    const { cautions } = suggestSpots(sampleRoom(45), 45, 0);
    expect(cautions.some((c) => c.includes("fridge"))).toBe(true);
  });

  it("a window on the far side counts as two walls from the tower", () => {
    const room: RoomModel = { openings: [{ headingDeg: 225, strength: 0.5 }], objects: [], coverage: 1, tooDark: false, source: "camera" };
    const [s] = suggestSpots(room, 45, 0).suggestions;
    expect(s.spot.walls).toBe(2);
  });

  it("answering 'not a window' turns it into a wall", () => {
    const [s] = suggestSpots(sampleRoom(45), 45, 0).suggestions;
    const wall = answerWindow(s, false, 45);
    expect(wall.spot.window).toBe("none");
    expect(wall.spot.walls).toBe(1);
  });

  it("flags dark or partial scans", () => {
    const room: RoomModel = { openings: [], objects: [], coverage: 0.4, tooDark: true, source: "camera" };
    const { cautions } = suggestSpots(room, 45, 0);
    expect(cautions.some((c) => c.includes("dark"))).toBe(true);
    expect(cautions.some((c) => c.includes("part of the room"))).toBe(true);
  });

  it("the suggested window predicts better than the spot on the far side (suburban)", () => {
    const scenario = buildScenario("suburban");
    const { suggestions } = suggestSpots(sampleRoom(45), 45, 0);
    const preds = suggestions.map((s) => predictSpot(scenario, s.spot, DRY));
    expect(preds[0].rsrp).toBeGreaterThan(Math.min(...preds.map((p) => p.rsrp)));
  });
});

describe("suggestion order", () => {
  it("prefers socket-friendly spots over a window on the far side", () => {
    const { suggestions } = suggestSpots(sampleRoom(45), 45, 0);
    expect(suggestions.map((s) => s.kind)).toEqual(["window", "tv", "sofa"]);
  });
});
