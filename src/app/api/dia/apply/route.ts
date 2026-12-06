import { z } from "zod";
import { writeAllocations, writeDataRequest, writePlan, writeRequestDecision } from "@/lib/household-writes";
import { UserError } from "@/lib/repo/types";

/*
 * Dia's confirm cards in MyDialog (public/mydialog/index.html): the person tapped Confirm on a change
 * Dia prepared (see lib/dia/tools.ts). The same checks as the Air Fibre screens run here, so a card can't
 * do anything the screens couldn't.
 */

const Proposal = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("allocations"), allocations: z.record(z.string(), z.number()) }),
  z.object({
    kind: z.literal("plan"),
    poolGb: z.number(),
    planLines: z.array(z.object({ id: z.string().optional(), label: z.string(), msisdn: z.string() })).max(20),
  }),
  z.object({ kind: z.literal("request_decision"), requestId: z.string(), approve: z.boolean() }),
  z.object({ kind: z.literal("data_request"), gb: z.number(), note: z.string().max(200) }),
]);

export async function POST(request: Request) {
  const parsed = Proposal.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request." }, { status: 400 });
  const p = parsed.data;
  try {
    if (p.kind === "allocations") await writeAllocations(p.allocations);
    else if (p.kind === "plan") await writePlan(p.poolGb, p.planLines);
    else if (p.kind === "request_decision") await writeRequestDecision(p.requestId, p.approve);
    else await writeDataRequest(p.gb, p.note);
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 422 });
    throw e;
  }
  return Response.json({ ok: true });
}
