"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/*
 * The trial runner's actions. Each calls one admin_* function in supabase/migrations/20261207000000_trial.sql,
 * which checks the caller is listed in public.admins, so these are safe to expose like any other action.
 */

export type AdminResult = { ok?: string; error?: string } | null;

const type = z.enum(["scroll", "clutch", "binge"]);
const tier = z.enum(["m30", "h1", "h3", "h6", "h12"]);
const who = z
  .string()
  .optional()
  .transform((v) => (v ? v : null)); // empty: everyone

async function call(fn: string, args: Record<string, unknown>) {
  const { data, error } = await (await createClient()).rpc(fn, args);
  if (error) return { error: error.message };
  refresh();
  return { data };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export async function grantPoints(_: AdminResult, form: FormData): Promise<AdminResult> {
  const p = z
    .object({ profile: who, points: z.coerce.number().int(), note: z.string().max(60) })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Enter whole points and a short note." };
  const r = await call("admin_grant_points", { p_profile: p.data.profile, p_points: p.data.points, p_note: p.data.note });
  return "error" in r ? { error: r.error } : { ok: `${p.data.points} points to ${plural(Number(r.data), "tester")}.` };
}

export async function grantBooster(_: AdminResult, form: FormData): Promise<AdminResult> {
  const p = z.object({ profile: who, type, tier, note: z.string().max(60) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Pick a booster type and size." };
  const r = await call("admin_grant_booster", { p_profile: p.data.profile, p_type: p.data.type, p_tier: p.data.tier, p_note: p.data.note });
  return "error" in r ? { error: r.error } : { ok: `Booster sent to ${plural(Number(r.data), "tester")}.` };
}

export async function resetTester(_: AdminResult, form: FormData): Promise<AdminResult> {
  const p = z.object({ profile: z.uuid(), confirm: z.literal("on") }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Tick the box to confirm." };
  const r = await call("admin_reset_tester", { p_profile: p.data.profile });
  return "error" in r ? { error: r.error } : { ok: "Reset. They start again with the welcome points and intro." };
}

export async function saveReward(_: AdminResult, form: FormData): Promise<AdminResult> {
  const p = z
    .object({
      id: z.string(),
      title: z.string(),
      subtitle: z.string(),
      type,
      tier,
      days: z.coerce.number().int().min(1).max(60).optional().or(z.literal("").transform(() => undefined)),
      active: z.enum(["on"]).optional(),
    })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Check the voucher fields." };
  const r = await call("admin_save_reward", {
    p_id: p.data.id.trim().toLowerCase(),
    p_title: p.data.title,
    p_subtitle: p.data.subtitle,
    p_type: p.data.type,
    p_tier: p.data.tier,
    p_days_left: p.data.days ?? null,
    p_active: p.data.active === "on",
  });
  return "error" in r ? { error: r.error } : { ok: "Voucher saved." };
}
