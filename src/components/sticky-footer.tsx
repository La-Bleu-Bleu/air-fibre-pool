/** Action bar pinned to the bottom of the screen. Pages using it should add bottom padding (pb-56). */
export function StickyFooter({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-[max(env(safe-area-inset-bottom),12px)] z-10 mx-auto w-full max-w-[440px] px-4">
      <div className="card p-4 shadow-xl shadow-brand-900/10 backdrop-blur-xl">
        {children}
      </div>
    </div>
  );
}
