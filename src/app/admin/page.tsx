import { connection } from "next/server";
import { isDemo } from "@/lib/data";
import { formatMsisdn } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "./action-form";
import { grantBooster, grantPoints, resetTester, saveReward } from "./actions";

export const metadata = { title: "Trial admin · MyDialog" };

/*
 * The trial runner's page: who signed up and what they do, feedback, and tools to run campaigns (points,
 * boosters, vouchers) or start a tester over. Only for numbers in public.admins (checked by the database).
 */

interface Tester {
  id: string;
  name: string;
  msisdn: string | null;
  joined: string;
  lastSeen: string | null;
  onboarded: boolean;
  phone5g: boolean;
  balance: number;
  boosters: number;
  activated: number;
  bought: number;
  giftsSent: number;
  giftsReceived: number;
  puzzleDays: number;
  lastPuzzle: string | null;
  chests: number;
  flagged: number;
  household: string | null;
  feedback: number;
}
interface Overview {
  today: string;
  testers: Tester[];
  feedback: { id: number; at: string; mood: string | null; message: string; context: Record<string, unknown>; name: string; msisdn: string }[];
  days: { day: string; active: number; puzzlers: number; chests: number; gifts: number; activations: number; dataRequests: number; feedback: number }[];
  rewards: { id: string; title: string; subtitle: string; type: string; tier: string; days_left: number | null; active: boolean; source: string }[];
  admins: string[];
}

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–";
const num = (m: string | null) => (m ? formatMsisdn(m) : "–");
const MOOD: Record<string, string> = { good: "😀", ok: "😐", bad: "😞" };
const TYPES = ["scroll", "clutch", "binge"];
const TIERS = [
  ["m30", "30 min"],
  ["h1", "1 hour"],
  ["h3", "3 hours"],
  ["h6", "6 hours"],
  ["h12", "12 hours"],
];

const input = "h-9 rounded-lg border border-border bg-surface px-2 text-sm";
const Select = ({ name, options, defaultValue }: { name: string; options: string[][]; defaultValue?: string }) => (
  <select name={name} defaultValue={defaultValue} className={input}>
    {options.map(([v, l]) => (
      <option key={v} value={v}>
        {l}
      </option>
    ))}
  </select>
);
const BoosterFields = () => (
  <>
    <Select name="type" options={TYPES.map((t) => [t, t[0].toUpperCase() + t.slice(1)])} />
    <Select name="tier" options={TIERS} defaultValue="h1" />
  </>
);

export default async function AdminPage() {
  await connection(); // live data for whoever is signed in: never prerendered
  if (await isDemo())
    return <Notice title="Not in demo mode">The admin page works with real sign-ins. Exit the demo and sign in with an admin number.</Notice>;

  const { data, error } = await (await createClient()).rpc("admin_overview");
  if (error)
    return (
      <Notice title="Admins only">
        Your number isn&apos;t on the admin list. In the Supabase SQL editor, run{" "}
        <code className="rounded bg-surface-muted px-1">insert into public.admins (msisdn) values (&apos;94771234567&apos;);</code> with your
        number as it&apos;s stored: country code, no + or leading 0 (077 123 4567 → 94771234567, 012 345 6789 → 60123456789),
        then reload.
      </Notice>
    );
  const o = data as Overview;
  const weekAgo = Date.parse(o.today) - 6 * 864e5; // the last 7 Colombo days, from the database's today
  const t0 = o.days[0];

  return (
    // breaks out of the app's phone-width column: this page is for a laptop
    <div className="fixed inset-0 z-50 overflow-auto bg-background">
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">MyDialog trial</p>
            <h1 className="text-2xl font-extrabold">Admin</h1>
          </div>
          <nav className="flex flex-wrap gap-2 text-sm font-semibold">
            {["testers", "feedback", "events", "results"].map((w) => (
              <a key={w} href={`/admin/export?what=${w}`} className="rounded-lg border border-border bg-surface px-3 py-1.5">
                ⬇ {w}.csv
              </a>
            ))}
          </nav>
        </header>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          {[
            ["Testers", o.testers.length],
            ["Did the intro", o.testers.filter((t) => t.onboarded).length],
            ["Active today", t0?.active ?? 0],
            ["Active this week", o.testers.filter((t) => t.lastSeen && Date.parse(t.lastSeen) > weekAgo).length],
            ["Played today", t0?.puzzlers ?? 0],
            ["Feedback", o.feedback.length],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-border bg-surface p-3">
              <p className="text-xs text-muted">{label}</p>
              <p className="text-2xl font-extrabold">{value}</p>
            </div>
          ))}
        </section>

        <Card title="Last 14 days" note="Active = opened MyDialog. Times are Asia/Colombo.">
          <Table
            head={["Day", "Active", "Played puzzles", "Chests", "Boosters gifted", "Switched on", "Data requests", "Feedback"]}
            rows={o.days.map((d) => [d.day, d.active, d.puzzlers, d.chests, d.gifts, d.activations, d.dataRequests, d.feedback])}
          />
        </Card>

        <Card title="Campaigns" note="Leave the tester empty to send to everyone. Points are test points.">
          <div className="space-y-3">
            <ActionForm action={grantPoints} submit="Give points">
              <TesterPicker testers={o.testers} />
              <input name="points" type="number" required defaultValue={25} className={`${input} w-24`} aria-label="Points" />
              <input name="note" defaultValue="From the trial team" maxLength={60} className={`${input} w-56`} aria-label="Note" />
            </ActionForm>
            <ActionForm action={grantBooster} submit="Give booster">
              <TesterPicker testers={o.testers} />
              <BoosterFields />
              <input name="note" defaultValue="From the trial team" maxLength={60} className={`${input} w-56`} aria-label="Note" />
            </ActionForm>
          </div>
        </Card>

        <Card title="Vouchers on the Rewards page" note="Testers claim each voucher once; the booster lasts 7 days. Switch one off to hide it.">
          <Table
            head={["Id", "Title", "Booster", "Claim within", "Shown"]}
            rows={o.rewards.map((r) => [r.id, `${r.title} · ${r.subtitle}`, `${r.type} ${r.tier}`, r.days_left ? `${r.days_left} days` : "–", r.active ? "Yes" : "No"])}
          />
          <div className="mt-3">
            <ActionForm action={saveReward} submit="Save voucher">
              <input name="id" required placeholder="id, e.g. week-2" className={`${input} w-32`} />
              <input name="title" required maxLength={40} placeholder="Title" className={`${input} w-40`} />
              <input name="subtitle" maxLength={60} placeholder="Subtitle" className={`${input} w-56`} />
              <BoosterFields />
              <input name="days" type="number" min={1} max={60} placeholder="Days" className={`${input} w-20`} />
              <label className="flex h-9 items-center gap-1 text-sm">
                <input name="active" type="checkbox" defaultChecked /> Shown
              </label>
            </ActionForm>
            <p className="mt-1 text-xs text-muted">Saving an existing id changes that voucher.</p>
          </div>
        </Card>

        <Card title={`Testers (${o.testers.length})`} note="Newest activity first. Flagged: a day's puzzles finished in under 45 s.">
          <Table
            head={["Name", "Number", "Last seen", "Joined", "Phone", "Points", "Boosters", "Switched on", "Bought", "Gifts out / in", "Puzzle days", "Last puzzle", "Chests", "Flagged", "Household", "Feedback", ""]}
            rows={o.testers.map((t) => [
              t.name || "–",
              num(t.msisdn),
              when(t.lastSeen),
              when(t.joined),
              t.phone5g ? "5G" : "4G",
              t.balance,
              t.boosters,
              t.activated,
              t.bought,
              `${t.giftsSent} / ${t.giftsReceived}`,
              t.puzzleDays,
              t.lastPuzzle ?? "–",
              t.chests,
              t.flagged || "",
              t.household ?? "–",
              t.feedback || "",
              <details key="a" className="text-left">
                <summary className="cursor-pointer text-brand-ink">Reset</summary>
                <div className="mt-2 w-64">
                  <ActionForm action={resetTester} submit="Reset tester" danger>
                    <input type="hidden" name="profile" value={t.id} />
                    <label className="flex items-start gap-1.5 text-xs">
                      <input type="checkbox" name="confirm" className="mt-0.5" />
                      Delete their points, boosters, gifts, vouchers and puzzle results. Their household stays.
                    </label>
                  </ActionForm>
                </div>
              </details>,
            ])}
          />
        </Card>

        <Card title={`Feedback (${o.feedback.length})`} note="Newest first, last 200.">
          <ul className="divide-y divide-border">
            {o.feedback.map((f) => (
              <li key={f.id} className="py-3">
                <p className="text-sm">
                  <span className="mr-1 text-lg">{f.mood ? MOOD[f.mood] : "💬"}</span>
                  <b>{f.name}</b> <span className="text-muted">{num(f.msisdn)} · {when(f.at)}</span>
                </p>
                <p className="mt-1 whitespace-pre-wrap">{f.message}</p>
                <p className="mt-1 text-xs text-muted">
                  {[f.context.app, f.context.view, f.context.path].filter(Boolean).join(" · ")}
                  {f.context.w ? ` · ${f.context.w}×${f.context.h}` : ""}
                </p>
              </li>
            ))}
            {o.feedback.length === 0 && <li className="py-3 text-sm text-muted">No feedback yet.</li>}
          </ul>
        </Card>

        <p className="pb-6 text-xs text-muted">
          Admins: {o.admins.map(num).join(", ")}. Add or remove admins in the Supabase SQL editor (table public.admins).
        </p>
      </div>
    </div>
  );
}

function TesterPicker({ testers }: { testers: Tester[] }) {
  return (
    <select name="profile" defaultValue="" className={`${input} max-w-56`} aria-label="Tester">
      <option value="">Everyone ({testers.length})</option>
      {testers.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name || "No name"} · {num(t.msisdn)}
        </option>
      ))}
    </select>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="font-bold">{title}</h2>
      {note && <p className="mb-3 text-xs text-muted">{note}</p>}
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted">
            {head.map((h) => (
              <th key={h} className="whitespace-nowrap px-2 py-1.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="whitespace-nowrap px-2 py-1.5 align-top">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-4 mt-10 rounded-2xl border border-border bg-surface p-5">
      <h1 className="text-lg font-bold">{title}</h1>
      <p className="mt-2 text-sm text-muted">{children}</p>
    </div>
  );
}
