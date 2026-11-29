"use client";

import { ArrowLeft, Navigation, Signal, SignalHigh, SignalLow, SignalZero, X } from "lucide-react";
import Link from "next/link";
import { CLASS_LABEL } from "@/lib/spotfinder/predict";
import type { SignalClass } from "@/lib/spotfinder/rf";
import type { SectorLink } from "@/lib/spotfinder/types";

/** Signal class as icon + text + colour (never colour alone: PRD 5.7 accessibility). */
const classStyle: Record<SignalClass, { icon: typeof Signal; className: string }> = {
  excellent: { icon: Signal, className: "bg-success/15 text-success" },
  good: { icon: SignalHigh, className: "bg-success/10 text-success" },
  marginal: { icon: SignalLow, className: "bg-warning/15 text-[#a06b00]" },
  not_viable: { icon: SignalZero, className: "bg-danger/10 text-danger" },
};

export function ClassChip({ cls, size = "md" }: { cls: SignalClass; size?: "sm" | "md" }) {
  const { icon: Icon, className } = classStyle[cls];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-bold ${className} ${size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"}`}>
      <Icon size={size === "sm" ? 12 : 14} aria-hidden /> {CLASS_LABEL[cls]}
    </span>
  );
}

export const confidenceLabel = (c: number) => (c >= 0.8 ? "High confidence" : c >= 0.5 ? "Medium confidence" : "Low confidence");

/** An arrow pointing `relativeDeg` clockwise from straight ahead (0 = ahead). Null shows a neutral state. */
export function TowerArrow({ relativeDeg, size = 120, facing }: { relativeDeg: number | null; size?: number; facing?: boolean }) {
  return (
    <div
      className={`grid place-items-center rounded-full transition-colors ${facing ? "bg-success/90" : "bg-white/90"} shadow-xl`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Navigation
        size={size * 0.5}
        className={`transition-transform duration-150 ${facing ? "text-white" : "text-brand-600"} ${relativeDeg === null ? "opacity-40" : ""}`}
        style={{ transform: `rotate(${(relativeDeg ?? 0) - 45}deg)` }} // lucide's Navigation icon points north-east at 0°
        fill="currentColor"
      />
    </div>
  );
}

export function FlowHeader({
  step,
  title,
  subtitle,
  onBack,
}: {
  step?: { n: number; of: number };
  title: string;
  subtitle?: React.ReactNode;
  onBack?: () => void;
}) {
  return (
    <header className="px-5 pt-[max(env(safe-area-inset-top),16px)] pb-4">
      <div className="flex items-center justify-between">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 grid size-10 place-items-center rounded-full hover:bg-surface-muted">
            <ArrowLeft size={20} />
          </button>
        ) : (
          <span />
        )}
        {step && (
          <div className="flex items-center gap-1.5" aria-label={`Step ${step.n} of ${step.of}`}>
            {Array.from({ length: step.of }, (_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all ${i < step.n ? "w-6 bg-brand-600" : "w-3 bg-border"}`} />
            ))}
          </div>
        )}
        <Link href="/" aria-label="Close" className="-mr-2 grid size-10 place-items-center rounded-full hover:bg-surface-muted">
          <X size={20} />
        </Link>
      </div>
      <h1 className="mt-3 text-[26px] font-extrabold leading-tight tracking-tight">{title}</h1>
      {subtitle && <div className="mt-1.5 text-[15px] text-muted">{subtitle}</div>}
    </header>
  );
}

export function PrimaryButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="bg-brand-gradient flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-bold text-white shadow-lg shadow-brand-600/30 transition active:scale-[0.99] disabled:opacity-50 disabled:shadow-none"
    >
      {children}
    </button>
  );
}

/** Bottom action area that stays above the phone's home indicator (this flow hides the tab bar). */
export function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[440px] border-t border-border bg-background/95 px-5 pt-3 pb-[max(env(safe-area-inset-bottom),16px)] backdrop-blur-xl">
      {children}
    </div>
  );
}

export function pathSummary(link: SectorLink) {
  const top = link.obstructions[0];
  if (!top || top.lossDb < 3) return "Clear path";
  if (top.lossDb < 12) return `Mostly clear path (${top.label.toLowerCase()} in part of the way)`;
  return `Partly blocked by ${top.label.toLowerCase()}`;
}

export function turnHint(relative: number) {
  const a = Math.round(Math.abs(relative));
  if (a > 150) return "The tower is behind you";
  return `Turn ${a}° to your ${relative > 0 ? "right" : "left"}`;
}
