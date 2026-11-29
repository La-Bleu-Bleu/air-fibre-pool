"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { CheckCircle2, Crosshair, HelpCircle, Loader2, Radio, XCircle } from "lucide-react";
import { compassWord, type LatLng } from "@/lib/spotfinder/geo";
import { CLASS_LABEL, eligibility, type Eligibility } from "@/lib/spotfinder/predict";
import { buildScenario, DEMO_HOME, SCENARIOS } from "@/lib/spotfinder/scenarios";
import type { ScenarioId } from "@/lib/spotfinder/types";
import { useGeolocation } from "../spot/sensors";
import { FlowHeader } from "../spot/ui";

const MapView = dynamic(() => import("../spot/map-view"), {
  ssr: false,
  loading: () => <div className="h-[260px] animate-pulse rounded-[var(--radius-card)] bg-surface-muted" />,
});

const VERDICT: Record<Eligibility, { title: string; body: string; icon: typeof CheckCircle2; className: string }> = {
  likely: { title: "Likely to work well", body: "Air Fibre should get good 5G here.", icon: CheckCircle2, className: "bg-success/10 text-success" },
  possible: { title: "Possible", body: "It can work, but placement matters. We'll help you find the right spot.", icon: HelpCircle, className: "bg-warning/15 text-[#7a5200]" },
  unlikely: { title: "Unlikely to work well", body: "We don't recommend Air Fibre at this address yet.", icon: XCircle, className: "bg-danger/10 text-danger" },
};

/** Pre-sale eligibility check (PRD F-11): address only, no scan. */
export function EligibilityCheck() {
  const [home, setHome] = useState<LatLng>(DEMO_HOME);
  const [scenarioId, setScenarioId] = useState<ScenarioId>("auto");
  const [checked, setChecked] = useState(false);
  const geo = useGeolocation();

  const result = useMemo(() => (checked ? eligibility(buildScenario(scenarioId, home)) : null), [checked, scenarioId, home]);
  const reset = () => setChecked(false);

  return (
    <div className="pb-10">
      <FlowHeader title="Will Air Fibre work here?" subtitle="Drop the pin on the home and we'll check the 5G signal before you buy." />
      <div className="space-y-4 px-4">
        <MapView
          home={home}
          height={260}
          onHomeChange={(p) => {
            setHome(p);
            reset();
          }}
        />
        <div className="flex items-center justify-between gap-3 px-1 text-sm">
          <span className="text-muted">{geo.state === "error" ? "Couldn't get your location." : "Tap the map or drag the pin."}</span>
          <button
            type="button"
            onClick={() =>
              geo.locate((p) => {
                setHome(p);
                reset();
              })
            }
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold"
          >
            {geo.state === "locating" ? <Loader2 size={13} className="animate-spin" /> : <Crosshair size={13} />} Use my location
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setScenarioId(s.id);
                if (s.home) setHome(s.home);
                reset();
              }}
              aria-pressed={scenarioId === s.id}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${scenarioId === s.id ? "bg-brand-600 text-white" : "border border-border bg-surface"}`}
            >
              {s.name}
            </button>
          ))}
        </div>

        {!result ? (
          <button
            type="button"
            onClick={() => setChecked(true)}
            className="bg-brand-gradient flex h-14 w-full items-center justify-center rounded-2xl text-base font-bold text-white shadow-lg shadow-brand-600/30"
          >
            Check this address
          </button>
        ) : (
          <Verdict result={result} />
        )}
        <p className="px-1 text-xs text-muted">Prototype: tower positions and surroundings are demo data. The map loads from OpenStreetMap.</p>
      </div>
    </div>
  );
}

function Verdict({ result }: { result: ReturnType<typeof eligibility> }) {
  const v = VERDICT[result.verdict];
  const Icon = v.icon;
  const link = result.best.link;
  return (
    <section className="space-y-4 rounded-[var(--radius-card)] border border-border bg-surface p-5">
      <div className={`flex items-center gap-3 rounded-2xl p-3 ${v.className}`}>
        <Icon size={26} />
        <div>
          <p className="font-extrabold">{v.title}</p>
          <p className="text-sm opacity-90">{v.body}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
        <dt className="text-muted">Best tower</dt>
        <dd className="text-right font-semibold">
          {(link.distanceM / 1000).toFixed(1)} km {compassWord(link.bearingDeg)}
        </dd>
        <dt className="text-muted">Best spot</dt>
        <dd className="text-right font-semibold">{result.best.spot.floor === 0 ? "Ground floor" : `Floor ${result.best.spot.floor}`}, by a window</dd>
        <dt className="text-muted">Expected signal</dt>
        <dd className="text-right font-semibold">
          {CLASS_LABEL[result.best.cls]} · {Math.round(result.best.confidence * 100)}%
        </dd>
        <dt className="text-muted">Why</dt>
        <dd className="text-right font-semibold">{result.reason}</dd>
      </dl>
      {result.verdict !== "unlikely" ? (
        <Link href="/spot" className="flex items-center justify-center gap-2 rounded-xl bg-brand-100 py-3 font-bold text-brand-ink">
          <Radio size={16} /> Find the best spot inside
        </Link>
      ) : (
        <p className="text-sm text-muted">An outdoor unit or a technician visit may still work. Talk to us before you buy.</p>
      )}
    </section>
  );
}
