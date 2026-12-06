import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE } from "@/lib/mode";
import { safeNext } from "@/lib/safe-path";

/**
 * How the MyDialog host opens this app inside it: /demo?to=/spot switches on demo mode
 * (keeping any demo household already in progress) and goes to that page.
 * Only paths on this site are allowed, so it can't be used to send people elsewhere.
 */
export async function GET(request: NextRequest) {
  const to = safeNext(request.nextUrl.searchParams.get("to"));
  const safe = to && !to.startsWith("/demo") ? to : "/";
  (await cookies()).set(DEMO_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return NextResponse.redirect(new URL(safe, request.url));
}
