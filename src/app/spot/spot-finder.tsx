"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Compass, Crosshair, Footprints, Info, Loader2, MapPin, Radio, Sparkles } from "lucide-react";
import { angleDiff, compassWord, type LatLng } from "@/lib/spotfinder/geo";
import { nearestSector, predictSpot, rankSectors, rankSpots, rxHeight } from "@/lib/spotfinder/predict";
import { buildScenario, DEMO_HOME, SCENARIOS, scenarioHome } from "@/lib/spotfinder/scenarios";
import type { RoomModel } from "@/lib/spotfinder/suggest";
import type { ScenarioId, SectorLink, SpotInput, SpotPrediction } from "@/lib/spotfinder/types";
import { InstallStep } from "./install-step";
import { ResultsStep } from "./results-step";
import { useCompass, useGeolocation } from "./sensors";
import { BottomBar, FlowHeader, pathSummary, PrimaryButton, TowerArrow, turnHint } from "./ui";
import { WalkStep } from "./walk-step";

const MapView = dynamic(() => import("./map-view"), {
  ssr: false,
  loading: () => <div className="h-[300px] animate-pulse rounded-[var(--radius-card)] bg-surface-muted" />,
});

type Step = "intro" | "locate" | "tower" | "walk" | "results" | "install";

/** SpotFinder: find the best place for the Air Fibre router before plugging it in (see the SpotFinder PRD). */
export function SpotFinder() {
  const [step, setStep] = useState<Step>("intro");
  const [scenarioId, setScenarioId] = useState<ScenarioId>("auto");
  const [home, setHome] = useState<LatLng>(DEMO_HOME);
  const [floor, setFloor] = useState(0);
  const [manualSpots, setManualSpots] = useState<SpotInput[]>([]); // added by hand
  const [spots, setSpots] = useState<SpotInput[]>([]); // what gets ranked (suggestions kept + manual)
  const [room, setRoom] = useState<RoomModel | null>(null); // result of the room scan
  const [chosen, setChosen] = useState<SpotPrediction | null>(null);
  const compass = useCompass();
  const geo = useGeolocation();

  const scenario = useMemo(() => buildScenario(scenarioId, home), [scenarioId, home]);
  const links = useMemo(() => rankSectors(scenario, rxHeight(floor)), [scenario, floor]);
  const best = links[0];
  const nearest = nearestSector(scenario);
  const ranked = useMemo(() => rankSpots(spots.map((s) => predictSpot(scenario, s))), [scenario, spots]);

  const go = (s: Step) => {
    setStep(s);
    window.scrollTo({ top: 0 });
  };

  /** Clear the scan and results, keeping the home and tower, e.g. to check another room. */
  const clearScan = () => {
    setRoom(null);
    setManualSpots([]);
    setSpots([]);
    setChosen(null);
  };

  if (step === "intro")
    return (
      <Intro
        scenarioId={scenarioId}
        onScenario={setScenarioId}
        onStart={() => {
          go("locate");
          if (scenarioId === "auto") geo.locate(setHome);
          else setHome(scenarioHome(scenarioId) ?? DEMO_HOME);
        }}
      />
    );

  if (step === "locate")
    return (
      <div className="pb-40">
        <FlowHeader step={{ n: 1, of: 4 }} title="Where's your home?" subtitle="Drag the pin onto your building, then pick your floor." onBack={() => go("intro")} />
        <div className="space-y-4 px-4">
          <MapView home={home} onHomeChange={setHome} />
          <div className="flex items-center justify-between gap-3 px-1 text-sm">
            <span className="text-muted">
              {geo.state === "locating" && "Finding your location…"}
              {geo.state === "done" && `Located to about ${geo.accuracyM} m. Adjust the pin if needed.`}
              {geo.state === "error" && "Couldn't get your location. Drag the pin instead."}
              {geo.state === "idle" && (scenarioId === "auto" ? "Tap the map or drag the pin." : `Demo scenario: ${scenario.name}`)}
            </span>
            <button
              type="button"
              onClick={() => geo.locate(setHome)}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold"
            >
              {geo.state === "locating" ? <Loader2 size={13} className="animate-spin" /> : <Crosshair size={13} />} Use my location
            </button>
          </div>
          <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
            <p className="text-sm font-semibold">Which floor will the router be on?</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {Array.from({ length: scenario.maxFloor + 1 }, (_, f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFloor(f)}
                  aria-pressed={floor === f}
                  className={`h-10 min-w-12 rounded-xl px-3 text-sm font-semibold transition ${floor === f ? "bg-brand-600 text-white" : "bg-surface-muted"}`}
                >
                  {f === 0 ? "Ground" : f}
                </button>
              ))}
            </div>
          </section>
        </div>
        <BottomBar>
          <PrimaryButton onClick={() => go("tower")}>
            <MapPin size={18} /> This is my home
          </PrimaryButton>
        </BottomBar>
      </div>
    );

  if (step === "tower" && best)
    return (
      <TowerStep
        home={home}
        links={links}
        best={best}
        nearestId={nearest?.id}
        heading={compass.heading}
        compassStatus={compass.status}
        onEnableCompass={compass.start}
        onBack={() => go("locate")}
        onNext={() => {
          if (compass.status === "idle") void compass.start();
          go("walk");
        }}
        scenarioAge={best.sector.lastModifiedDaysAgo}
      />
    );

  if (step === "walk" && best)
    return (
      <WalkStep
        scenario={scenario}
        best={best}
        floor={floor}
        demo={scenarioId !== "auto"}
        room={room}
        onRoom={setRoom}
        manualSpots={manualSpots}
        onManualSpots={setManualSpots}
        heading={compass.heading}
        compassStatus={compass.status}
        onEnableCompass={compass.start}
        onBack={() => go("tower")}
        onDone={(all) => {
          setSpots(all);
          go("results");
        }}
      />
    );

  if (step === "results" && best)
    return (
      <ResultsStep
        ranked={ranked}
        best={best}
        onBack={() => go("walk")}
        onInstall={(p) => {
          setChosen(p);
          go("install");
        }}
      />
    );

  if (step === "install" && chosen)
    return (
      <InstallStep
        key={chosen.spot.id}
        chosen={chosen}
        ranked={ranked.top}
        onBack={() => go("results")}
        onTry={(p) => setChosen(p)}
        onScanAgain={() => {
          clearScan();
          go("walk");
        }}
        onStartOver={() => {
          clearScan();
          setFloor(0);
          go("intro");
        }}
      />
    );

  return null;
}

// ─── Intro ──────────────────────────────────────────────────────────────────

function Intro({ scenarioId, onScenario, onStart }: { scenarioId: ScenarioId; onScenario: (id: ScenarioId) => void; onStart: () => void }) {
  return (
    <div className="pb-40">
      <section className="bg-brand-gradient relative overflow-hidden rounded-b-[2rem] px-6 pt-[max(env(safe-area-inset-top),40px)] pb-10 text-white">
        <div className="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full bg-white/10 blur-2xl" />
        <span className="grid size-14 place-items-center rounded-2xl bg-white/20 backdrop-blur">
          <Radio size={26} />
        </span>
        <h1 className="mt-5 text-[30px] font-extrabold leading-tight tracking-tight">Find the best spot for your router</h1>
        <p className="mt-2 text-white/85">Before you plug it in, we&apos;ll check which spots in your home get strong 5G from the tower.</p>
      </section>

      <ol className="mx-4 mt-6 space-y-3">
        {[
          { icon: MapPin, title: "Confirm your home", body: "Pin your building and floor" },
          { icon: Compass, title: "Find your tower", body: "We pick the best one, not just the nearest" },
          { icon: Footprints, title: "Scan your room", body: "Turn around once and we suggest the best spots" },
          { icon: Sparkles, title: "Get your best spots", body: "Ranked, with reasons you can understand" },
        ].map(({ icon: Icon, title, body }, i) => (
          <li key={title} className="flex items-center gap-3 rounded-2xl bg-surface p-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-ink">
              <Icon size={18} />
            </span>
            <span>
              <span className="block text-sm font-bold">
                {i + 1}. {title}
              </span>
              <span className="text-sm text-muted">{body}</span>
            </span>
          </li>
        ))}
      </ol>

      <section className="mx-4 mt-6">
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted">Scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onScenario(s.id)}
              aria-pressed={scenarioId === s.id}
              className={`rounded-2xl border p-3 text-left transition ${scenarioId === s.id ? "border-brand-600 bg-brand-100" : "border-border bg-surface"}`}
            >
              <span className="block text-sm font-bold">{s.name}</span>
              <span className="mt-0.5 block text-xs leading-snug text-muted">{s.blurb}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 flex gap-1.5 px-1 text-xs text-muted">
          <Info size={14} className="mt-px shrink-0" aria-hidden />
          Prototype: tower positions and the surroundings are demo data. Your location stays on this device; the map loads from
          OpenStreetMap.
        </p>
      </section>

      <BottomBar>
        <PrimaryButton onClick={onStart}>Start</PrimaryButton>
      </BottomBar>
    </div>
  );
}

// ─── Tower ──────────────────────────────────────────────────────────────────

const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

function TowerStep({
  home,
  links,
  best,
  nearestId,
  heading,
  compassStatus,
  onEnableCompass,
  onBack,
  onNext,
  scenarioAge,
}: {
  home: LatLng;
  links: SectorLink[];
  best: SectorLink;
  nearestId?: string;
  heading: number | null;
  compassStatus: ReturnType<typeof useCompass>["status"];
  onEnableCompass: () => void;
  onBack: () => void;
  onNext: () => void;
  scenarioAge: number;
}) {
  const nearest = links.find((l) => l.sector.id === nearestId);
  const relative = heading === null ? null : angleDiff(best.bearingDeg, heading);
  const facing = relative !== null && Math.abs(relative) < 15;

  return (
    <div className="pb-40">
      <FlowHeader
        step={{ n: 2, of: 4 }}
        title="Your best tower"
        subtitle={`${km(best.distanceM)} ${compassWord(best.bearingDeg)} · ${pathSummary(best)}`}
        onBack={onBack}
      />
      <div className="space-y-4 px-4">
        <MapView
          home={home}
          height={260}
          towers={links.map((l) => ({ id: l.sector.id, position: l.sector.position, label: l.sector.siteName, best: l === best, nearest: l.sector.id === nearestId && l !== best }))}
        />

        {nearestId && nearestId !== best.sector.id && (
          <p className="rounded-2xl bg-brand-100 px-4 py-3 text-sm text-brand-ink">
            The nearest tower{nearest ? ` (${km(nearest.distanceM)})` : ""} points away from your home or is blocked, so we picked a better one.
          </p>
        )}

        {/* Live compass (F-05) */}
        <section className="flex items-center gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4">
          <TowerArrow relativeDeg={relative ?? best.bearingDeg} size={84} facing={facing} />
          <div className="min-w-0 flex-1 text-sm">
            {compassStatus === "active" ? (
              <>
                <p className="font-bold">{facing ? "You're facing the tower" : turnHint(relative!)}</p>
                <p className="text-muted">Antenna is {Math.abs(best.elevationDeg).toFixed(1)}° {best.elevationDeg >= 0 ? "above" : "below"} the horizon</p>
              </>
            ) : compassStatus === "unsupported" || compassStatus === "denied" ? (
              <>
                <p className="font-bold">Tower is {compassWord(best.bearingDeg)} ({Math.round(best.bearingDeg)}°)</p>
                <p className="text-muted">
                  {compassStatus === "denied" ? "Compass access was declined." : "No compass on this device."} The arrow shows the direction with north up.
                </p>
              </>
            ) : (
              <>
                <p className="font-bold">Point your phone at the tower</p>
                <button type="button" onClick={onEnableCompass} className="mt-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-bold text-white">
                  Turn on compass
                </button>
              </>
            )}
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-sm font-bold text-muted">Towers we checked</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface">
            {links.map((l, i) => (
              <li key={l.sector.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className={`grid size-7 place-items-center rounded-lg text-xs font-bold ${i === 0 ? "bg-brand-600 text-white" : "bg-surface-muted text-muted"}`}>{i + 1}</span>
                <span className="flex-1">
                  <span className="block font-semibold">
                    {l.sector.siteName}
                    {l.sector.id === nearestId && <span className="font-normal text-muted"> · nearest</span>}
                  </span>
                  <span className="text-xs text-muted">
                    {km(l.distanceM)} {compassWord(l.bearingDeg)} · {pathSummary(l)}
                  </span>
                </span>
                <span className="text-right text-xs tabular-nums text-muted">{Math.round(l.outdoorRsrp)} dBm</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 px-1 text-xs text-muted">Tower data updated {scenarioAge} days ago · demo data</p>
        </section>
      </div>
      <BottomBar>
        <PrimaryButton onClick={onNext}>
          <Footprints size={18} /> Scan your room
        </PrimaryButton>
      </BottomBar>
    </div>
  );
}
