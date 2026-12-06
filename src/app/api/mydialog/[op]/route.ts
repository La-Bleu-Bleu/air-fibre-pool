import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/*
 * Changes from the MyDialog page for signed-in testers. Each op calls one database function, which holds
 * the rules (see supabase/migrations/20261206000000_mydialog.sql) and answers with the new state.
 * Errors the person should see (e.g. "You need 32 more Star Points") come back as { error } with status 400.
 */

const type = z.enum(["scroll", "clutch", "binge"]);
const tier = z.enum(["m30", "h1", "h3", "h6", "h12"]);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const OPS = {
  result: {
    fn: "mydialog_record_result",
    body: z.object({ game: z.enum(["rush", "mines", "olinda"]), ms: z.number().int().min(0), won: z.boolean(), result: z.record(z.string(), z.unknown()).optional() }),
    args: (b: { game: string; ms: number; won: boolean; result?: Record<string, unknown> }) => ({ p_game: b.game, p_ms: b.ms, p_won: b.won, p_result: b.result ?? {} }),
  },
  chest: {
    fn: "mydialog_open_chest",
    body: z.object({ day }),
    args: (b: { day: string }) => ({ p_day: b.day }),
  },
  buy: {
    fn: "mydialog_buy_booster",
    body: z.object({ type, tier }),
    args: (b: { type: string; tier: string }) => ({ p_type: b.type, p_tier: b.tier }),
  },
  activate: {
    fn: "mydialog_activate",
    body: z.object({ id: z.uuid() }),
    args: (b: { id: string }) => ({ p_booster: b.id }),
  },
  gift: {
    fn: "mydialog_gift",
    body: z.object({ id: z.uuid(), msisdn: z.string().nullable(), name: z.string().max(60) }),
    args: (b: { id: string; msisdn: string | null; name: string }) => ({ p_booster: b.id, p_msisdn: b.msisdn, p_name: b.name }),
  },
  thank: {
    fn: "mydialog_thank",
    body: z.object({ id: z.uuid() }),
    args: (b: { id: string }) => ({ p_gift: b.id }),
  },
  claim: {
    fn: "mydialog_claim_reward",
    body: z.object({ id: z.string().max(40) }),
    args: (b: { id: string }) => ({ p_reward: b.id }),
  },
  // trial: name for the leaderboard, 5G or 4G phone, onboarded, kept for the guided tour to come (leave a field out to keep it)
  prefs: {
    fn: "mydialog_set_prefs",
    body: z.object({ name: z.string().max(40).optional(), phone5g: z.boolean().optional(), onboarded: z.boolean().optional() }),
    args: (b: { name?: string; phone5g?: boolean; onboarded?: boolean }) => ({
      p_name: b.name ?? null,
      p_phone_5g: b.phone5g ?? null,
      p_onboarded: b.onboarded ?? null,
    }),
  },
  feedback: {
    fn: "mydialog_feedback",
    body: z.object({
      message: z.string().trim().min(1).max(2000),
      mood: z.enum(["good", "ok", "bad"]).nullable(),
      context: z.record(z.string(), z.unknown()),
    }),
    args: (b: { message: string; mood: string | null; context: Record<string, unknown> }) => ({
      p_message: b.message,
      p_mood: b.mood,
      p_context: b.context,
    }),
  },
  event: {
    fn: "mydialog_event",
    body: z.object({ name: z.string().regex(/^[a-z_]{1,40}$/), props: z.record(z.string(), z.unknown()).optional() }),
    args: (b: { name: string; props?: Record<string, unknown> }) => ({ p_name: b.name, p_props: b.props ?? {} }),
  },
} as const;

export async function POST(request: Request, ctx: RouteContext<"/api/mydialog/[op]">) {
  const { op } = await ctx.params;
  const def = OPS[op as keyof typeof OPS];
  if (!def) return Response.json({ error: "Unknown action." }, { status: 404 });

  const parsed = def.body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request." }, { status: 400 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return Response.json({ error: "Sign in first." }, { status: 401 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each op's args match its own body schema
  const { data, error } = await supabase.rpc(def.fn, (def.args as (b: any) => Record<string, unknown>)(parsed.data));
  if (error) return Response.json({ error: error.message }, { status: 400 });
  return Response.json(data);
}
