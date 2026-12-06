"use client";

import { useActionState } from "react";
import type { AdminResult } from "./actions";

/** A form for one admin action, with its result shown underneath. */
export function ActionForm({
  action,
  submit,
  danger,
  children,
}: {
  action: (state: AdminResult, form: FormData) => Promise<AdminResult>;
  submit: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      {children}
      <button
        disabled={pending}
        className={`h-9 rounded-lg px-3 text-sm font-semibold text-white disabled:opacity-50 ${danger ? "bg-danger" : "bg-brand-600"}`}
      >
        {pending ? "…" : submit}
      </button>
      {state?.ok && <p className="w-full text-sm text-success">{state.ok}</p>}
      {state?.error && <p className="w-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}
