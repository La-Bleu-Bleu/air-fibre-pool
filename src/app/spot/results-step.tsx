"use client";

import { useState } from "react";
import { AlertTriangle, ArrowUpRight, ChevronDown, Home, Plug, PlugZap, Plus, Wrench } from "lucide-react";
import { compassWord } from "@/lib/spotfinder/geo";
import type { RankedResult } from "@/lib/spotfinder/predict";
import type { SectorLink, SpotPrediction } from "@/lib/spotfinder/types";
import { BottomBar, ClassChip, confidenceLabel, FlowHeader, pathSummary, PrimaryButton } from "./ui";

/** Ranked results (PRD F-07 confidence, F-08 top 2–3, AC-F08-4 no-viable path). */
export function ResultsStep({
  ranked,
  best,
  step,
  cta = "I've placed it at #1",
  onBack,
  onInstall,
}: {
  ranked: RankedResult;
  best: SectorLink;
  step?: { n: number; of: number };
  /** The main button: what happens with the #1 spot in this flow */
  cta?: string;
  onBack: () => void;
  onInstall: (p: SpotPrediction) => void;
}) {
  const top = ranked.top[0];

  return (
    <div className="pb-40">
      <FlowHeader
        step={step}
        title={ranked.viable ? "Your best spots" : "No spot here will work well"}
        subtitle={`Tower ${(best.distanceM / 1000).toFixed(1)} km ${compassWord(best.bearingDeg)} · ${pathSummary(best)}`}
        onBack={onBack}
      />

      <div className="space-y-3 px-4">
        {ranked.warning && (
          <p className="flex gap-2 rounded-2xl bg-warning/15 px-4 py-3 text-sm text-[#7a5200]">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {ranked.warning}
          </p>
        )}

        {ranked.top.map((p, i) => (
          <div key={p.spot.id} data-guide={i === 0 ? "best" : undefined}>
            <SpotCard p={p} rank={i + 1} highlight={i === 0 && ranked.viable} />
          </div>
        ))}

        {!ranked.viable && (
          <section className="card p-4">
            <p className="font-bold">What you can do</p>
            <ul className="mt-3 space-y-2.5 text-sm">
              {[
                { icon: Home, text: "Try a window or balcony on a higher floor, facing the tower" },
                { icon: ArrowUpRight, text: "Use an outdoor unit mounted on the wall or roof" },
                { icon: Wrench, text: "Book a technician to check your home" },
                { icon: Plug, text: "Cancel your order with no charge" },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-100 text-brand-ink">
                    <Icon size={15} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </section>
        )}

        <button type="button" onClick={onBack} className="flex w-full items-center justify-center gap-1.5 py-2 text-sm font-semibold text-brand-ink">
          <Plus size={15} /> Add more spots
        </button>
      </div>

      {top && (
        <BottomBar>
          <PrimaryButton onClick={() => onInstall(top)} guide="install">
            <PlugZap size={18} /> {ranked.viable ? cta : "Try the best one anyway"}
          </PrimaryButton>
        </BottomBar>
      )}
    </div>
  );
}

function SpotCard({ p, rank, highlight }: { p: SpotPrediction; rank: number; highlight: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <article className={`card border p-4 ${highlight ? "border-brand-500 shadow-lg shadow-brand-600/10" : "border-transparent"}`}>
      <div className="flex items-start gap-3">
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl text-sm font-bold ${highlight ? "bg-brand-gradient text-white" : "bg-surface-muted text-muted"}`}>#{rank}</span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{p.spot.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <ClassChip cls={p.cls} />
            <span className="text-xs font-semibold text-muted">
              {confidenceLabel(p.confidence)}: {Math.round(p.confidence * 100)}%
            </span>
          </div>
        </div>
      </div>

      <ul className="mt-3 space-y-1 text-sm">
        {p.reasons.map((r) => (
          <li key={r} className="flex gap-2">
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
            {r}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted">
        <span className="font-semibold text-foreground">Trade-off:</span> {p.tradeoff}
      </p>

      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-2 flex items-center gap-1 text-xs font-semibold text-muted">
        Details <ChevronDown size={14} className={`transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl bg-surface-muted p-3 text-xs">
          <dt className="text-muted">Predicted RSRP</dt>
          <dd className="text-right font-semibold tabular-nums">
            {Math.round(p.rsrp)} dBm ± {Math.round(p.rsrpSigma)}
          </dd>
          <dt className="text-muted">Predicted SINR</dt>
          <dd className="text-right font-semibold tabular-nums">{p.sinr.toFixed(1)} dB</dd>
          <dt className="text-muted">Serving tower</dt>
          <dd className="text-right font-semibold">{p.link.sector.siteName}</dd>
          <dt className="text-muted">Floor</dt>
          <dd className="text-right font-semibold">{p.spot.floor === 0 ? "Ground" : p.spot.floor}</dd>
          <dt className="text-muted">Model</dt>
          <dd className="text-right font-semibold">Physics baseline v0</dd>
        </dl>
      )}
    </article>
  );
}
