"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Armchair, Camera, Check, ChevronRight, Loader2, Plus, RotateCcw, RotateCw, ScanLine, Smartphone, Trash2, Tv, UtensilsCrossed, Wand2, AppWindow } from "lucide-react";
import { angleDiff, compassWord } from "@/lib/spotfinder/geo";
import { predictSpot } from "@/lib/spotfinder/predict";
import { answerWindow, sampleRoom, suggestSpots, type RoomModel, type Suggestion, type SuggestionKind } from "@/lib/spotfinder/suggest";
import type { Scenario, SectorLink, SpotInput } from "@/lib/spotfinder/types";
import { useRoomScan } from "./room-scan";
import type { useCompass } from "./sensors";
import { useCamera } from "./sensors";
import { BottomBar, ClassChip, confidenceLabel, FlowHeader, PrimaryButton } from "./ui";

type Between = "window" | "tinted" | "wall" | "walls";

const BETWEEN: { id: Between; label: string }[] = [
  { id: "window", label: "A window" },
  { id: "tinted", label: "Tinted window" },
  { id: "wall", label: "One wall" },
  { id: "walls", label: "Two or more walls" },
];

const toSpot = (between: Between): Pick<SpotInput, "walls" | "window"> =>
  between === "window" ? { walls: 0, window: "clear" } : between === "tinted" ? { walls: 0, window: "tinted" } : between === "wall" ? { walls: 1, window: "none" } : { walls: 2, window: "none" };

type CompassStatus = ReturnType<typeof useCompass>["status"];

interface Props {
  scenario: Scenario;
  best: SectorLink;
  floor: number;
  demo: boolean; // demo scenarios use the sample scan
  step?: { n: number; of: number };
  /** Shown under the scan screen's title: which way the tower is, and which room to start in */
  hint?: React.ReactNode;
  room: RoomModel | null;
  onRoom: (r: RoomModel | null) => void;
  manualSpots: SpotInput[];
  onManualSpots: (s: SpotInput[]) => void;
  heading: number | null;
  compassStatus: CompassStatus;
  onEnableCompass: () => void;
  onBack: () => void;
  onDone: (spots: SpotInput[]) => void;
}

/**
 * Step 3: scan the room, get suggested spots (PRD 3.1 step 6), confirm them with a tap, add your own.
 * Real scan: camera + compass + on-device detection (room-scan.ts). Demo scenarios and devices without a
 * compass or camera use a scripted sample scan with the same review screen.
 */
export function WalkStep(props: Props) {
  return props.room ? <Review {...props} room={props.room} key={JSON.stringify(props.room)} /> : <Scan {...props} />;
}

// ─── Scan ───────────────────────────────────────────────────────────────────

function Scan({ best, demo, step, hint, onRoom, heading, compassStatus, onEnableCompass, onBack }: Props) {
  const { videoRef, state: camera } = useCamera(true);
  const scan = useRoomScan(videoRef, heading);
  const [sample, setSample] = useState<{ progress: number; found: string[] } | null>(null);
  const sampleTimer = useRef<number | null>(null);
  useEffect(() => () => void (sampleTimer.current && clearInterval(sampleTimer.current)), []);

  const canScanForReal = !demo && camera === "live" && compassStatus === "active";
  const scanning = scan.state === "scanning" || scan.state === "loading" || sample !== null;

  // Finish automatically once (almost) all the way round
  useEffect(() => {
    if (scan.state === "scanning" && scan.coverage >= 0.95) onRoom(scan.finish());
  }, [scan, onRoom]);

  function runSample() {
    const steps = 45; // ~4.5 s
    let i = 0;
    const script: [number, string][] = [
      [0.15, "Bright opening"],
      [0.4, "TV"],
      [0.55, "Sofa"],
      [0.8, "Fridge"],
    ];
    setSample({ progress: 0, found: [] });
    sampleTimer.current = window.setInterval(() => {
      i++;
      const progress = i / steps;
      setSample({ progress, found: script.filter(([at]) => progress >= at).map(([, f]) => f) });
      if (i >= steps) {
        clearInterval(sampleTimer.current!);
        onRoom(sampleRoom(best.bearingDeg));
      }
    }, 100);
  }

  const coverage = sample ? sample.progress : scan.coverage;
  const visited = sample ? Array.from({ length: 24 }, (_, k) => k / 24 < sample.progress) : scan.visited;
  const found = sample ? sample.found : scan.found;
  // Where the phone is facing: the real compass, or a simulated full turn for the sample scan
  const facing = sample ? sample.progress * 360 : heading;
  const gap = sample ? "right" : nextGap(visited, heading);
  const degreesLeft = Math.max(0, Math.round(((1 - coverage) * 360) / 5) * 5);

  return (
    <div className="pb-48">
      <FlowHeader
        step={step}
        title="Scan your room"
        subtitle="Stand in the middle of the room and turn on the spot, all the way round, like filming a 360° video. Any direction is fine to start."
        onBack={onBack}
      />
      {hint && <div className="mx-4 mb-3">{hint}</div>}

      <div className="relative mx-4 aspect-[4/5] overflow-hidden rounded-[var(--radius-card)] bg-brand-900">
        <video ref={videoRef} playsInline muted className={`absolute inset-0 size-full object-cover ${camera === "live" ? "" : "hidden"}`} />
        {camera !== "live" && <div className="bg-brand-gradient absolute inset-0 opacity-80" />}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-black/10 via-transparent to-black/50">
          {scanning && (
            <p className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-base font-bold text-brand-700 shadow-lg">
              {gap === "left" ? <RotateCcw size={20} className="animate-[spin_2.5s_linear_infinite_reverse]" /> : <RotateCw size={20} className="animate-[spin_2.5s_linear_infinite]" />}
              {coverage >= 0.95 ? "Almost done" : `Keep turning ${gap} · ${degreesLeft}° to go`}
            </p>
          )}
          <CoverageRing visited={visited} facingDeg={facing} coverage={coverage} active={scanning} turn={gap} />
          {!scanning && (
            <p className="max-w-[88%] rounded-2xl bg-black/55 px-3 py-2 text-center text-sm font-semibold text-white backdrop-blur">
              {demo || canScanForReal
                ? "Hold your phone upright at chest height, tap Start scan, then turn slowly all the way round"
                : camera === "unavailable"
                  ? "Camera not available"
                  : compassStatus !== "active"
                    ? "Turn on the compass so we know which way you're facing"
                    : "Starting camera…"}
            </p>
          )}
          {found.length > 0 && (
            <div className="flex max-w-[90%] flex-wrap justify-center gap-1.5">
              {found.map((f) => (
                <span key={f} className="flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-brand-700">
                  <Check size={12} /> {f}
                </span>
              ))}
            </div>
          )}
        </div>
        {!scanning && (
          <span className="absolute top-3 left-3 flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            <Camera size={12} /> Processed on your phone. Nothing is uploaded
          </span>
        )}
      </div>

      {!scanning && (
        <ol className="mx-4 mt-4 grid grid-cols-3 gap-2 text-center text-xs font-semibold text-muted">
          {[
            [Smartphone, "Hold upright"],
            [ScanLine, "Tap Start scan"],
            [RotateCw, "Turn a full circle"],
          ].map(([Icon, label], i) => {
            const I = Icon as typeof Camera;
            return (
              <li key={i} className="flex flex-col items-center gap-1 rounded-2xl bg-surface-muted px-2 py-3">
                <I size={20} className="text-brand-ink" />
                <span>
                  {i + 1}. {label as string}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mx-4 mt-4 space-y-2 text-center text-sm">
        {!scanning && !demo && compassStatus !== "active" && compassStatus !== "unsupported" && compassStatus !== "denied" && (
          <button type="button" onClick={onEnableCompass} className="rounded-full bg-brand-600 px-4 py-2 text-sm font-bold text-white">
            Turn on compass
          </button>
        )}
        {!scanning && !demo && (compassStatus === "unsupported" || compassStatus === "denied" || camera === "unavailable") && (
          <p className="text-muted">This device can&apos;t scan ({camera === "unavailable" ? "no camera" : "no compass"}). Use a sample scan or add spots yourself.</p>
        )}
        {!scanning && (
          <div className="flex justify-center gap-4 pt-1">
            {!demo && (
              <button type="button" onClick={runSample} className="font-semibold text-brand-ink" data-guide="sample">
                Use a sample scan
              </button>
            )}
            <button type="button" onClick={() => onRoom({ openings: [], objects: [], coverage: 1, tooDark: false, source: "sample" })} className="font-semibold text-muted">
              Skip, I&apos;ll add spots myself
            </button>
          </div>
        )}
      </div>

      <BottomBar>
        {scan.state === "scanning" || scan.state === "loading" ? (
          <PrimaryButton onClick={() => onRoom(scan.finish())} disabled={scan.coverage < 0.4}>
            {scan.coverage < 0.4 ? `Keep turning · ${Math.round(scan.coverage * 100)}%` : `Finish scan · ${Math.round(scan.coverage * 100)}%`}
          </PrimaryButton>
        ) : sample ? (
          <PrimaryButton onClick={() => {}} disabled>
            <Loader2 size={18} className="animate-spin" /> Scanning…
          </PrimaryButton>
        ) : (
          <PrimaryButton onClick={() => (demo || !canScanForReal ? runSample() : void scan.start())} disabled={!demo && !canScanForReal && camera !== "unavailable" && compassStatus !== "unsupported" && compassStatus !== "denied"}>
            <ScanLine size={18} /> {demo || canScanForReal ? "Start scan" : "Use a sample scan"}
          </PrimaryButton>
        )}
      </BottomBar>
    </div>
  );
}

/** Which way to turn to reach the nearest part of the room not scanned yet. */
function nextGap(visited: boolean[], heading: number | null): "left" | "right" {
  if (heading === null) return "right";
  let best: number | null = null;
  visited.forEach((v, i) => {
    if (v) return;
    const d = angleDiff((i + 0.5) * 15, heading);
    if (best === null || Math.abs(d) < Math.abs(best)) best = d;
  });
  return best !== null && best < 0 ? "left" : "right";
}

/**
 * A map of the room around you, seen from above. The arrow at the top is where the phone is pointing;
 * the ring turns as you turn, and each 15° slice goes green once it's been scanned.
 */
function CoverageRing({ visited, facingDeg, coverage, active, turn }: { visited: boolean[]; facingDeg: number | null; coverage: number; active: boolean; turn: "left" | "right" }) {
  const size = 220, r = 88, c = size / 2;
  const spin = facingDeg ?? 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`${Math.round(coverage * 100)}% of the room scanned`}>
      {/* Slices, placed by compass direction, turned so the top is where you're facing */}
      {visited.map((v, i) => {
        const a0 = ((i * 15 - spin - 90 + 0.75) * Math.PI) / 180, a1 = (((i + 1) * 15 - spin - 90 - 0.75) * Math.PI) / 180;
        return (
          <path
            key={i}
            d={`M ${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)}`}
            stroke={v ? "#12a46b" : "rgb(255 255 255 / 0.35)"}
            strokeWidth={14}
            strokeLinecap="butt"
            fill="none"
          />
        );
      })}
      {/* Turn direction hint: a curved arrow just inside the ring */}
      {!active || coverage < 0.95 ? (
        <g opacity={0.9} transform={turn === "left" ? `scale(-1 1) translate(${-size} 0)` : undefined}>
          <path d={`M ${c + 20} ${c - 62} A 64 64 0 0 1 ${c + 62} ${c - 18}`} stroke="#fff" strokeWidth={5} strokeLinecap="round" fill="none" />
          <path d={`M ${c + 52} ${c - 24} L ${c + 63} ${c - 10} L ${c + 70} ${c - 28}`} stroke="#fff" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      ) : null}
      {/* You: the phone points to the top */}
      <path d={`M ${c} ${c - r - 22} L ${c - 11} ${c - r - 6} L ${c + 11} ${c - r - 6} Z`} fill="#fff" />
      <text x={c} y={c + (active ? 4 : -2)} textAnchor="middle" fontSize={active ? 38 : 30} fontWeight={800} fill="#fff">
        {active ? `${Math.round(coverage * 100)}%` : "360°"}
      </text>
      <text x={c} y={c + 24} textAnchor="middle" fontSize={12} fontWeight={700} fill="rgb(255 255 255 / 0.85)">
        {active ? "of the room scanned" : "turn all the way round"}
      </text>
    </svg>
  );
}

// ─── Review ─────────────────────────────────────────────────────────────────

const KIND_ICON: Record<SuggestionKind, typeof Tv> = { window: AppWindow, tv: Tv, sofa: Armchair, table: UtensilsCrossed };

interface Editable {
  s: Suggestion;
  include: boolean;
  answered: boolean;
}

function Review({ scenario, best, floor, step, room, onRoom, manualSpots, onManualSpots, onBack, onDone }: Props & { room: RoomModel }) {
  const initial = suggestSpots(room, best.bearingDeg, floor);
  const [items, setItems] = useState<Editable[]>(() => initial.suggestions.map((s) => ({ s, include: true, answered: false })));
  const [adding, setAdding] = useState(false);
  const update = (id: string, fn: (e: Editable) => Editable) => setItems((all) => all.map((e) => (e.s.id === id ? fn(e) : e)));

  const chosen = [...items.filter((e) => e.include).map((e) => e.s.spot), ...manualSpots];

  return (
    <div className="pb-44">
      <FlowHeader
        step={step}
        title={items.length ? "Suggested spots" : "Add your spots"}
        subtitle={
          items.length
            ? `From your scan, with the tower to the ${compassWord(best.bearingDeg)}. Check each one with a tap.`
            : "We couldn't suggest spots from the scan. Add the places you're considering."
        }
        onBack={onBack}
      />
      <div className="space-y-3 px-4">
        {room.source === "sample" && items.length > 0 && (
          <p className="flex items-center gap-1.5 px-1 text-xs text-muted">
            <Wand2 size={13} /> Sample scan: a typical living room laid out around your tower
          </p>
        )}
        {initial.cautions.map((c) => (
          <p key={c} className="flex gap-2 rounded-2xl bg-warning/15 px-4 py-3 text-sm text-[#7a5200]">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {c}
          </p>
        ))}

        {items.map(({ s, include, answered }, i) => {
          const p = predictSpot(scenario, s.spot);
          const Icon = KIND_ICON[s.kind];
          return (
            <article
              key={s.id}
              data-guide={i === 0 ? "spot" : undefined}
              className={`card border p-4 transition ${include ? "border-brand-500/50" : "border-transparent opacity-60"}`}
            >
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-ink">
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{s.title}</p>
                  <p className="text-xs text-muted">{s.detail}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <ClassChip cls={p.cls} size="sm" />
                    <span className="text-xs text-muted">
                      {confidenceLabel(p.confidence)} · {Math.round(p.confidence * 100)}%
                    </span>
                  </div>
                </div>
                <label className="flex shrink-0 items-center gap-1.5 text-xs font-semibold">
                  <input type="checkbox" checked={include} onChange={(e) => update(s.id, (x) => ({ ...x, include: e.target.checked }))} className="size-4 accent-[var(--brand-600)]" />
                  Include
                </label>
              </div>

              {s.question && !answered && (
                <OneTap label={s.question} onYes={() => update(s.id, (x) => ({ ...x, answered: true }))} onNo={() => update(s.id, (x) => ({ ...x, s: answerWindow(x.s, false, best.bearingDeg), answered: true }))} />
              )}
              <OneTap
                label="Power socket within reach?"
                value={s.spot.socketNearby}
                onYes={() => update(s.id, (x) => ({ ...x, s: { ...x.s, spot: { ...x.s.spot, socketNearby: true } } }))}
                onNo={() => update(s.id, (x) => ({ ...x, s: { ...x.s, spot: { ...x.s.spot, socketNearby: false } } }))}
              />
            </article>
          );
        })}

        {manualSpots.map((s) => {
          const p = predictSpot(scenario, s);
          return (
            <div key={s.id} className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{s.name}</p>
                <p className="truncate text-xs text-muted">Added by you · {p.reasons.slice(0, 1).join("")}</p>
              </div>
              <ClassChip cls={p.cls} size="sm" />
              <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onManualSpots(manualSpots.filter((x) => x.id !== s.id))} className="text-muted hover:text-danger">
                <Trash2 size={16} />
              </button>
            </div>
          );
        })}

        {adding ? (
          <SpotForm
            index={manualSpots.length + 1}
            floor={floor}
            maxFloor={scenario.maxFloor}
            onCancel={() => setAdding(false)}
            onSave={(s) => {
              onManualSpots([...manualSpots, s]);
              setAdding(false);
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-500/40 py-3.5 font-bold text-brand-ink transition hover:bg-brand-100"
          >
            <Plus size={18} /> Add a spot yourself
          </button>
        )}

        <button type="button" onClick={() => onRoom(null)} className="flex w-full items-center justify-center gap-1.5 py-1 text-sm font-semibold text-muted">
          <RotateCcw size={14} /> Scan again
        </button>
      </div>

      <BottomBar>
        <PrimaryButton onClick={() => onDone(chosen)} disabled={chosen.length === 0} guide="see-best">
          See my best spots <ChevronRight size={18} />
        </PrimaryButton>
      </BottomBar>
    </div>
  );
}

function OneTap({ label, value, onYes, onNo }: { label: string; value?: boolean; onYes: () => void; onNo: () => void }) {
  const chip = (active: boolean) => `h-8 rounded-lg px-3 text-xs font-semibold transition ${active ? "bg-brand-600 text-white" : "bg-surface-muted"}`;
  return (
    <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
      <span className="text-sm">{label}</span>
      <div className="flex gap-1.5">
        <button type="button" onClick={onYes} aria-pressed={value === true} className={chip(value === true)}>
          Yes
        </button>
        <button type="button" onClick={onNo} aria-pressed={value === false} className={chip(value === false)}>
          No
        </button>
      </div>
    </div>
  );
}

// ─── Manual spot (PRD Tier C) ───────────────────────────────────────────────

function SpotForm({
  index,
  floor: initialFloor,
  maxFloor,
  onCancel,
  onSave,
}: {
  index: number;
  floor: number;
  maxFloor: number;
  onCancel: () => void;
  onSave: (s: SpotInput) => void;
}) {
  const [name, setName] = useState(`Spot ${index}`);
  const [floor, setFloor] = useState(initialFloor);
  const [between, setBetween] = useState<Between>("window");
  const [grille, setGrille] = useState(false);
  const [height, setHeight] = useState<SpotInput["height"]>("table");
  const [socket, setSocket] = useState(true);

  const chip = (active: boolean) => `h-9 rounded-xl px-3 text-sm font-semibold transition ${active ? "bg-brand-600 text-white" : "bg-surface-muted"}`;

  return (
    <div className="space-y-4 card border border-brand-500/40 p-4">
      <input
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, 30))}
        aria-label="Spot name"
        className="h-11 w-full rounded-xl border border-border bg-background px-3 font-semibold outline-none focus:border-brand-500"
      />
      <div className="flex flex-wrap gap-1.5">
        {["Living room", "Bedroom", "By the window", "Balcony door"].map((n) => (
          <button key={n} type="button" onClick={() => setName(n)} className="rounded-full border border-border px-2.5 py-1 text-xs">
            {n}
          </button>
        ))}
      </div>

      <Question label="What's between here and the tower?">
        {BETWEEN.map((b) => (
          <button key={b.id} type="button" onClick={() => setBetween(b.id)} aria-pressed={between === b.id} className={chip(between === b.id)}>
            {b.label}
          </button>
        ))}
      </Question>

      {(between === "window" || between === "tinted") && (
        <Question label="Security grille on the window?">
          {[false, true].map((v) => (
            <button key={String(v)} type="button" onClick={() => setGrille(v)} aria-pressed={grille === v} className={chip(grille === v)}>
              {v ? "Yes" : "No"}
            </button>
          ))}
        </Question>
      )}

      <Question label="Where would it sit?">
        {(["floor", "table", "shelf"] as const).map((h) => (
          <button key={h} type="button" onClick={() => setHeight(h)} aria-pressed={height === h} className={chip(height === h)}>
            {h === "floor" ? "On the floor" : h === "table" ? "Table height" : "High shelf"}
          </button>
        ))}
      </Question>

      <Question label="Power socket within arm's reach?">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" onClick={() => setSocket(v)} aria-pressed={socket === v} className={chip(socket === v)}>
            {v ? "Yes" : "No"}
          </button>
        ))}
      </Question>

      {maxFloor > 0 && (
        <Question label="Floor">
          {Array.from({ length: maxFloor + 1 }, (_, f) => (
            <button key={f} type="button" onClick={() => setFloor(f)} aria-pressed={floor === f} className={chip(floor === f)}>
              {f === 0 ? "Ground" : f}
            </button>
          ))}
        </Question>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="h-11 flex-1 rounded-xl border border-border font-semibold">
          Cancel
        </button>
        <button
          type="button"
          onClick={() =>
            onSave({ id: crypto.randomUUID(), name: name.trim() || `Spot ${index}`, floor, grille: grille && between !== "wall" && between !== "walls", height, socketNearby: socket, ...toSpot(between) })
          }
          className="flex h-11 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-brand-600 font-bold text-white"
        >
          <Check size={16} /> Save spot
        </button>
      </div>
    </div>
  );
}

function Question({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
