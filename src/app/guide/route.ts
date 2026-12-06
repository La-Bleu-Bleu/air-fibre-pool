import type { NextRequest } from "next/server";
import { openView } from "@/lib/views";

/** Guided flow: a fresh household and the step-by-step walkthrough. Shareable (and QR-able): see lib/views.ts. */
export async function GET(request: NextRequest) {
  return openView(request, "guide");
}
