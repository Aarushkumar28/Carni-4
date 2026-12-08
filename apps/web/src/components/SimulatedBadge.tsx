interface SimulatedBadgeProps {
  compact?: boolean;
}

export function SimulatedBadge({ compact = false }: SimulatedBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 font-semibold uppercase tracking-[0.18em] text-amber-300 ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-[11px]"
      }`}
      title="All Guardian data is simulated. No real-money orders are placed."
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" aria-hidden="true" />
      Simulated
    </span>
  );
}
