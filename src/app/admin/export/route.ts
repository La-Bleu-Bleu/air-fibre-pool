import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** CSV downloads for the trial runner: /admin/export?what=testers|feedback|events|results (admins only). */
export async function GET(request: NextRequest) {
  const what = request.nextUrl.searchParams.get("what") ?? "";
  const supabase = await createClient();

  let rows: Record<string, unknown>[];
  if (what === "testers" || what === "feedback") {
    const { data, error } = await supabase.rpc("admin_overview");
    if (error) return new Response(error.message, { status: 403 });
    rows = (data as Record<string, Record<string, unknown>[]>)[what];
  } else if (what === "events" || what === "results") {
    const { data, error } = await supabase.rpc("admin_export", { p_what: what });
    if (error) return new Response(error.message, { status: 403 });
    rows = data as Record<string, unknown>[];
  } else return new Response("Unknown export", { status: 404 });

  const day = new Date().toISOString().slice(0, 10);
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mydialog-${what}-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

function toCsv(rows: Record<string, unknown>[]) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: unknown) => {
    const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    // quote everything; neutralise spreadsheet formulas in free text
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  return "﻿" + [cols.map(cell).join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
}
