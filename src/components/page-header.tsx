/**
 * Page intro in MyDialog's style. MyDialog's top bar already names the page, so, as in 5G Boosters, the
 * title isn't repeated on screen (it stays for screen readers). Steps of a flow (with an eyebrow, e.g.
 * "Get started · 1 of 2") and pages opened on their own (privacy) show it.
 */
export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  if (!eyebrow)
    return (
      <header className={children ? "px-[18px] pt-4 pb-3" : "pt-2"}>
        <h1 className="sr-only">{title}</h1>
        {children && <div className="text-sm text-muted">{children}</div>}
      </header>
    );
  return (
    <header className="px-[18px] pt-4 pb-3">
      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-magenta-500">{eyebrow}</p>
      <h1 className="mt-0.5 text-[22px] font-semibold leading-tight">{title}</h1>
      {children && <div className="mt-1.5 text-sm text-muted">{children}</div>}
    </header>
  );
}
