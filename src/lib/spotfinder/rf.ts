/*
 * Radio maths from PRD section 3 (F-03). Each function mirrors a formula in the PRD so the worked
 * examples there double as unit tests (see rf.test.ts).
 */

export const C = 299_792_458; // speed of light (m/s)
export const N78_HZ = 3.5e9;
export const EARTH_R = 6_371_000;
export const K_FACTOR = 4 / 3;

export const wavelength = (fHz = N78_HZ) => C / fHz;

/** First Fresnel zone radius (m) at a point d1 from one end and d2 from the other. */
export const fresnelRadius = (d1: number, d2: number, lambda = wavelength()) => Math.sqrt((lambda * d1 * d2) / (d1 + d2));

/** Earth bulge (m) at that point, effective radius factor k = 4/3. */
export const earthBulge = (d1: number, d2: number, k = K_FACTOR) => (d1 * d2) / (2 * k * EARTH_R);

/** Free-space path loss (dB). */
export const fspl = (dKm: number, fMHz = N78_HZ / 1e6) => 20 * Math.log10(dKm) + 20 * Math.log10(fMHz) + 32.44;

/** Fresnel-Kirchhoff diffraction parameter for an edge h metres above (positive) or below the line of sight. */
export const fresnelV = (h: number, d1: number, d2: number, lambda = wavelength()) => h * Math.sqrt((2 * (d1 + d2)) / (lambda * d1 * d2));

/** Single knife-edge diffraction loss J(v) in dB (ITU-R P.526 approximation; 0 for v ≤ −0.78). */
export const knifeEdgeLoss = (v: number) => (v <= -0.78 ? 0 : 6.9 + 20 * Math.log10(Math.sqrt((v - 0.1) ** 2 + 1) + v - 0.1));

/**
 * Excess loss through foliage (ITU-R P.833 exponential model): A = Am · (1 − e^(−d·γ/Am)).
 * At 3.5 GHz in leaf, γ ≈ 0.4 dB/m and Am ≈ 25 dB. Wet monsoon foliage adds about 25 %.
 */
export const foliageLoss = (depthM: number, wet = false, gamma = 0.4, am = 25) => am * (1 - Math.exp((-depthM * gamma) / am)) * (wet ? 1.25 : 1);

/** SS-EPRE (dBm per resource element) from total power and bandwidth (PRD worked example). */
export function ssEpre(totalPowerW: number, prb = 273) {
  const totalDbm = 10 * Math.log10(totalPowerW * 1000);
  return totalDbm - 10 * Math.log10(prb * 12);
}

/** Thermal noise per 30 kHz subcarrier plus a 7 dB receiver noise figure (dBm). */
export const NOISE_PER_RE_DBM = -174 + 10 * Math.log10(30e3) + 7;

/** Sector antenna attenuation (dB) off boresight: 3GPP-style parabolic pattern, 65° / 10° beamwidths. */
export function antennaAttenuation(azimuthOffsetDeg: number, elevationOffsetDeg: number) {
  const h = Math.min(12 * (azimuthOffsetDeg / 65) ** 2, 25);
  const v = Math.min(12 * (elevationOffsetDeg / 10) ** 2, 20);
  return Math.min(h + v, 25);
}

// ─── Signal classes (PRD 1.4) ───────────────────────────────────────────────

export type SignalClass = "excellent" | "good" | "marginal" | "not_viable";
const rank: Record<SignalClass, number> = { not_viable: 0, marginal: 1, good: 2, excellent: 3 };

export function rsrpClass(rsrp: number): SignalClass {
  return rsrp >= -85 ? "excellent" : rsrp >= -95 ? "good" : rsrp >= -105 ? "marginal" : "not_viable";
}
export function sinrClass(sinr: number): SignalClass {
  return sinr >= 13 ? "excellent" : sinr >= 5 ? "good" : sinr >= 0 ? "marginal" : "not_viable";
}
/** The class is the worse of the RSRP and SINR classes. */
export const signalClass = (rsrp: number, sinr: number): SignalClass => {
  const r = rsrpClass(rsrp), s = sinrClass(sinr);
  return rank[r] <= rank[s] ? r : s;
};
export const classRank = (c: SignalClass) => rank[c];
export const isViable = (c: SignalClass) => rank[c] >= rank.good;

/** Standard normal CDF (Abramowitz-Stegun 26.2.17). */
export function normalCdf(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
