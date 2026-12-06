import type { NextRequest } from "next/server";
import { openView } from "@/lib/views";

/** Presentation view: the phone beside the presenter's notes. Shareable (and QR-able): see lib/views.ts. */
export async function GET(request: NextRequest) {
  return openView(request, "present");
}
