import type { NextRequest } from "next/server";
import { openView } from "@/lib/views";

/** Free exploration: the app on its own, full screen. Shareable (and QR-able): see lib/views.ts. */
export async function GET(request: NextRequest) {
  return openView(request, "explore");
}
