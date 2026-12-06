/**
 * A path on this site to go to after sign-in or entering the demo (e.g. "/mydialog"), or null.
 * Only same-site paths, so a link can't send people to another site.
 */
export function safeNext(next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
