import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Sign out from a plain form (the MyDialog page's Trial sheet), then back to sign-in for MyDialog. */
export async function POST(request: NextRequest) {
  await (await createClient()).auth.signOut();
  return NextResponse.redirect(new URL("/login?next=/mydialog", request.url), 303);
}
