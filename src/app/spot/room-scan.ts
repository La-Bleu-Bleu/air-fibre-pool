"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { angleDiff } from "@/lib/spotfinder/geo";
import type { RoomModel, RoomObject, RoomOpening } from "@/lib/spotfinder/suggest";

/*
 * Live room scan, entirely on the phone (PRD F-04: imagery never leaves the device).
 *
 * While the user turns slowly with the camera:
 *  - every 250 ms: compass heading + a tiny 64×48 frame → how bright that direction is (windows and
 *    doorways are usually the brightest openings in daylight), kept per 15° slice
 *  - every 800 ms: COCO-SSD object detection (TensorFlow.js, runs in the browser) → TVs, sofas and
 *    tables (sockets usually nearby) and fridges/ovens (metal, blocks signal), placed by heading
 *
 * The detector's model (~5 MB) is downloaded from Google's TensorFlow model storage the first time;
 * no images or location are uploaded.
 */

const SLICES = 24; // 15° each
const CAMERA_FOV_DEG = 55; // typical phone rear camera, portrait, horizontal
const KEEP = new Set(["tv", "couch", "dining table", "bed", "refrigerator", "oven", "microwave"]);

type Detector = { detect: (v: HTMLVideoElement, max?: number, minScore?: number) => Promise<{ class: string; score: number; bbox: number[] }[]> };

export type ScanState = "idle" | "loading" | "scanning" | "done";

export function useRoomScan(videoRef: React.RefObject<HTMLVideoElement | null>, heading: number | null) {
  const [state, setState] = useState<ScanState>("idle");
  const [visited, setVisited] = useState<boolean[]>(() => Array(SLICES).fill(false));
  const [found, setFound] = useState<string[]>([]); // live chips: "Window", "TV"…

  const headingRef = useRef(heading);
  useEffect(() => {
    headingRef.current = heading;
  }, [heading]);

  const bright = useRef<number[]>(Array(SLICES).fill(-1)); // max bright-pixel fraction per slice
  const lum = useRef<number[]>([]); // mean luminance samples (darkness check)
  const objects = useRef<RoomObject[]>([]);
  const timers = useRef<number[]>([]);
  const detector = useRef<Detector | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);

  const stopTimers = () => {
    timers.current.forEach((t) => clearInterval(t));
    timers.current = [];
  };
  useEffect(() => stopTimers, []);

  const addFound = (label: string) => setFound((f) => (f.includes(label) ? f : [...f, label]));

  const sampleFrame = useCallback(() => {
    const video = videoRef.current;
    const h = headingRef.current;
    if (!video || h === null || video.readyState < 2) return;
    const c = (canvas.current ??= document.createElement("canvas"));
    c.width = 64;
    c.height = 48;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, 64, 48);
    const { data } = ctx.getImageData(0, 0, 64, 48);
    let brightCount = 0;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const l = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      sum += l;
      if (l > 0.78) brightCount++;
    }
    const n = data.length / 4;
    const slice = Math.floor((((h % 360) + 360) % 360) / (360 / SLICES));
    bright.current[slice] = Math.max(bright.current[slice], brightCount / n);
    lum.current.push(sum / n);
    if (brightCount / n > 0.18) addFound("Bright opening");
    setVisited((v) => (v[slice] ? v : v.map((x, i) => x || i === slice)));
  }, [videoRef]);

  const detectObjects = useCallback(async () => {
    const video = videoRef.current;
    const h = headingRef.current;
    if (!video || !detector.current || h === null || video.readyState < 2) return;
    try {
      const results = await detector.current.detect(video, 6, 0.55);
      const w = video.videoWidth || 1;
      for (const r of results) {
        if (!KEEP.has(r.class)) continue;
        const centreX = (r.bbox[0] + r.bbox[2] / 2) / w; // 0–1 across the frame
        objects.current.push({ label: r.class, headingDeg: (h + (centreX - 0.5) * CAMERA_FOV_DEG + 360) % 360, score: r.score });
        addFound(r.class === "couch" ? "Sofa" : r.class === "tv" ? "TV" : r.class === "refrigerator" ? "Fridge" : cap(r.class));
      }
    } catch {
      // a dropped frame is fine
    }
  }, [videoRef]);

  const start = useCallback(async () => {
    bright.current = Array(SLICES).fill(-1);
    lum.current = [];
    objects.current = [];
    setVisited(Array(SLICES).fill(false));
    setFound([]);
    setState("loading");
    // Load the detector in the background; brightness scanning starts straight away
    void (async () => {
      try {
        const [tf, coco] = await Promise.all([import("@tensorflow/tfjs"), import("@tensorflow-models/coco-ssd")]);
        await tf.ready();
        detector.current = (await coco.load({ base: "lite_mobilenet_v2" })) as unknown as Detector;
      } catch {
        detector.current = null; // brightness-only scan still works
      }
    })();
    setState("scanning");
    timers.current.push(window.setInterval(sampleFrame, 250));
    timers.current.push(window.setInterval(() => void detectObjects(), 800));
  }, [sampleFrame, detectObjects]);

  /** Stop and turn what we saw into a room model. */
  const finish = useCallback((): RoomModel => {
    stopTimers();
    setState("done");
    const values = bright.current;
    const seen = values.map((v, i) => ({ v, i })).filter((x) => x.v >= 0);
    const sorted = seen.map((x) => x.v).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const threshold = Math.max(0.12, median * 1.8);

    // Openings: runs of neighbouring slices brighter than the room's usual level
    const openings: RoomOpening[] = [];
    const used = new Set<number>();
    for (const { i } of [...seen].sort((a, b) => b.v - a.v)) {
      if (used.has(i) || values[i] < threshold) continue;
      const run = [i];
      for (const dir of [-1, 1]) {
        let j = (i + dir + SLICES) % SLICES;
        while (!used.has(j) && values[j] >= threshold && run.length < 6) {
          run.push(j);
          j = (j + dir + SLICES) % SLICES;
        }
      }
      run.forEach((j) => used.add(j));
      const centre = circularMean(run.map((j) => (j + 0.5) * (360 / SLICES)));
      openings.push({ headingDeg: centre, strength: Math.max(...run.map((j) => values[j])) });
    }

    // Objects: merge repeated sightings of the same thing (same label, within 25°)
    const merged: RoomObject[] = [];
    for (const o of objects.current) {
      const same = merged.find((m) => m.label === o.label && Math.abs(angleDiff(m.headingDeg, o.headingDeg)) < 25);
      if (!same) merged.push({ ...o });
      else if (o.score > same.score) Object.assign(same, o);
    }

    const avgLum = lum.current.reduce((s, x) => s + x, 0) / Math.max(1, lum.current.length);
    return {
      openings: openings.slice(0, 3),
      objects: merged,
      coverage: seen.length / SLICES,
      tooDark: (sorted.at(-1) ?? 0) < 0.05 && avgLum < 0.22,
      source: "camera",
    };
  }, []);

  const coverage = visited.filter(Boolean).length / SLICES;
  return { state, visited, coverage, found, start, finish, detectorReady: () => detector.current !== null };
}

function circularMean(degs: number[]) {
  const x = degs.reduce((s, d) => s + Math.cos((d * Math.PI) / 180), 0);
  const y = degs.reduce((s, d) => s + Math.sin((d * Math.PI) / 180), 0);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
