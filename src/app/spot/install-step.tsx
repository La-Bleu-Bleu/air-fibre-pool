"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, RotateCcw, ScanLine } from "lucide-react";
import { CLASS_LABEL } from "@/lib/spotfinder/predict";
import { classRank, signalClass } from "@/lib/spotfinder/rf";
import type { SpotPrediction } from "@/lib/spotfinder/types";
import { BottomBar, ClassChip, FlowHeader } from "./ui";

/**
 * Post-install check (PRD F-10). There's no real router in the prototype, so registration and the
 * measured signal are simulated: the prediction plus realistic noise (±σ), which can come out worse.
 */
export function InstallStep({
  chosen,
  ranked,
  moved,
  onBack,
  onTry,
  onScanAgain,
  onStartOver,
}: {
  chosen: SpotPrediction;
  ranked: SpotPrediction[];
  /** The router was already online and has been moved (slow speeds), rather than plugged in for the first time */
  moved?: boolean;
  onBack: () => void;
  onTry: (p: SpotPrediction) => void;
  /** Same home and tower, new room scan */
  onScanAgain: () => void;
  /** Back to the start, e.g. for another home or scenario */
  onStartOver: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const [measured, setMeasured] = useState<{ rsrp: number; sinr: number } | null>(null);
  const [placedAt, setPlacedAt] = useState(chosen.spot.id);

  // The parent remounts this component (key) when the chosen spot changes, so state starts fresh.
  useEffect(() => {
    const t = setInterval(() => setProgress((p) => Math.min(100, p + 4)), 120);
    const done = setTimeout(() => {
      clearInterval(t);
      setProgress(100);
      // One draw from the predicted distribution (Box-Muller)
      const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
      setMeasured({ rsrp: chosen.rsrp + gauss() * chosen.rsrpSigma * 0.5, sinr: chosen.sinr + gauss() * 1.5 });
    }, 3200);
    return () => {
      clearInterval(t);
      clearTimeout(done);
    };
  }, [chosen]);

  const measuredCls = measured ? signalClass(measured.rsrp, measured.sinr) : null;
  const worse = measuredCls !== null && classRank(measuredCls) < classRank(chosen.cls);
  const next = ranked.find((p) => p.spot.id !== chosen.spot.id);

  return (
    <div className="pb-40">
      <FlowHeader title={measured ? (moved ? "Signal after the move" : "Your router is online") : moved ? "Checking your router" : "Plug in your router"} subtitle={`At “${chosen.spot.name}”`} onBack={onBack} />
      <div className="space-y-4 px-4">
        <section className="card p-5" data-guide={measured ? "after" : "checking"}>
          {!measured ? (
            <>
              <p className="flex items-center gap-2 font-semibold">
                <Loader2 size={18} className="animate-spin text-brand-ink" /> {moved ? "Reading your router's signal…" : progress < 50 ? "Waiting for your router to connect…" : "Measuring signal…"}
              </p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-muted">
                <div className="bg-brand-gradient h-full rounded-full transition-[width]" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-3 text-xs text-muted">Prototype: this step is simulated (no real router is connected).</p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <CheckCircle2 size={28} className={worse ? "text-warning" : "text-success"} />
                <div>
                  <p className="text-sm text-muted">Live signal</p>
                  <div className="flex items-center gap-2">
                    <ClassChip cls={measuredCls!} />
                    <span className="text-sm tabular-nums text-muted">{Math.round(measured.rsrp)} dBm</span>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-sm">
                {worse
                  ? `That's weaker than we predicted (${CLASS_LABEL[chosen.cls]}). Try your next best spot.`
                  : `That matches our prediction (${CLASS_LABEL[chosen.cls]}). You're good to go.`}
              </p>
              {worse && next && (
                <button
                  type="button"
                  onClick={() => onTry(next)}
                  className="mt-3 flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-semibold"
                >
                  <RotateCcw size={14} /> Move it to “{next.spot.name}”
                </button>
              )}
            </>
          )}
        </section>

        {measured && (
          <section className="card p-4">
            <p className="text-sm font-semibold">Where did you put it?</p>
            <p className="mt-0.5 text-xs text-muted">This helps us predict better for everyone.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[...ranked.map((p, i) => ({ id: p.spot.id, label: `#${i + 1} ${p.spot.name}` })), { id: "other", label: "Somewhere else" }].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setPlacedAt(o.id)}
                  aria-pressed={placedAt === o.id}
                  className={`h-9 rounded-xl px-3 text-sm font-semibold ${placedAt === o.id ? "bg-brand-600 text-white" : "bg-surface-muted"}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </section>
        )}

        {measured && (
          <section className="card p-4">
            <p className="text-sm font-semibold">Check again</p>
            <p className="mt-0.5 text-xs text-muted">Try another room, or start over for a different home.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={onScanAgain} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-surface-muted text-sm font-semibold">
                <ScanLine size={16} /> Scan another room
              </button>
              <button type="button" onClick={onStartOver} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-surface-muted text-sm font-semibold">
                <RotateCcw size={16} /> Start over
              </button>
            </div>
          </section>
        )}
      </div>

      {measured && (
        <BottomBar>
          <Link href="/airfibre" data-close-mini className="btn-primary h-12 w-full">
            Done
          </Link>
        </BottomBar>
      )}
    </div>
  );
}
