import { findHousehold, isDemo } from "@/lib/data";
import { notificationsFor } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

/**
 * What the MyDialog page (public/mydialog) runs on:
 * - { mode: "demo", airfibre }: demo mode, so it keeps its data in the browser as before
 * - { mode: "real", state, airfibre }: signed in, so 5G Boosters, Star Points and puzzles come from Supabase
 * - 401 { mode: "none" }: neither, so the page sends people to sign in
 *
 * airfibre: the Air Fibre household's notifications (requests, running low, renewal), for MyDialog's bell,
 * and the household's people, so 5G Boosters can offer a booster to someone running low. Null without a household.
 */
export async function GET() {
  if (await isDemo()) return Response.json({ mode: "demo", airfibre: await airFibre() });
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return Response.json({ mode: "none" }, { status: 401 });

  const [{ data, error }, airfibre] = await Promise.all([supabase.rpc("mydialog_state"), airFibre()]);
  if (error) return Response.json({ mode: "real", error: error.message }, { status: 500 });
  return Response.json({ mode: "real", state: data, airfibre });
}

async function airFibre() {
  const household = await findHousehold().catch(() => null);
  if (!household) return null;
  const low = household.members.filter(
    (m) => m.kind === "line" && m.id !== household.viewer.memberId && m.status === "active" && m.allocatedGb > 0 && m.usedGb / m.allocatedGb >= 0.8,
  );
  return {
    name: household.name,
    isOwner: household.viewer.isOwner,
    notes: notificationsFor(household).map(({ id, tone, title, body, href, cta, when }) => ({ id, tone, title, body, href, cta, when })),
    // who's running low, so the bell can offer "gift a 5G booster" next to "give more pool data"
    low: low.map((m) => ({ memberId: m.id, name: m.displayLabel, left: Math.max(0, Math.round((m.allocatedGb - m.usedGb) * 10) / 10) })),
  };
}
