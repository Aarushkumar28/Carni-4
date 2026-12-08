import { useState } from "react";

import { Footer } from "./components/Footer";
import { ReplayBar } from "./components/ReplayBar";
import { SimulatedBadge } from "./components/SimulatedBadge";
import { StatePanel } from "./components/StatePanel";
import { findScreen, SCREENS, type ScreenId } from "./screens";

function NavItem({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`shrink-0 rounded-lg px-3 py-2 text-left text-sm font-medium transition lg:w-full ${
        active
          ? "bg-emerald-400/10 text-emerald-200 ring-1 ring-inset ring-emerald-400/30"
          : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
      }`}
    >
      {label}
    </button>
  );
}

function KillSwitchPreview() {
  return (
    <section className="mb-4 rounded-2xl border border-rose-500/25 bg-rose-500/[0.04] p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-rose-200">Account kill switch</h2>
          <p className="mt-1 text-xs text-slate-400">
            The control is rendered here so the shell is complete. It is disabled until
            interventions and the gate are wired in Phase 5.
          </p>
        </div>
        <button
          type="button"
          disabled
          className="cursor-not-allowed rounded-lg border border-rose-500/40 bg-rose-600/20 px-5 py-3 text-sm font-bold uppercase tracking-[0.16em] text-rose-200 opacity-70"
        >
          Kill switch
        </button>
      </div>
    </section>
  );
}

export default function App() {
  const [screenId, setScreenId] = useState<ScreenId>("overview");
  const screen = findScreen(screenId);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-white/10 bg-[#080b12]/80 px-4 py-4 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-400/30 bg-emerald-400/10 text-lg font-black text-emerald-300"
              aria-hidden="true"
            >
              G
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-wide text-slate-100">Guardian</h1>
              <p className="text-[11px] uppercase tracking-[0.22em] text-slate-500">
                Portfolio risk desk
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-300">
              Replay
            </span>
            <SimulatedBadge />
          </div>
        </div>
      </header>

      <ReplayBar />

      <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col lg:flex-row">
        <nav
          aria-label="Primary"
          className="border-b border-white/10 px-2 py-2 lg:w-56 lg:shrink-0 lg:border-r lg:border-b-0 lg:px-3 lg:py-6"
        >
          <div className="flex gap-1 overflow-x-auto lg:flex-col">
            {SCREENS.map((item) => (
              <NavItem
                key={item.id}
                active={item.id === screenId}
                label={item.label}
                onClick={() => setScreenId(item.id)}
              />
            ))}
          </div>
        </nav>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-400/80">
                {screen.label}
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-50">
                {screen.title}
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-400">
                {screen.description}
              </p>
            </div>
            <SimulatedBadge compact />
          </div>

          {screen.id === "settings" ? <KillSwitchPreview /> : null}

          <StatePanel title={screen.emptyTitle} body={screen.emptyBody} />
        </main>
      </div>

      <Footer />
    </div>
  );
}
