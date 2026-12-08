type EmptyStateKind = "empty" | "loading" | "error";

interface StatePanelProps {
  kind?: EmptyStateKind;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}

const STYLES: Record<EmptyStateKind, { dot: string; border: string; label: string }> = {
  empty: { dot: "bg-slate-500", border: "border-white/10", label: "Empty" },
  loading: { dot: "bg-sky-400 animate-pulse", border: "border-sky-400/20", label: "Loading" },
  error: { dot: "bg-rose-400", border: "border-rose-400/30", label: "Error" },
};

export function StatePanel({
  kind = "empty",
  title,
  body,
  actionLabel,
  onAction,
}: StatePanelProps) {
  const style = STYLES[kind];
  return (
    <section
      className={`rounded-2xl border ${style.border} bg-white/[0.02] p-8 text-center sm:p-12`}
      aria-live="polite"
    >
      <div className="mb-4 flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">
        <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
        {style.label}
      </div>
      <h2 className="text-lg font-semibold text-slate-100">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-400">{body}</p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-6 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm font-medium text-emerald-200 transition hover:bg-emerald-400/20"
        >
          {actionLabel}
        </button>
      ) : null}
    </section>
  );
}
