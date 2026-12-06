"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowUpCircle, CheckCircle2, Crosshair, Footprints, Home, Info, Loader2, LocateFixed, MapPin, PackageCheck, Radio, Router, Sparkles, Truck } from "lucide-react";
import { compassWord, type LatLng } from "@/lib/spotfinder/geo";
import { CLASS_LABEL, eligibility, nearestSector, predictSpot, rankSectors, rankSpots, rxHeight } from "@/lib/spotfinder/predict";
import { buildScenario, DEMO_HOME } from "@/lib/spotfinder/scenarios";
import type { RoomModel } from "@/lib/spotfinder/suggest";
import type { SectorLink, SpotInput, SpotPrediction } from "@/lib/spotfinder/types";
import { InstallStep } from "./install-step";
import type { MapTower } from "./map-view";
import { ResultsStep } from "./results-step";
import { useCompass, useGeolocation } from "./sensors";
import { BottomBar, ClassChip, FlowHeader, PrimaryButton } from "./ui";
import { WalkStep } from "./walk-step";

const MapView = dynamic(() => import("./map-view"), {
  ssr: false,
  loading: () => <div className="h-[300px] animate-pulse rounded-[var(--radius-card)] bg-surface-muted" />,
});

/**
 * Three ways in, picked by the link that opens SpotFinder (`/spot?flow=…`):
 * - upgrade: a Dialog 4G Home Broadband customer moving to 5G Air Fibre (MyDialog home banner). We know their address
 *   and their 4G router, so: confirm the home → scan → best spots → request the upgrade (then place the new router).
 * - new: someone new to Dialog (the coverage check, the QR code on the box). Pin the home and see if 5G reaches it →
 *   scan → best spots → get Air Fibre (then place the router when it arrives).
 * - fix: an Air Fibre customer with slow speeds (the Air Fibre home card). Their router's signal now → scan →
 *   best spots → move it and check.
 * With no flow, the first screen asks whether they have Dialog 4G Home Broadband.
 *
 * The tower no longer has its own screen: it's worked out from the home pin, and the scan screen says which way it is.
 */
export type Flow = "upgrade" | "new" | "fix";
type Step = "choose" | "intro" | "home" | "walk" | "results" | "next" | "install";

// Demo account details (the customer's registered address and router room), standing in for Dialog's records.
// The slow-speeds router "now" sits on the floor behind a wall, which reads as Marginal in the demo towers.
const ACCOUNT_ADDRESS = "No. 24, Lauries Road, Colombo 04";
const ROUTER_ROOM = "Living room";

const STEPS: Record<Flow, string[]> = {
  upgrade: ["Your home", "Scan", "Best spots"],
  new: ["Your home", "Scan", "Best spots"],
  fix: ["Scan", "Best spots"],
};

export function SpotFinder({ flow: initialFlow, setupPaid = false }: { flow?: Flow; setupPaid?: boolean }) {
  const [flow, setFlow] = useState<Flow | null>(initialFlow ?? null);
  const [step, setStep] = useState<Step>(initialFlow ? "intro" : "choose");
  const [home, setHome] = useState<LatLng>(DEMO_HOME);
  const [floor, setFloor] = useState(0);
  const [manualSpots, setManualSpots] = useState<SpotInput[]>([]); // added by hand
  const [spots, setSpots] = useState<SpotInput[]>([]); // what gets ranked (suggestions kept + manual)
  const [room, setRoom] = useState<RoomModel | null>(null); // result of the room scan
  const [chosen, setChosen] = useState<SpotPrediction | null>(null);
  const compass = useCompass();
  const geo = useGeolocation();

  // demo towers placed around wherever the home is pinned (the fixed demo scenarios are only used by the tests now)
  const scenario = useMemo(() => buildScenario("auto", home), [home]);
  const links = useMemo(() => rankSectors(scenario, rxHeight(floor)), [scenario, floor]);
  const best = links[0];
  const nearest = nearestSector(scenario);
  const ranked = useMemo(() => rankSpots(spots.map((s) => predictSpot(scenario, s))), [scenario, spots]);
  const coverage = useMemo(() => eligibility(scenario), [scenario]);

  const go = (s: Step) => {
    setStep(s);
    window.scrollTo({ top: 0 });
  };
  const stepOf = (label: string) => (flow ? { n: STEPS[flow].indexOf(label) + 1, of: STEPS[flow].length } : undefined);
  const startScan = () => {
    if (compass.status === "idle") void compass.start();
    go("walk");
  };

  /** Clear the scan and results, keeping the home and tower, e.g. to check another room. */
  const clearScan = () => {
    setRoom(null);
    setManualSpots([]);
    setSpots([]);
    setChosen(null);
  };

  if (step === "choose" || !flow)
    return (
      <Choose
        onPick={(f) => {
          setFlow(f);
          go("intro");
        }}
      />
    );

  if (step === "intro")
    return (
      <Intro
        flow={flow}
        coverage={coverage}
        best={best}
        floor={floor}
        onFloor={setFloor}
        maxFloor={scenario.maxFloor}
        nearby={
          flow === "fix" ? (
            <NearbyTowers geo={geo} home={home} links={links} nearestId={nearest?.id} onLocate={() => geo.locate(setHome)} />
          ) : null
        }
        current={flow === "fix" ? predictSpot(scenario, { id: "now", name: ROUTER_ROOM, floor, walls: 1, window: "none", grille: false, height: "floor", socketNearby: true }) : null}
        onBack={initialFlow ? undefined : () => go("choose")}
        onStart={() => {
          if (flow === "fix") return startScan();
          go("home");
          if (flow === "new") geo.locate(setHome);
        }}
      />
    );

  if (step === "home")
    return (
      <div className="pb-40">
        <FlowHeader
          step={stepOf("Your home")}
          title={flow === "upgrade" ? "Is this your home?" : "Where's your home?"}
          subtitle={flow === "upgrade" ? "From your 4G broadband account. Drag the pin if it's not quite right, then pick your floor." : "Drag the pin onto your building, then pick your floor."}
          onBack={() => go("intro")}
        />
        <div className="space-y-4 px-4">
          {flow === "upgrade" && (
            <p className="flex items-center gap-2 rounded-2xl bg-brand-100 px-4 py-3 text-sm font-semibold text-brand-ink">
              <Home size={16} className="shrink-0" /> {ACCOUNT_ADDRESS}
            </p>
          )}
          <MapView home={home} onHomeChange={setHome} />
          {flow === "new" && (
            <div className="flex items-center justify-between gap-3 px-1 text-sm">
              <span className="text-muted">
                {geo.state === "locating" && "Finding your location…"}
                {geo.state === "done" && `Located to about ${geo.accuracyM} m. Adjust the pin if needed.`}
                {geo.state === "error" && "Couldn't get your location. Drag the pin instead."}
                {geo.state === "idle" && "Tap the map or drag the pin."}
              </span>
              <button
                type="button"
                onClick={() => geo.locate(setHome)}
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold"
              >
                {geo.state === "locating" ? <Loader2 size={13} className="animate-spin" /> : <Crosshair size={13} />} Use my location
              </button>
            </div>
          )}
          <FloorPicker floor={floor} onFloor={setFloor} maxFloor={scenario.maxFloor} />
          <CoverageCard coverage={coverage} />
        </div>
        <BottomBar>
          <PrimaryButton onClick={startScan}>
            <MapPin size={18} /> This is my home
          </PrimaryButton>
        </BottomBar>
      </div>
    );

  if (step === "walk" && best)
    return (
      <WalkStep
        scenario={scenario}
        best={best}
        floor={floor}
        demo={false}
        step={stepOf("Scan")}
        hint={<TowerHint best={best} nearestBlocked={!!nearest && nearest.id !== best.sector.id} flow={flow} />}
        room={room}
        onRoom={setRoom}
        manualSpots={manualSpots}
        onManualSpots={setManualSpots}
        heading={compass.heading}
        compassStatus={compass.status}
        onEnableCompass={compass.start}
        onBack={() => go(flow === "fix" ? "intro" : "home")}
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
        step={stepOf("Best spots")}
        cta={flow === "fix" ? "I've moved it to #1" : flow === "upgrade" ? "Upgrade to 5G Air Fibre" : "Get 5G Air Fibre"}
        onBack={() => go("walk")}
        onInstall={(p) => {
          setChosen(p);
          go(flow === "fix" ? "install" : "next");
        }}
      />
    );

  if (step === "next" && chosen) return <Order flow={flow} setupPaid={setupPaid} chosen={chosen} onBack={() => go("results")} onArrived={() => go("install")} />;

  if (step === "install" && chosen)
    return (
      <InstallStep
        key={chosen.spot.id}
        chosen={chosen}
        ranked={ranked.top}
        moved={flow === "fix"}
        onBack={() => go(flow === "fix" ? "results" : "next")}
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

// ─── First screen (no flow in the link) ───────────────────────────────────────

function Choose({ onPick }: { onPick: (f: Flow) => void }) {
  const options: { flow: Flow; icon: typeof Radio; title: string; body: string }[] = [
    { flow: "upgrade", icon: ArrowUpCircle, title: "Yes, upgrade me to 5G", body: "We'll use your address and current router to plan your 5G Air Fibre" },
    { flow: "new", icon: Sparkles, title: "No, I'm new to Dialog", body: "Check 5G reaches your home and see where the router would go" },
  ];
  return (
    <div className="pb-10">
      <FlowHeader title="Find the best spot for 5G" subtitle="Do you have Dialog 4G Home Broadband today?" />
      <div className="space-y-3 px-4">
        {options.map(({ flow, icon: Icon, title, body }) => (
          <button key={flow} type="button" onClick={() => onPick(flow)} className="card flex w-full items-center gap-3 p-4 text-left transition active:scale-[.98]">
            <span className="bg-brand-gradient grid size-11 shrink-0 place-items-center rounded-[14px] text-white">
              <Icon size={20} />
            </span>
            <span>
              <span className="block font-bold">{title}</span>
              <span className="text-sm text-muted">{body}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Intro, one per flow ──────────────────────────────────────────────────────

const INTRO: Record<Flow, { title: string; subtitle: string; steps: { icon: typeof Radio; title: string; body: string }[]; cta: string }> = {
  upgrade: {
    title: "Upgrade to 5G Air Fibre",
    subtitle: "Keep your account and number. We'll check 5G at your home and find where your new router works best.",
    steps: [
      { icon: Home, title: "Confirm your home", body: "We have your address from your 4G broadband" },
      { icon: Footprints, title: "Scan a room", body: "Turn around once with your camera" },
      { icon: Sparkles, title: "Get your best spots", body: "Then request your upgrade" },
    ],
    cta: "Start",
  },
  new: {
    title: "Get 5G Air Fibre at home",
    subtitle: "Check 5G reaches your home and find where your router will work best, before you order.",
    steps: [
      { icon: MapPin, title: "Pin your home", body: "Your building and floor" },
      { icon: Footprints, title: "Scan a room", body: "Turn around once with your camera" },
      { icon: Sparkles, title: "Get your best spots", body: "Then order Air Fibre" },
    ],
    cta: "Start",
  },
  fix: {
    title: "Find a better spot",
    subtitle: "Where the router sits makes the biggest difference to 5G speed. Let's find a better place for it.",
    steps: [
      { icon: Footprints, title: "Scan a room", body: "Start with the one your router is in" },
      { icon: Sparkles, title: "Get your best spots", body: "Ranked, with reasons" },
      { icon: Router, title: "Move it and check", body: "We read your router's signal again" },
    ],
    cta: "Scan a room",
  },
};

function Intro({
  flow,
  coverage,
  best,
  floor,
  onFloor,
  maxFloor,
  current,
  nearby,
  onBack,
  onStart,
}: {
  flow: Flow;
  coverage: ReturnType<typeof eligibility>;
  best?: SectorLink;
  floor: number;
  onFloor: (f: number) => void;
  maxFloor: number;
  current: SpotPrediction | null;
  nearby?: React.ReactNode;
  onBack?: () => void;
  onStart: () => void;
}) {
  const copy = INTRO[flow];
  return (
    <div className="pb-40">
      <FlowHeader title={copy.title} subtitle={copy.subtitle} onBack={onBack} />
      <div className="space-y-3 px-4">
        {flow === "upgrade" && (
          <section className="card divide-y divide-border">
            <Row label="Today" value="4G Home Broadband" sub="Your 4G router · Good 4G signal" />
            <Row label="5G at your home" value={<CoverageChip coverage={coverage} />} sub={coverage.reason} />
          </section>
        )}
        {flow === "fix" && current && (
          <section className="card p-4" data-guide="router-now">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Your router now</p>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <span className="font-bold">{ROUTER_ROOM}</span>
              <ClassChip cls={current.cls} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {Math.round(current.rsrp)} dBm{best ? `, from a tower to the ${compassWord(best.bearingDeg)}` : ""}. {current.reasons[0]}
            </p>
            <div className="mt-3">
              <FloorPicker floor={floor} onFloor={onFloor} maxFloor={maxFloor} compact />
            </div>
          </section>
        )}
        {nearby}

        <ol className="space-y-3">
          {copy.steps.map(({ icon: Icon, title, body }, i) => (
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

        <p className="flex gap-1.5 px-1 text-xs text-muted">
          <Info size={14} className="mt-px shrink-0" aria-hidden />
          Your location and camera stay on this device. Tower positions{flow === "fix" ? " and your router's reading" : ""} are demo data in this prototype.
        </p>
      </div>

      <BottomBar>
        <PrimaryButton onClick={onStart} guide="start">
          {copy.cta}
        </PrimaryButton>
      </BottomBar>
    </div>
  );
}

// ─── After the results: upgrade or order (upgrade and new flows) ──────────────

function Order({ flow, setupPaid, chosen, onBack, onArrived }: { flow: Flow; setupPaid: boolean; chosen: SpotPrediction; onBack: () => void; onArrived: () => void }) {
  const [sent, setSent] = useState(false);
  const upgrade = flow === "upgrade";
  const rows = [
    upgrade ? { icon: CheckCircle2, text: "Same account, number and bill" } : { icon: CheckCircle2, text: "A 5G data pool your household can share" },
    { icon: Truck, text: upgrade ? "Your 5G router is delivered free, and we collect the 4G one" : "Free delivery of your 5G router" },
    { icon: MapPin, text: `Put it at your #1 spot: ${chosen.spot.name}` },
  ];
  // from the MyDialog Air Fibre goal: 5G Booster spend has covered the router and installation
  if (setupPaid) rows.unshift({ icon: Sparkles, text: "Router and installation free: paid for by your 5G Boosters" });
  return (
    <div className="pb-40">
      <FlowHeader
        title={sent ? (upgrade ? "Upgrade requested" : "Order started") : upgrade ? "Your 5G upgrade" : "Get 5G Air Fibre"}
        subtitle={sent ? "We'll call you to confirm a delivery date. Your best spots are saved for when the router arrives." : `Your best spot predicts ${CLASS_LABEL[chosen.cls].toLowerCase()} 5G.`}
        onBack={sent ? undefined : onBack}
      />
      <div className="space-y-3 px-4">
        <section className="card p-4">
          <ul className="space-y-3 text-sm">
            {rows.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-100 text-brand-ink">
                  <Icon size={15} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </section>
        {sent && (
          <p className="flex gap-2 rounded-2xl bg-success/10 px-4 py-3 text-sm text-success">
            <PackageCheck size={16} className="mt-0.5 shrink-0" /> When your router arrives, scan the QR code on the box to plug it in and check the signal.
          </p>
        )}
        <p className="flex gap-1.5 px-1 text-xs text-muted">
          <Info size={14} className="mt-px shrink-0" aria-hidden /> Prototype: nothing is ordered or sent.
        </p>
      </div>
      <BottomBar>
        {sent ? (
          <div className="grid gap-1">
            <PrimaryButton onClick={onArrived}>
              <Router size={18} /> My router has arrived
            </PrimaryButton>
            <Link href="/airfibre" data-close-mini className="flex h-11 items-center justify-center text-sm font-semibold text-brand-ink">
              Done
            </Link>
          </div>
        ) : (
          <PrimaryButton onClick={() => setSent(true)}>{upgrade ? "Request my upgrade" : "Order Air Fibre"}</PrimaryButton>
        )}
      </BottomBar>
    </div>
  );
}

// ─── Pieces ───────────────────────────────────────────────────────────────────

/**
 * Slow-speeds intro: the 5G towers around you on a map. Asks for location first (in the app's words, then the
 * browser's prompt); if it's already allowed, it just finds you. Without it, the map shows the registered address.
 */
function NearbyTowers({
  geo,
  home,
  links,
  nearestId,
  onLocate,
}: {
  geo: ReturnType<typeof useGeolocation>;
  home: LatLng;
  links: SectorLink[];
  nearestId?: string;
  onLocate: () => void;
}) {
  const [skipped, setSkipped] = useState(false);
  // already allowed (e.g. a second visit): no need to ask again
  useEffect(() => {
    let live = true;
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((p) => live && p.state === "granted" && geo.state === "idle" && onLocate())
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  if (geo.state === "idle" && !skipped)
    return (
      <section className="card p-4" data-guide="towers-ask">
        <div className="flex items-start gap-3">
          <span className="bg-brand-gradient grid size-11 shrink-0 place-items-center rounded-[14px] text-white">
            <LocateFixed size={20} />
          </span>
          <div>
            <p className="font-bold">See the 5G towers near you</p>
            <p className="mt-0.5 text-sm text-muted">Allow location to see where you are on the map, the towers around you and which one serves your home best.</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
          <button type="button" onClick={onLocate} className="btn-primary h-11 gap-1.5" data-guide="towers-allow">
            <MapPin size={16} /> Allow location
          </button>
          <button type="button" onClick={() => setSkipped(true)} className="h-11 rounded-xl px-3 text-sm font-semibold text-muted">
            Not now
          </button>
        </div>
      </section>
    );

  if (geo.state === "locating")
    return (
      <section className="card flex items-center gap-3 p-4 text-sm font-semibold" data-guide="towers-locating">
        <Loader2 size={18} className="animate-spin text-brand-ink" /> Finding your location…
      </section>
    );

  const located = geo.state === "done";
  const best = links[0];
  const towers: MapTower[] = links.map((l) => ({
    id: l.sector.id,
    position: l.sector.position,
    label: `5G tower · ${km(l.distanceM)}`,
    best: l === best,
    nearest: l.sector.id === nearestId,
  }));
  return (
    <section className="card p-3" data-guide="towers-map">
      <div className="flex items-center justify-between gap-3 px-1 pb-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">5G towers near {located ? "you" : "your home"}</p>
        {!located && (
          <button type="button" onClick={onLocate} className="flex items-center gap-1 text-xs font-semibold text-brand-ink">
            <Crosshair size={13} /> Use my location
          </button>
        )}
      </div>
      <MapView home={home} towers={towers} me={located} height={240} />
      <p className="px-1 pt-2.5 text-sm text-muted">
        {located ? `You're located to about ${geo.accuracyM} m. ` : geo.state === "error" ? "Location is off, so this is your registered address. " : "Showing your registered address. "}
        {best && (
          <>
            Your best tower is <b className="text-foreground">{km(best.distanceM)} to the {compassWord(best.bearingDeg)}</b>
            {nearestId && nearestId !== best.sector.id ? ", not the nearest one." : "."}
          </>
        )}
      </p>
    </section>
  );
}

const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

/** On the scan screen: which way the tower is, and so which room to start in (replaces the tower screen). */
function TowerHint({ best, nearestBlocked, flow }: { best: SectorLink; nearestBlocked: boolean; flow: Flow }) {
  const dir = compassWord(best.bearingDeg);
  return (
    <p className="flex gap-2 rounded-2xl bg-brand-100 px-4 py-3 text-sm text-brand-ink">
      <Radio size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span>
        <b>
          Your best tower is {km(best.distanceM)} to the {dir}
        </b>
        {nearestBlocked ? " (not the nearest one, which is blocked)" : ""}.{" "}
        {flow === "fix" ? `Start in the room your router is in, then try one on the ${dir} side.` : `Start in a room on the ${dir} side of your home, ideally with a window facing ${dir}.`}
      </span>
    </p>
  );
}

function FloorPicker({ floor, onFloor, maxFloor, compact }: { floor: number; onFloor: (f: number) => void; maxFloor: number; compact?: boolean }) {
  const inner = (
    <>
      <p className="text-sm font-semibold">Which floor is the router on?</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {Array.from({ length: maxFloor + 1 }, (_, f) => (
          <button
            key={f}
            type="button"
            onClick={() => onFloor(f)}
            aria-pressed={floor === f}
            className={`h-10 min-w-12 rounded-xl px-3 text-sm font-semibold transition ${floor === f ? "bg-brand-600 text-white" : "bg-surface-muted"}`}
          >
            {f === 0 ? "Ground" : f}
          </button>
        ))}
      </div>
    </>
  );
  return compact ? inner : <section className="card p-4">{inner}</section>;
}

const VERDICT = { likely: "5G likely", possible: "5G possible", unlikely: "5G unlikely" } as const;

function CoverageChip({ coverage }: { coverage: ReturnType<typeof eligibility> }) {
  const tone = coverage.verdict === "likely" ? "bg-success/15 text-success" : coverage.verdict === "possible" ? "bg-warning/15 text-[#a06b00]" : "bg-danger/10 text-danger";
  return <span className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{VERDICT[coverage.verdict]}</span>;
}

function CoverageCard({ coverage }: { coverage: ReturnType<typeof eligibility> }) {
  return (
    <section className="card flex items-start justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold">5G at this address</p>
        <p className="mt-0.5 text-xs text-muted">{coverage.reason}</p>
      </div>
      <CoverageChip coverage={coverage} />
    </section>
  );
}

function Row({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
        <span className="text-sm font-bold">{value}</span>
      </div>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}
