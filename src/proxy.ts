import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE, demoForced } from "@/lib/mode";
import { safeNext } from "@/lib/safe-path";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

/**
 * Keeps the Supabase session fresh on every page request, and sends signed-out
 * people to /login (and signed-in people away from it). Does nothing in demo mode.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (demoForced || request.cookies.get(DEMO_COOKIE)?.value === "1") return response;

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Refreshes the token if expired. Do not put code between createServerClient and this call.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const onLogin = path === "/login";
  // SpotFinder and the pre-sale check work before sign-in (e.g. from the QR code on the box)
  // /demo is how the MyDialog host opens this app inside it, already in demo mode.
  // /api/mydialog answers signed-out callers itself (the MyDialog page then sends them to sign in).
  // /privacy is linked from the MyDialog Menu; anyone can open it.
  const isPublic =
    path.startsWith("/spot") ||
    path.startsWith("/check") ||
    path.startsWith("/demo") ||
    path.startsWith("/api/mydialog") ||
    path === "/privacy";

  if (!signedIn && !onLogin && !isPublic) return redirectKeepingCookies(request, response, "/login");
  if (signedIn && onLogin)
    return redirectKeepingCookies(request, response, safeNext(request.nextUrl.searchParams.get("next")) ?? "/");
  return response;
}

/** Redirect while carrying over any refreshed auth cookies, so the session isn't lost. */
function redirectKeepingCookies(request: NextRequest, from: NextResponse, path: string) {
  const to = NextResponse.redirect(new URL(path, request.url));
  from.cookies.getAll().forEach((c) => to.cookies.set(c));
  return to;
}

export const config = {
  matcher: [
    // mydialog/: the static MyDialog files (the home itself is served at /, which this proxy does cover)
    "/((?!_next/static|_next/image|favicon.ico|mydialog/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
