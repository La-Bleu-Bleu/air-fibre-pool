import { existsSync } from "node:fs";
import path from "node:path";
import { redirect } from "next/navigation";
import Link from "next/link";
import { MapPinned, PlayCircle, Wifi } from "lucide-react";
import { enterDemo } from "@/app/actions";
import { DemoResetButton } from "@/components/demo-reset-button";
import { demoForced } from "@/lib/mode";
import { safeNext } from "@/lib/safe-path";
import { LoginForm } from "./login-form";

/**
 * Dialog logo, if the official file has been added at public/brand/dialog-logo.svg (or .png).
 * Until then a neutral icon is shown. Use the brand team's asset; don't redraw the logo.
 */
const logoFile = ["dialog-logo.svg", "dialog-logo.png"].find((f) =>
  existsSync(path.join(process.cwd(), "public", "brand", f)),
);

function BrandMark() {
  if (logoFile)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- static brand asset, any format
      <img src={`/brand/${logoFile}`} alt="Dialog" className="h-14 w-auto" />
    );
  return (
    <span className="grid size-14 place-items-center rounded-2xl bg-white/20 backdrop-blur">
      <Wifi size={26} />
    </span>
  );
}

/** Signing in or choosing presentation mode lands on the MyDialog home (/), or on ?next= if given. */
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const next = safeNext((await searchParams).next) ?? undefined;
  if (demoForced) redirect(next ?? "/");

  return (
    <div className="flex min-h-dvh flex-col">
      <section className="bg-brand-gradient relative overflow-hidden rounded-b-[2rem] px-6 pt-[max(env(safe-area-inset-top),48px)] pb-12 text-white">
        <div className="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full bg-white/10 blur-2xl" />
        <BrandMark />
        <h1 className="mt-6 text-[32px] font-bold leading-tight tracking-tight">
          MyDialog
          <br />
          prototype
        </h1>
        <p className="mt-3 max-w-[30ch] text-white/85">
          5G Boosters, Daily Puzzles and Air Fibre for your whole home, in one app.
        </p>
      </section>

      <div className="flex-1 px-6 pt-8 pb-10">
        <LoginForm next={next} />

        <div className="my-8 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-muted">
          <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
        </div>

        <form action={enterDemo}>
          {next && <input type="hidden" name="next" value={next} />}
          <DemoResetButton className="btn-ghost h-12 w-full">
            <PlayCircle size={18} className="text-brand-ink" />
            Presentation mode
          </DemoResetButton>
        </form>
        <p className="mt-2 text-center text-xs text-muted">Sample data and a presenter panel. No sign-in needed.</p>

        <Link href="/check" className="mt-6 flex items-center justify-center gap-1.5 text-sm font-semibold text-brand-ink">
          <MapPinned size={16} /> Will Air Fibre work at my address?
        </Link>
      </div>
    </div>
  );
}
