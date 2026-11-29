import { describe, expect, it } from "vitest";
import { inverse } from "./geo";
import { earthBulge, fresnelRadius, fspl, knifeEdgeLoss, rsrpClass, signalClass, sinrClass, ssEpre } from "./rf";

// Reference values are the worked examples in the SpotFinder PRD (section 3, F-03) unless noted.
describe("PRD worked examples", () => {
  it("first Fresnel zone radius at 3.5 GHz, path midpoint", () => {
    expect(fresnelRadius(500, 500)).toBeCloseTo(4.63, 1);
    expect(fresnelRadius(1000, 1000)).toBeCloseTo(6.55, 1);
    expect(fresnelRadius(2500, 2500)).toBeCloseTo(10.35, 1);
  });

  it("earth bulge, 5 km path midpoint, k = 4/3", () => {
    expect(earthBulge(2500, 2500)).toBeCloseTo(0.37, 2);
  });

  it("free-space path loss, 2 km at 3,500 MHz", () => {
    expect(fspl(2)).toBeCloseTo(109.34, 1);
  });

  it("received power example: about −59.5 dBm before wall loss", () => {
    const epre = ssEpre(200); // 200 W over 273 PRB × 12 subcarriers
    // PRD rounds 53.01 → 53.0 and 35.15 → 35.2 before subtracting (17.8); exact is 17.86
    expect(Math.abs(epre - 17.8)).toBeLessThan(0.1);
    const rsrp = epre + 24 - fspl(2) + 8;
    expect(rsrp).toBeCloseTo(-59.5, 0);
    expect(rsrp - 30).toBeCloseTo(-89.5, 0); // heavy 30 dB wall loss still Good
    expect(rsrpClass(rsrp - 30)).toBe("good");
  });
});

describe("geodesy", () => {
  // Vincenty's classic test case (Flinders Peak → Buninyong): 54,972.271 m, 306° 52′ 05.37″
  it("matches the Vincenty reference distance and bearing", () => {
    const r = inverse({ lat: -(37 + 57 / 60 + 3.72030 / 3600), lng: 144 + 25 / 60 + 29.52440 / 3600 }, { lat: -(37 + 39 / 60 + 10.15610 / 3600), lng: 143 + 55 / 60 + 35.38390 / 3600 });
    expect(Math.abs(r.distanceM - 54972.271)).toBeLessThan(0.01);
    expect(Math.abs(r.bearingDeg - (306 + 52 / 60 + 5.37 / 3600))).toBeLessThan(0.001);
  });
});

describe("signal classes (PRD 1.4)", () => {
  it("uses the worse of RSRP and SINR", () => {
    expect(rsrpClass(-80)).toBe("excellent");
    expect(sinrClass(3)).toBe("marginal");
    expect(signalClass(-80, 3)).toBe("marginal");
    expect(signalClass(-110, 20)).toBe("not_viable");
  });

  it("knife-edge loss is 0 for clear paths and about 6 dB at grazing", () => {
    expect(knifeEdgeLoss(-1)).toBe(0);
    expect(knifeEdgeLoss(0)).toBeCloseTo(6.0, 0);
  });
});
