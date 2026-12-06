import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { resetDemoStore } from "@/lib/demo-store";
import { DEMO_COOKIE } from "@/lib/mode";
import { safeNext } from "@/lib/safe-path";

/**
 * How the MyDialog host opens this app inside it: /demo?to=/spot switches on demo mode
 * (keeping any demo household already in progress) and goes to that page.
 * Only paths on this site are allowed, so it can't be used to send people elsewhere.
 */
export async function GET(request: NextRequest) {
  await setDemoCookie();
  return NextResponse.redirect(new URL(target(request.nextUrl.searchParams.get("to")), request.url));
}

/**
 * "Presentation mode" on the sign-in page: a fresh demo household, then MyDialog (or the form's next).
 * A plain form post with a 303, not a server action: the home is a static page behind a rewrite, which the
 * client router can't render, so an action's redirect cost a second round trip and felt slow.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  await resetDemoStore();
  await setDemoCookie();
  return NextResponse.redirect(new URL(target(form?.get("next")), request.url), 303);
}

function target(to: FormDataEntryValue | string | null | undefined) {
  const safe = safeNext(to);
  return safe && !safe.startsWith("/demo") ? safe : "/";
}

async function setDemoCookie() {
  (await cookies()).set(DEMO_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
}
