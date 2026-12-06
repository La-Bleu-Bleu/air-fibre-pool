import Link from "next/link";
import { Bell, ChevronRight, Layers, Radio, SlidersHorizontal, Sparkles, Users } from "lucide-react";
import { Badge } from "@/components/badge";
import { DemoResetButton } from "@/components/demo-reset-button";
import { MemberAvatar } from "@/components/member-avatar";
import { PoolRing } from "@/components/pool-ring";
import { getHousehold, isDemo } from "@/lib/data";
import { daysLeft, formatGb, formatLkr } from "@/lib/format";
import { badgeCount, notificationsFor } from "@/lib/notifications";
import { formatMsisdn } from "@/lib/pricing";
import { resetDemo } from "../actions";
import { SimulateUsageButton } from "./simulate-usage-button";

export default async function HomePage() {
  const household = await getHousehold();
  const demo = await isDemo();
  const { pool, members, viewer } = household;
  const me = members.find((m) => m.id === viewer.memberId)!;
  const usedGb = members.reduce((sum, m) => sum + m.usedGb, 0);
  const remainingGb = Math.max(0, pool.sizeGb - usedGb);
  const unallocatedGb = pool.sizeGb - members.reduce((sum, m) => sum + m.allocatedGb, 0);
  const alerts = badgeCount(notificationsFor(household));

  // Shortcuts in place of a tab bar, like 5G Boosters' (MyDialog's bottom bar and Back do the rest)
  const shortcuts = [
    ...(viewer.isOwner
      ? [
          { href: "/build", label: "Pool", icon: Layers },
          { href: "/allocate", label: "Allocate", icon: SlidersHorizontal },
        ]
      : []),
    { href: "/household", label: "Household", icon: Users },
    { href: "/dia", label: "Ask Dia", icon: Sparkles },
    { href: "/notifications", label: "Alerts", icon: Bell, count: alerts },
  ];
  const cta = viewer.isOwner
    ? { href: "/build?edit=1", label: "Top up" }
    : me.status === "active"
      ? { href: "/household", label: "Ask for more" }
      : null;

  return (
    <div className="px-[18px] pt-3">
      {/* The pool, as a banner like 5G Boosters' "free boosters to claim" */}
      <section className="bg-banner relative overflow-hidden rounded-2xl p-4 text-white">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <PoolRing members={members} sizeGb={pool.sizeGb} size={124} />
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="text-[28px] font-bold leading-none">{Math.round(remainingGb)}</p>
                <p className="mt-1 text-[11px] text-white/80">of {pool.sizeGb} GB left</p>
              </div>
            </div>
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-white/75">Household pool</p>
            <p className="text-base font-semibold leading-snug">{household.name}</p>
            <p className="text-xs text-white/85">
              Renews in {daysLeft(pool.cycleEnd)} days
              {viewer.isOwner && (
                <>
                  <br />
                  {formatLkr(pool.priceLkr)}/month
                </>
              )}
            </p>
            {cta && (
              <Link
                href={cta.href}
                className="mt-2 inline-flex rounded-[10px] bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.05em] text-magenta-500"
              >
                {cta.label}
              </Link>
            )}
          </div>
        </div>
      </section>

      <nav aria-label="Air Fibre" className="mt-4 grid grid-cols-5 gap-1">
        {shortcuts.map(({ href, label, icon: Icon, count }) => (
          <Link key={href} href={href} className="group flex flex-col items-center gap-1.5 text-center text-[11px] leading-tight font-medium">
            <span className="relative grid size-[52px] place-items-center rounded-[15px] bg-surface text-magenta-500 shadow-[0_1px_2px_rgba(40,20,60,.06)] transition group-active:scale-95">
              <Icon size={24} strokeWidth={1.8} />
              {count ? (
                <span className="absolute -top-1.5 -right-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-background bg-magenta-500 px-1 text-[10px] font-bold text-white">
                  {count}
                </span>
              ) : null}
            </span>
            {label}
          </Link>
        ))}
      </nav>

      {me.status === "invited" && (
        <Link href="/household" className="card mt-4 flex items-center gap-3 border border-accent-500/30 p-4">
          <span className="grid size-10 place-items-center rounded-2xl bg-accent-500/15 text-accent-500">
            <Sparkles size={18} />
          </span>
          <span className="flex-1">
            <span className="block font-semibold">You&apos;ve been invited</span>
            <span className="text-sm text-muted">Join {household.name} to start sharing data</span>
          </span>
        </Link>
      )}

      {/* SpotFinder entry (PRD: "Find the best spot") */}
      <Link href="/spot" className="card mt-4 flex items-center gap-3 p-4">
        <span className="bg-brand-gradient grid size-11 shrink-0 place-items-center rounded-[14px] text-white">
          <Radio size={20} />
        </span>
        <span className="flex-1">
          <span className="block text-sm font-semibold">Find the best spot for your router</span>
          <span className="text-xs text-muted">Check signal around your home before you plug in</span>
        </span>
        <ChevronRight size={18} className="text-muted" />
      </Link>

      {/* Members */}
      <section className="pt-6">
        <div className="mb-3 flex items-baseline justify-between px-0.5">
          <h2 className="text-base font-semibold">Who&apos;s using what</h2>
          <span className="text-xs text-muted">{members.length} connections</span>
        </div>

        <ul className="space-y-2.5">
          {members.map((m) => {
            const pct = m.allocatedGb > 0 ? Math.min(100, (m.usedGb / m.allocatedGb) * 100) : 0;
            const invited = m.status === "invited";
            const low = !invited && m.allocatedGb > 0 && pct >= 80;
            const isMe = m.id === viewer.memberId;
            // Members only see their own number; the owner sees everyone's.
            const subtitle =
              m.kind === "home" ? "Air Fibre router" : (viewer.isOwner || isMe) && m.msisdn ? formatMsisdn(m.msisdn) : "Mobile line";
            return (
              <li
                key={m.id}
                className={`card border p-4 ${isMe && !viewer.isOwner ? "border-brand-500" : "border-transparent"}`}
              >
                <div className="flex items-center gap-3">
                  <MemberAvatar kind={m.kind} color={m.color} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
                      <span>{m.displayLabel}</span>
                      {m.role === "owner" && <Badge>Owner</Badge>}
                      {invited && <Badge tone="accent">Invited</Badge>}
                    </p>
                    <p className="truncate text-xs text-muted">{subtitle}</p>
                  </div>
                  <p className="text-right text-sm">
                    <span className="font-bold">{formatGb(m.usedGb)}</span>
                    <span className="text-muted"> / {formatGb(m.allocatedGb)}</span>
                  </p>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: low ? "var(--danger)" : m.color }}
                  />
                </div>
                {low && (
                  <p className="mt-2 flex items-center justify-between text-xs font-semibold text-danger">
                    {m.usedGb >= m.allocatedGb ? "Allocation used up" : `Running low: ${formatGb(m.allocatedGb - m.usedGb)} left`}
                    {isMe && !viewer.isOwner && (
                      <Link href="/household" className="text-magenta-500">
                        Ask for more →
                      </Link>
                    )}
                  </p>
                )}
                {!invited && m.allocatedGb === 0 && (
                  <p className="mt-2 text-xs font-semibold text-muted">No data allocated yet</p>
                )}
                {invited && <p className="mt-2 text-xs font-semibold text-muted">Waiting for them to accept the invite</p>}
              </li>
            );
          })}
        </ul>

        {viewer.isOwner && unallocatedGb > 0 && (
          <p className="mt-3 px-1 text-sm text-muted">
            <span className="font-bold text-foreground">{formatGb(unallocatedGb)}</span> unallocated.{" "}
            <Link href="/allocate" className="font-semibold text-magenta-500">
              Allocate it
            </Link>
          </p>
        )}

        {/* Prototype-only controls */}
        {demo ? (
          <form action={resetDemo} className="mt-8 flex justify-center">
            <DemoResetButton className="text-xs font-semibold text-muted underline-offset-2 hover:underline">Reset demo data</DemoResetButton>
          </form>
        ) : (
          viewer.isOwner && <SimulateUsageButton />
        )}
      </section>
    </div>
  );
}
