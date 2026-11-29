import type { LatLng } from "./geo";
import type { SignalClass } from "./rf";

export type ObstacleType = "terrain" | "building" | "vegetation";

/** Something on the path between the home and a tower. Heights are above sea level (m). */
export interface Obstacle {
  type: ObstacleType;
  distFromHomeM: number;
  topM: number;
  depthM?: number; // how much of the path it covers (foliage depth, building depth)
  label: string; // "Hill", "4-storey building", "Coconut trees"
}

/** One sector (antenna) on a tower site. Demo data, shaped like the PRD's D-01 fields. */
export interface Sector {
  id: string;
  siteName: string;
  position: LatLng;
  groundM: number;
  antennaHeightM: number;
  azimuthDeg: number;
  tiltDeg: number;
  totalPowerW: number;
  beamGainDbi: number;
  lastModifiedDaysAgo: number;
}

export type ScenarioId = "auto" | "suburban" | "urban" | "foliage" | "hill" | "noviable";

export interface Scenario {
  id: ScenarioId;
  name: string;
  home: LatLng;
  homeGroundM: number;
  sectors: Sector[];
  obstacles: Record<string, Obstacle[]>; // by sector id
  urbanCanyon?: boolean; // EC-1: reflections can rescue blocked paths
  maxFloor: number;
}

/** A candidate spot as marked during the room walk (PRD F-04 Tier C: manual marking). */
export interface SpotInput {
  id: string;
  name: string;
  floor: number;
  walls: 0 | 1 | 2; // walls between the spot and the tower (2 = two or more)
  window: "none" | "clear" | "tinted";
  grille: boolean;
  height: "floor" | "table" | "shelf";
  socketNearby: boolean; // within the CPE cable reach (1.5 m)
}

export interface ObstructionHit {
  label: string;
  type: ObstacleType;
  distFromHomeM: number;
  lossDb: number;
}

export interface SectorLink {
  sector: Sector;
  distanceM: number;
  bearingDeg: number; // from home to tower
  elevationDeg: number; // angle up (+) or down (−) from home to antenna
  offBoresightDeg: number;
  outdoorRsrp: number; // at the spot's height, before indoor loss
  obstructions: ObstructionHit[];
  foliageOnPath: boolean;
}

export interface SpotPrediction {
  spot: SpotInput;
  link: SectorLink; // serving sector
  rsrp: number;
  sinr: number;
  rsrpSigma: number;
  cls: SignalClass;
  confidence: number; // 0–1, P(Good or better)
  reasons: string[];
  tradeoff: string;
  score: number;
}
