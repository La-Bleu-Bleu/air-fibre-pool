import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { resetDemoStore } from "@/lib/demo-store";
import { DEMO_COOKIE, demoForced } from "@/lib/mode";

/** "Exit demo" from the MyDialog presenter panel: clear the demo household and go to sign-in. */
export async function POST(request: NextRequest) {
  await resetDemoStore();
  (await cookies()).delete(DEMO_COOKIE);
  return NextResponse.redirect(new URL(demoForced ? "/" : "/login", request.url), 303);
}
