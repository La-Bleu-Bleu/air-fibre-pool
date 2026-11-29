"use client";

import { useState } from "react";
import { Camera, Check, ChevronRight, Plus, Trash2 } from "lucide-react";
import { angleDiff, compassWord } from "@/lib/spotfinder/geo";
import { predictSpot } from "@/lib/spotfinder/predict";
import type { Scenario, SectorLink, SpotInput } from "@/lib/spotfinder/types";
import type { useCompass } from "./sensors";
import { useCamera } from "./sensors";
import { BottomBar, ClassChip, FlowHeader, PrimaryButton, TowerArrow, turnHint } from "./ui";

type Between = "window" | "tinted" | "wall" | "walls";

const BETWEEN: { id: Between; label: string }[] = [
  { id: "window", label: "A window" },
  { id: "tinted", label: "Tinted window" },
  { id: "wall", label: "One wall" },
  { id: "walls", label: "Two or more walls" },
];

const toSpot = (between: Between): Pick<SpotInput, "walls" | "window"> =>
  between === "window" ? { walls: 0, window: "clear" } : between === "tinted" ? { walls: 0, window: "tinted" } : between === "wall" ? { walls: 1, window: "none" } : { walls: 2, window: "none" };

/** Room walk (PRD F-04 Tier C manual marking + F-05 arrow + F-06 live feedback per spot). */
export function WalkStep({
  scenario,
  best,
  floor,
  spots,
  onSpots,
  heading,
  compassStatus,
  onEnableCompass,
  onBack,
  onDone,
}: {
  scenario: Scenario;
  best: SectorLink;
  floor: number;
  spots: SpotInput[];
  onSpots: (s: SpotInput[]) => void;
  heading: number | null;
  compassStatus: ReturnType<typeof useCompass>["status"];
  onEnableCompass: () => void;
  onBack: () => void;
  onDone: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const { videoRef, state: camera } = useCamera(true);
  const relative = heading === null ? null : angleDiff(best.bearingDeg, heading);
  const facing = relative !== null && Math.abs(relative) < 15;

  return (
    <div className="pb-44">
      <FlowHeader
        step={{ n: 3, of: 4 }}
        title="Walk your rooms"
        subtitle="Stand where you might put the router, face the tower, and add the spot. Try 2 or 3 places."
        onBack={onBack}
      />

      {/* Camera with the tower direction on top */}
      <div className="relative mx-4 aspect-[4/5] overflow-hidden rounded-[var(--radius-card)] bg-brand-900">
        <video ref={videoRef} playsInline muted className={`absolute inset-0 size-full object-cover ${camera === "live" ? "" : "hidden"}`} />
        {camera !== "live" && (
          <div className="bg-brand-gradient absolute inset-0 grid place-items-center opacity-80">
            <span className="flex items-center gap-2 text-sm text-white/80">
              <Camera size={16} /> {camera === "unavailable" ? "Camera not available, use the arrow" : "Starting camera…"}
            </span>
          </div>
        )}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-black/10 via-transparent to-black/40">
          <TowerArrow relativeDeg={relative ?? best.bearingDeg} size={110} facing={facing} />
          <p className="rounded-full bg-black/50 px-3 py-1.5 text-sm font-semibold text-white backdrop-blur">
            {compassStatus === "active"
              ? facing
                ? "Facing the tower"
                : turnHint(relative!)
              : `Tower is ${compassWord(best.bearingDeg)} (north is up)`}
          </p>
          {compassStatus !== "active" && compassStatus !== "unsupported" && (
            <button type="button" onClick={onEnableCompass} className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-brand-700">
              Turn on compass
            </button>
          )}
        </div>
        <span className="absolute top-3 left-3 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
          {best.sector.siteName} · {Math.abs(best.elevationDeg).toFixed(1)}° {best.elevationDeg >= 0 ? "up" : "down"}
        </span>
      </div>

      {/* Marked spots with their predicted class */}
      <section className="mx-4 mt-4 space-y-2">
        {spots.map((s) => {
          const p = predictSpot(scenario, s);
          return (
            <div key={s.id} className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{s.name}</p>
                <p className="truncate text-xs text-muted">{p.reasons.slice(0, 2).join(" · ")}</p>
              </div>
              <ClassChip cls={p.cls} size="sm" />
              <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onSpots(spots.filter((x) => x.id !== s.id))} className="text-muted hover:text-danger">
                <Trash2 size={16} />
              </button>
            </div>
          );
        })}

        {adding ? (
          <SpotForm
            index={spots.length + 1}
            floor={floor}
            maxFloor={scenario.maxFloor}
            onCancel={() => setAdding(false)}
            onSave={(s) => {
              onSpots([...spots, s]);
              setAdding(false);
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-500/40 py-4 font-bold text-brand-ink transition hover:bg-brand-100"
          >
            <Plus size={18} /> Add a spot here
          </button>
        )}
      </section>

      <BottomBar>
        <PrimaryButton onClick={onDone} disabled={spots.length === 0}>
          See my best spots <ChevronRight size={18} />
        </PrimaryButton>
      </BottomBar>
    </div>
  );
}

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
    <div className="space-y-4 rounded-[var(--radius-card)] border border-brand-500/40 bg-surface p-4">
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
