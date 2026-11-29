/*
 * Geodesy on the WGS84 ellipsoid (PRD F-02).
 * Vincenty's formulae: millimetre-level accuracy for the distances we care about (≤ 10 km),
 * well inside the PRD's ≤ 1 m distance / ≤ 0.1° bearing requirement.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

const a = 6378137; // semi-major axis (m)
const f = 1 / 298.257223563;
const b = (1 - f) * a;
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;
const norm360 = (d: number) => ((d % 360) + 360) % 360;

/** Distance (m) and initial bearing (degrees from true north) from p1 to p2. */
export function inverse(p1: LatLng, p2: LatLng): { distanceM: number; bearingDeg: number } {
  const L = toRad(p2.lng - p1.lng);
  const U1 = Math.atan((1 - f) * Math.tan(toRad(p1.lat)));
  const U2 = Math.atan((1 - f) * Math.tan(toRad(p2.lat)));
  const sinU1 = Math.sin(U1), cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2), cosU2 = Math.cos(U2);

  let lambda = L;
  let sinSigma = 0, cosSigma = 0, sigma = 0, cosSqAlpha = 0, cos2SigmaM = 0;
  for (let i = 0; i < 200; i++) {
    const sinLambda = Math.sin(lambda), cosLambda = Math.cos(lambda);
    sinSigma = Math.sqrt((cosU2 * sinLambda) ** 2 + (cosU1 * sinU2 - sinU1 * cosU2 * cosLambda) ** 2);
    if (sinSigma === 0) return { distanceM: 0, bearingDeg: 0 }; // same point
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cosSqAlpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cosSqAlpha !== 0 ? cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha : 0;
    const C = (f / 16) * cosSqAlpha * (4 + f * (4 - 3 * cosSqAlpha));
    const prev = lambda;
    lambda = L + (1 - C) * f * sinAlpha * (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
    if (Math.abs(lambda - prev) < 1e-12) break;
  }
  const uSq = (cosSqAlpha * (a * a - b * b)) / (b * b);
  const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma =
    B * sinSigma * (cos2SigmaM + (B / 4) * (cosSigma * (-1 + 2 * cos2SigmaM ** 2) - (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)));
  const distanceM = b * A * (sigma - deltaSigma);
  const sinLambda = Math.sin(lambda), cosLambda = Math.cos(lambda);
  const bearing = Math.atan2(cosU2 * sinLambda, cosU1 * sinU2 - sinU1 * cosU2 * cosLambda);
  return { distanceM, bearingDeg: norm360(toDeg(bearing)) };
}

/** The point reached by travelling distanceM from p on the given initial bearing (spherical; fine for placing demo towers). */
export function destination(p: LatLng, bearingDeg: number, distanceM: number): LatLng {
  const R = 6371008.8;
  const d = distanceM / R, th = toRad(bearingDeg);
  const la1 = toRad(p.lat), lo1 = toRad(p.lng);
  const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(th));
  const lo2 = lo1 + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2));
  return { lat: toDeg(la2), lng: ((toDeg(lo2) + 540) % 360) - 180 };
}

/** Smallest signed difference a − b in degrees, in (−180, 180]. */
export const angleDiff = (aDeg: number, bDeg: number) => {
  const d = norm360(aDeg - bDeg);
  return d > 180 ? d - 360 : d;
};

const compass = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export const compassWord = (bearingDeg: number) => compass[Math.round(norm360(bearingDeg) / 45) % 8];
