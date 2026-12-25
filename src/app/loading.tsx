export default function GlobalLoading() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-app)] text-[var(--text-primary)] px-4">
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <div className="w-14 h-14 rounded-2xl overflow-hidden border border-[var(--border)] shadow-sm animate-pulse">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="MEMORA"
              className="w-full h-full object-cover"
            />
          </div>
          <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75" />
            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[var(--accent)]" />
          </span>
        </div>
        <div className="text-center space-y-1">
          <p className="text-xs font-semibold tracking-widest uppercase">
            MEMORA
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Opening your archive...
          </p>
        </div>
      </div>
    </div>
  );
}
