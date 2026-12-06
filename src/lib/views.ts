import "server-only";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { resetDemoStore } from "./demo-store";
import { DEMO_COOKIE } from "./mode";

/**
 * The three ways into MyDialog, each a link you can share or print as a QR code. All of them switch on
 * demo mode (sample data in this browser, no sign-in), so they work on any phone:
 * - /explore: just the app, full screen, to look around freely
 * - /present: the phone beside the presenter's notes, for a pitch on a laptop
 * - /guide:   a fresh household and the step-by-step guided flow
 * The static page picks the layout from ?view= (or ?guide=), and each view links to the other two.
 */
export type View = "explore" | "present" | "guide";

export async function openView(request: NextRequest, view: View) {
  if (view === "guide") await resetDemoStore();
  await setDemoCookie();
  const to = view === "guide" ? "/?guide=1" : `/?view=${view}`;
  return NextResponse.redirect(new URL(to, request.url));
}

export async function setDemoCookie() {
  (await cookies()).set(DEMO_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
}
