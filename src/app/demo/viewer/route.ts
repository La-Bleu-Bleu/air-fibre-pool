import { getRepo, isDemo } from "@/lib/data";
import { writeViewerId } from "@/lib/demo-store";

/**
 * "View as" from the MyDialog side panel: which household member the demo is seen as.
 * Body: { memberId }. Demo mode only. (The in-app switch is the switchViewer server action.)
 */
export async function POST(request: Request) {
  if (!(await isDemo())) return new Response(null, { status: 403 });
  const body = (await request.json().catch(() => null)) as { memberId?: unknown } | null;
  const memberId = body?.memberId;
  if (typeof memberId !== "string") return Response.json({ error: "memberId is required." }, { status: 400 });

  const household = await (await getRepo()).getHousehold();
  if (!household?.members.some((m) => m.id === memberId && m.kind === "line"))
    return Response.json({ error: "Unknown person." }, { status: 400 });
  await writeViewerId(memberId);
  return new Response(null, { status: 204 });
}
