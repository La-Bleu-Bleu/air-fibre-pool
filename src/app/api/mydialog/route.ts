import { isDemo } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

/**
 * What the MyDialog page (public/mydialog) runs on:
 * - { mode: "demo" }: demo mode, so it keeps its data in the browser as before
 * - { mode: "real", state }: signed in, so 5G Boosters, Star Points and puzzles come from Supabase
 * - 401 { mode: "none" }: neither, so the page sends people to sign in
 */
export async function GET() {
  if (await isDemo()) return Response.json({ mode: "demo" });
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return Response.json({ mode: "none" }, { status: 401 });

  const { data, error } = await supabase.rpc("mydialog_state");
  if (error) return Response.json({ mode: "real", error: error.message }, { status: 500 });
  return Response.json({ mode: "real", state: data });
}
