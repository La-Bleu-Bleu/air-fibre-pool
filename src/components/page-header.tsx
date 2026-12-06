/** Page intro in MyDialog's style (MyDialog's top bar already names the mini program and page). */
export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <header className="px-[18px] pt-4 pb-3">
      {eyebrow && <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-magenta-500">{eyebrow}</p>}
      <h1 className="mt-0.5 text-[22px] font-semibold leading-tight">{title}</h1>
      {children && <div className="mt-1.5 text-sm text-muted">{children}</div>}
    </header>
  );
}
