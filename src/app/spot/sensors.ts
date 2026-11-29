"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Phone sensors in the browser: compass heading (DeviceOrientation) and the rear camera (getUserMedia).
 * Both need HTTPS, and iPhone asks for motion permission on a tap.
 */

type CompassStatus = "idle" | "active" | "unsupported" | "denied";

interface OrientationEventWithCompass extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

/** True-ish heading in degrees (0 = north), smoothed. Null until the first reading. */
export function useCompass() {
  const [heading, setHeading] = useState<number | null>(null);
  const [status, setStatus] = useState<CompassStatus>("idle");
  const smooth = useRef<{ x: number; y: number } | null>(null);
  const cleanup = useRef<() => void>(() => {});

  const start = useCallback(async () => {
    const DOE = typeof window !== "undefined" ? (window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }) : undefined;
    if (!DOE) return setStatus("unsupported");
    try {
      if (typeof DOE.requestPermission === "function" && (await DOE.requestPermission()) !== "granted") return setStatus("denied");
    } catch {
      return setStatus("denied");
    }

    let gotReading = false;
    const onOrientation = (event: Event) => {
      const e = event as OrientationEventWithCompass;
      let h: number | null = null;
      if (typeof e.webkitCompassHeading === "number") h = e.webkitCompassHeading; // iOS
      else if (e.absolute && typeof e.alpha === "number") h = (360 - e.alpha) % 360; // Android (absolute)
      if (h === null) return;
      gotReading = true;
      // Smooth on the unit circle so 359° → 1° doesn't spin the arrow
      const r = (h * Math.PI) / 180;
      const prev = smooth.current ?? { x: Math.sin(r), y: Math.cos(r) };
      smooth.current = { x: prev.x * 0.8 + Math.sin(r) * 0.2, y: prev.y * 0.8 + Math.cos(r) * 0.2 };
      setHeading(((Math.atan2(smooth.current.x, smooth.current.y) * 180) / Math.PI + 360) % 360);
      setStatus("active");
    };
    window.addEventListener("deviceorientationabsolute", onOrientation, true);
    window.addEventListener("deviceorientation", onOrientation, true);
    const timer = setTimeout(() => !gotReading && setStatus("unsupported"), 2500);
    cleanup.current = () => {
      clearTimeout(timer);
      window.removeEventListener("deviceorientationabsolute", onOrientation, true);
      window.removeEventListener("deviceorientation", onOrientation, true);
    };
  }, []);

  useEffect(() => () => cleanup.current(), []);
  return { heading, status, start };
}

/** Rear camera stream into a <video>. Returns the ref plus whether it's live. */
export function useCamera(enabled: boolean) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"off" | "live" | "unavailable">("off");

  useEffect(() => {
    if (!enabled) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play().catch(() => {});
        }
        setState("live");
      })
      .catch(() => setState("unavailable"));
    if (!navigator.mediaDevices) queueMicrotask(() => setState("unavailable"));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [enabled]);

  return { videoRef, state };
}

/** Phone GPS (fused location). */
export function useGeolocation() {
  const [state, setState] = useState<"idle" | "locating" | "done" | "error">("idle");
  const [accuracyM, setAccuracy] = useState<number | null>(null);

  const locate = useCallback(
    (onFix: (p: { lat: number; lng: number }) => void) => {
      if (!navigator.geolocation) return setState("error");
      setState("locating");
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setAccuracy(Math.round(pos.coords.accuracy));
          setState("done");
          onFix({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        },
        () => setState("error"),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
      );
    },
    [],
  );
  return { state, accuracyM, locate };
}
