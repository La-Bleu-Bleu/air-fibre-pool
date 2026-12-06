import { isDemo } from "@/lib/data";
import { resetDemoStore } from "@/lib/demo-store";

/** Reset demo from the MyDialog side panel: puts the demo household back to the deck's example. */
export async function POST() {
  if (!(await isDemo())) return new Response(null, { status: 403 });
  await resetDemoStore();
  return new Response(null, { status: 204 });
}
