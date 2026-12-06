"use client";

import { useState, useTransition } from "react";
import { Loader2, Router } from "lucide-react";
import { createHousehold } from "@/app/actions";

export function CreateHouseholdForm() {
  const [displayName, setDisplayName] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await createHousehold(name, displayName);
      if (result?.error) setError(result.error);
    });
  }

  const field =
    "h-12 w-full rounded-[14px] bg-surface px-4 text-[15px] shadow-[var(--card-shadow)] outline-none transition placeholder:text-muted/70 focus:shadow-[0_0_0_2px_var(--magenta-500)]";

  return (
    <form onSubmit={submit} className="mx-4 space-y-5 card p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-ink">
          <Router size={20} />
        </span>
        <p className="text-sm text-muted">
          You&apos;ll be the owner: you pay for one shared pool and decide how much your home and each family member gets.
        </p>
      </div>

      <label className="block space-y-1.5">
        <span className="text-sm font-semibold">Your name</span>
        <input
          autoFocus
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={40}
          autoComplete="given-name"
          placeholder="e.g. Nadeesha"
          className={field}
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-semibold">Household name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder="e.g. Perera home"
          className={field}
        />
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="btn-primary h-12 w-full gap-2"
      >
        {pending && <Loader2 size={18} className="animate-spin" />}
        Continue to build your pool
      </button>
    </form>
  );
}
