import { useState } from "react";

const SPEEDS = [1, 2, 5, 20] as const;

export function ReplayBar() {
  const [paused, setPaused] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);

  return (
    <div className="border-b border-white/10 bg-[#0b101a]/90 px-4 py-2 backdrop-blur sm:px-6">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <span className="inline-flex items-center gap-2 rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-1 font-semibold uppercase tracking-[0.16em] text-amber-300">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />
          Replay mode
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            className="rounded-md border border-white/10 bg-white/5 px-3 py-1.5 font-medium text-slate-200 transition hover:bg-white/10"
          >
            {paused ? "Play" : "Pause"}
          </button>
          <button
            type="button"
            className="rounded-md border border-white/10 bg-white/5 px-3 py-1.5 font-medium text-slate-200 transition hover:bg-white/10"
          >
            Jump to spike
          </button>
        </div>
        <label className="flex items-center gap-2 text-slate-400">
          Speed
          <select
            value={speed}
            onChange={(event) => setSpeed(Number(event.target.value) as (typeof SPEEDS)[number])}
            className="rounded-md border border-white/10 bg-[#0b101a] px-2 py-1.5 text-slate-200 outline-none focus:border-emerald-400/50"
          >
            {SPEEDS.map((value) => (
              <option key={value} value={value}>
                {value}x
              </option>
            ))}
          </select>
        </label>
        <span className="text-slate-500">
          Replay engine connects in Phase 2; controls are hosted here from the first screen.
        </span>
      </div>
    </div>
  );
}
