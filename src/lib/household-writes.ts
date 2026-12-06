import "server-only";
import { getRepo } from "@/lib/data";
import { normaliseMsisdn, PHONE_EXAMPLE } from "@/lib/pricing";
import { UserError, type PlanLine } from "@/lib/repo/types";

/*
 * Household changes with their checks, shared by the server actions (screens) and /api/dia/apply (Dia's
 * confirm cards in MyDialog). They throw UserError with a message for the person; the caller refreshes.
 */

/** The caller's household, or a UserError. Permission checks here give friendly messages; storage enforces them too. */
export async function household() {
  const h = await (await getRepo()).getHousehold();
  if (!h) throw new UserError("You're not in a household yet.");
  return h;
}

export async function asOwner() {
  const h = await household();
  if (!h.viewer.isOwner) throw new UserError("Only the household owner can do that.");
  return h;
}

export const allocatedTotal = (h: Awaited<ReturnType<typeof household>>) => h.members.reduce((s, m) => s + m.allocatedGb, 0);

export interface PlanLineInput {
  id?: string;
  label: string;
  msisdn: string;
}

/** Pool size and lines. */
export async function writePlan(poolGb: number, lines: PlanLineInput[]) {
  const h = await asOwner();
  const catalogue = await (await getRepo()).getCatalogue();

  if (!catalogue.tiers.some((t) => t.poolGb === poolGb)) throw new UserError("Pick one of the pool sizes.");
  if (lines.length < 1 || lines.length > catalogue.maxLines)
    throw new UserError(`A household can have 1 to ${catalogue.maxLines} mobile lines.`);

  const owner = h.members.find((m) => m.role === "owner")!;
  if (!lines.some((l) => l.id === owner.id)) throw new UserError("The owner's line can't be removed.");

  const existing = new Map(h.members.map((m) => [m.id, m]));
  const seen = new Set<string>();
  const clean: PlanLine[] = [];
  for (const line of lines) {
    const label = line.label.trim();
    if (!label || label.length > 20) throw new UserError("Each line needs a name of up to 20 characters.");
    const prev = line.id ? existing.get(line.id) : undefined;
    if (line.id && (!prev || prev.kind !== "line")) throw new UserError("That line no longer exists. Reload and try again.");

    const msisdn = prev?.msisdn ?? normaliseMsisdn(line.msisdn);
    if (!msisdn) throw new UserError(`${label}: enter a mobile number like ${PHONE_EXAMPLE}.`);
    if (seen.has(msisdn)) throw new UserError(`${label}: that number is already in the household.`);
    seen.add(msisdn);
    clean.push({ id: line.id, label, msisdn });
  }

  await (await getRepo()).savePlan(poolGb, clean);
}

/** GB per member. The total may not exceed the pool. */
export async function writeAllocations(allocations: Record<string, number>) {
  const h = await asOwner();
  if (Object.keys(allocations).some((id) => !h.members.some((m) => m.id === id)))
    throw new UserError("Someone was removed from the household. Reload and try again.");
  if (Object.values(allocations).some((gb) => !Number.isFinite(gb) || gb < 0))
    throw new UserError("Allocations must be zero or more.");
  const total = h.members.reduce((s, m) => s + (allocations[m.id] ?? m.allocatedGb), 0);
  if (total > h.pool.sizeGb) throw new UserError(`That's ${total} GB, but the pool is ${h.pool.sizeGb} GB.`);
  await (await getRepo()).saveAllocations(allocations);
}

/** Approve (adds GB from the unallocated pool) or decline a member's request. */
export async function writeRequestDecision(requestId: string, approve: boolean) {
  const h = await asOwner();
  const request = h.requests.find((r) => r.id === requestId);
  if (!request || request.status !== "pending") throw new UserError("That request has already been handled.");
  if (approve) {
    const unallocated = h.pool.sizeGb - allocatedTotal(h);
    if (unallocated < request.gb)
      throw new UserError(`Only ${unallocated} GB is unallocated. Free up ${request.gb - unallocated} GB in Allocate, or grow the pool.`);
  }
  await (await getRepo()).respondToRequest(requestId, approve);
}

/** A member asks the owner for more data. One pending request at a time. */
export async function writeDataRequest(gb: number, note: string) {
  const h = await household();
  const me = h.members.find((m) => m.id === h.viewer.memberId)!;
  if (h.viewer.isOwner) throw new UserError("As the owner, you can allocate data yourself.");
  if (me.status !== "active") throw new UserError("Accept your invite first.");
  if (!Number.isInteger(gb) || gb < 1 || gb > h.pool.sizeGb) throw new UserError("Pick how much data you need.");
  if (h.requests.some((r) => r.memberId === me.id && r.status === "pending"))
    throw new UserError("You already have a request waiting for the owner.");
  await (await getRepo()).requestData(gb, note.trim().slice(0, 120));
}
