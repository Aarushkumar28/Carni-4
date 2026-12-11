import { type FormEvent, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  marketplace,
  MARKET_UI,
  fetchBacktestResult,
  type Result,
  type Backtest,
  type BacktestConfig,
  type BacktestInput,
  type MarketData,
  type Metrics,
} from "../api/marketplace";
import { paperApi, PAPER_QUERY } from "../api/paper";
import { ActionError, Failure, Loading } from "../components/DeskUI";
import { EquityCurve } from "../components/EquityCurve";
import { ONE, PERCENT, TIME_UNITS, ZERO } from "../constants";
import { number, utc } from "../format";

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const rate = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: MARKET_UI.percentDigits,
});
const fields: { name: keyof BacktestConfig; label: string; step?: number }[] = [
  { name: "fast", label: "Fast EMA periods" },
  { name: "slow", label: "Slow EMA periods" },
  { name: "lookback", label: "Lookback periods" },
  {
    name: "entry_threshold",
    label: "Entry threshold (%)",
    step: MARKET_UI.hundredth,
  },
  {
    name: "exit_threshold",
    label: "Exit threshold (%)",
    step: MARKET_UI.hundredth,
  },
  {
    name: "deviations",
    label: "Band standard deviations",
    step: MARKET_UI.hundredth,
  },
  {
    name: "initial_capital",
    label: "Initial capital (USD)",
    step: MARKET_UI.hundredth,
  },
  {
    name: "allocation",
    label: "Target allocation (%)",
    step: MARKET_UI.hundredth,
  },
  { name: "fee_bps", label: "Fee (bps per fill)", step: MARKET_UI.hundredth },
  {
    name: "slippage_bps",
    label: "Slippage (bps per fill)",
    step: MARKET_UI.hundredth,
  },
];

function iso(ts: number): string {
  return new Date(ts * TIME_UNITS.millisecondsPerSecond).toISOString();
}

function timestamp(ts: number): string {
  return utc(iso(ts));
}

function percentageField(name: string) {
  return name === "allocation" || name.endsWith("_threshold");
}

function readConfig(form: FormData) {
  const config: Record<string, number> = {};
  for (const { name } of fields) {
    if (form.has(name)) {
      const value = Number(form.get(name));
      config[name] = percentageField(name) ? value / PERCENT : value;
    }
  }
  if (config.fast >= config.slow)
    throw new Error("Fast EMA must be shorter than slow EMA.");
  return config as BacktestConfig;
}

function formInput(form: FormData, datasetId: string): BacktestInput {
  const epoch = (key: string) =>
    Date.parse(`${form.get(key)}Z`) / TIME_UNITS.millisecondsPerSecond;
  const config = readConfig(form);
  const start = epoch("start"),
    end = epoch("end");
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end)
    throw new Error("Choose a UTC start before the end.");
  return { dataset_id: datasetId, start, end, config };
}

function metricRows(m: Metrics) {
  const pct = (value: number | null) =>
    value === null ? "Unavailable" : rate.format(value);
  return [
    ["Initial equity", currency.format(m.initial_equity)],
    ["Ending equity", currency.format(m.ending_equity)],
    ["Net P&L", currency.format(m.net_pnl)],
    ["Total return", pct(m.total_return)],
    ["Maximum drawdown", pct(m.max_drawdown)],
    ["Completed trades", number(m.completed_trades)],
    ["Win rate", pct(m.win_rate)],
    ["Transaction costs", currency.format(m.transaction_costs)],
    ["Fees", currency.format(m.fees)],
    ["Slippage and tick rounding", currency.format(m.slippage_cost)],
    ["Realized P&L before fees", currency.format(m.realized_pnl)],
    ["Unrealized P&L", currency.format(m.unrealized_pnl)],
    [
      "Time in market",
      `${number(m.exposure_seconds / MARKET_UI.hourSeconds)} h · ${pct(m.exposure_fraction)}`,
    ],
    ["Return observations", number(m.return_observations)],
    ["Annualized volatility", pct(m.annualized_volatility)],
    ["Sharpe ratio", m.sharpe === null ? "Unavailable" : number(m.sharpe)],
  ];
}

export function BacktestResults({ result }: { result: Result }) {
  const { run, points, trades, fills, stride } = result;
  return (
    <div className="market-results">
      <section className="panel" aria-labelledby="equity-heading">
        <h3 id="equity-heading">Simulated equity</h3>
        <p className="muted">
          {timestamp(run.start)} to {timestamp(run.end)} ·{" "}
          {run.return_frequency} returns
        </p>
        <EquityCurve points={points} />
        {stride > ONE && (
          <p className="muted">
            Chart shows every {stride}th reading and the final value. Metrics
            use the full series.
          </p>
        )}
        <details>
          <summary>Backtest run ID</summary>
          <pre>{run.run_id}</pre>
        </details>
      </section>
      <section className="panel">
        <h3>Performance</h3>
        <dl className="market-metrics">
          {metricRows(run.metrics).map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="muted">
          Funding is excluded. Annualized measures use continuous crypto trading
          and a zero risk-free rate for Sharpe.
        </p>
      </section>
      <section className="panel">
        <h3>Trade history</h3>
        {trades.length === ZERO ? (
          <p>No completed trades in this period.</p>
        ) : (
          <div className="market-table">
            <table>
              <thead>
                <tr>
                  <th>Entry UTC</th>
                  <th>Exit UTC</th>
                  <th>Contracts</th>
                  <th>Entry price</th>
                  <th>Exit price</th>
                  <th>Net P&L</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((t) => (
                  <tr key={t.entry_ts}>
                    <td>{timestamp(t.entry_ts)}</td>
                    <td>{timestamp(t.exit_ts)}</td>
                    <td>{number(t.contracts)}</td>
                    <td>{currency.format(t.entry_price)}</td>
                    <td>{currency.format(t.exit_price)}</td>
                    <td>{currency.format(t.net_pnl)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {fills.length > ZERO && (
          <details>
            <summary>Simulated fills</summary>
            <div className="market-table">
              <table>
                <thead>
                  <tr>
                    <th>Time UTC</th>
                    <th>Side</th>
                    <th>Contracts</th>
                    <th>Fill price</th>
                    <th>Fee</th>
                  </tr>
                </thead>
                <tbody>
                  {fills.map((f) => (
                    <tr key={f.order_id}>
                      <td>{timestamp(f.ts)}</td>
                      <td>{f.side}</td>
                      <td>{number(f.contracts)}</td>
                      <td>{currency.format(f.price)}</td>
                      <td>{currency.format(f.fee)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </section>
    </div>
  );
}

function ConfigFields({
  defaults,
  subscription = false,
}: {
  defaults: BacktestConfig;
  subscription?: boolean;
}) {
  return fields
    .filter(
      ({ name }) =>
        name in defaults && (!subscription || name !== "initial_capital"),
    )
    .map(({ name, label, step }) => (
      <label key={name}>
        {label}
        <input
          name={name}
          type="number"
          min={
            name === "fast" || name === "slow" || name === "lookback"
              ? ONE
              : undefined
          }
          step={step ?? ONE}
          defaultValue={
            percentageField(name) ? defaults[name] * PERCENT : defaults[name]
          }
          required
        />
      </label>
    ));
}

function SubscriptionForm({
  id,
  defaults,
}: {
  id: string;
  defaults: BacktestConfig;
}) {
  const queries = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [validation, setValidation] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    setValidation("");
    setConfirmation("");
    setPending(true);
    try {
      let config: BacktestConfig;
      try {
        config = readConfig(form);
      } catch (err) {
        setValidation(
          err instanceof Error ? err.message : "Check strategy parameters.",
        );
        return;
      }
      const created = await paperApi.subscribe({
        strategy_id: id,
        allocated_capital: Number(form.get("capital")),
        config,
        request_id: requestId,
      });
      setRequestId(crypto.randomUUID());
      setConfirmation(
        `${currency.format(created.allocated_capital)} allocated. Open My Strategies to start.`,
      );
      await Promise.all([
        queries.invalidateQueries({ queryKey: PAPER_QUERY }),
        queries.invalidateQueries({ queryKey: ["marketplace"] }),
      ]);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="panel">
      <h3>Subscribe with paper capital</h3>
      <form onSubmit={(event) => void subscribe(event)}>
        <fieldset disabled={pending} className="market-fieldset">
          <legend>Strategy instance</legend>
          <div className="form-grid">
            <label>
              Paper capital (USD)
              <input
                name="capital"
                type="number"
                min={ONE}
                step={MARKET_UI.hundredth}
                defaultValue={defaults.initial_capital}
                required
              />
            </label>
            <ConfigFields defaults={defaults} subscription />
          </div>
          <p className="muted">
            The strategy uses the current paper session when you start it in My
            Strategies.
          </p>
          <button type="submit">Subscribe</button>
        </fieldset>
      </form>
      {validation && <p role="alert">{validation}</p>}
      {error != null && <ActionError error={error} />}
      {confirmation && <p role="status">{confirmation}</p>}
    </section>
  );
}

function BacktestForm({
  dataset,
  strategyId,
  instrument,
  previousRun,
  onCompare,
  defaults,
}: {
  dataset: MarketData;
  strategyId: string;
  instrument: string;
  previousRun?: string;
  onCompare?: (id: string) => void;
  defaults: BacktestConfig;
}) {
  const queries = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [inputError, setInputError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);

  async function loadRun(run: Backtest) {
    setResult(await fetchBacktestResult(run));
  }

  async function inspect(id: string) {
    setPending(true);
    setError(null);
    try {
      await loadRun(await marketplace.summary(id));
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInputError("");
    setResult(null);
    let input;
    try {
      input = formInput(new FormData(event.currentTarget), dataset.id);
    } catch (err) {
      setInputError(
        err instanceof Error ? err.message : "Check the backtest inputs.",
      );
      return;
    }
    setPending(true);
    try {
      await loadRun(await marketplace.run(strategyId, input));
      await queries.invalidateQueries({ queryKey: ["marketplace"] });
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const start = iso(dataset.request.start).slice(ZERO, MARKET_UI.isoMinuteEnd);
  const end = iso(dataset.finalized_end).slice(ZERO, MARKET_UI.isoMinuteEnd);
  const incomplete =
    dataset.missing.length > ZERO ||
    dataset.validation_failures > ZERO ||
    dataset.expected === ZERO;
  return (
    <>
      <section className="panel">
        <p>{dataset.exchange} · observed historical traded candles</p>
        <p className="muted">
          {number(dataset.observations)} of {number(dataset.expected)} finalized
          candles · retrieved {utc(dataset.retrieved_at)}
        </p>
        <p className="muted">
          {number(dataset.contract.multiplier)} {instrument.replace(/USD$/, "")}{" "}
          per contract · {number(dataset.contract.lot)} contract lot ·{" "}
          {currency.format(dataset.contract.tick)} price tick ·{" "}
          {dataset.contract.settlement} settlement
        </p>
        <details>
          <summary>Dataset identity</summary>
          <pre>{dataset.id}</pre>
        </details>
        {incomplete && (
          <p role="status">
            This dataset has missing or invalid candles. Ingest a complete
            interval to run a backtest.
          </p>
        )}
        <form onSubmit={(event) => void submit(event)}>
          <fieldset
            disabled={pending || incomplete}
            className="market-fieldset"
          >
            <legend>Backtest parameters</legend>
            <div className="form-grid">
              <label>
                Start (UTC)
                <input
                  name="start"
                  type="datetime-local"
                  min={start}
                  max={end}
                  defaultValue={start}
                  required
                />
              </label>
              <label>
                End, exclusive (UTC)
                <input
                  name="end"
                  type="datetime-local"
                  min={start}
                  max={end}
                  defaultValue={end}
                  required
                />
              </label>
              <ConfigFields defaults={defaults} />
            </div>
            <p className="muted">
              Simulated fills use the next candle open with slippage and price
              tick rounding. Fees apply per fill. Positions open at the end are
              marked to the last close. Funding is excluded.
            </p>
            <button type="submit">
              {pending ? "Running backtest…" : "Run backtest"}
            </button>
          </fieldset>
        </form>
        {previousRun && (
          <button
            type="button"
            disabled={pending}
            onClick={() => void inspect(previousRun)}
          >
            Inspect latest backtest
          </button>
        )}
        {inputError && (
          <p role="alert" className="negative">
            {inputError}
          </p>
        )}
        {error != null && <ActionError error={error} />}
      </section>
      {onCompare && (result?.run.run_id || previousRun) && (
        <button
          type="button"
          onClick={() => onCompare(result?.run.run_id ?? previousRun ?? "")}
        >
          Compare in Guardian
        </button>
      )}
      {result && <BacktestResults result={result} />}
    </>
  );
}

function StrategyDetail({
  id,
  onCompare,
}: {
  id: string;
  onCompare?: (id: string) => void;
}) {
  const [selected, setSelected] = useState("");
  const detail = useQuery({
    queryKey: ["marketplace", id],
    queryFn: ({ signal }) => marketplace.detail(id, signal),
  });
  if (detail.isPending) return <Loading />;
  if (detail.error)
    return <Failure error={detail.error} retry={() => void detail.refetch()} />;
  const { strategy, defaults, datasets, backtest } = detail.data;
  const [first] = datasets;
  const dataset = datasets.find((item) => item.id === selected) ?? first;
  return (
    <>
      <section className="panel">
        <p className="eyebrow">Fictional marketplace strategy</p>
        <h3>{strategy.name}</h3>
        <p className="muted">
          {strategy.category} · {strategy.instrument} perpetual ·{" "}
          {strategy.resolution} candles · version {strategy.strategy_version}
        </p>
        <p>
          {strategy.indicator} {strategy.entry} {strategy.exit}
        </p>
        <p className="muted">{strategy.sizing}</p>
        {dataset ? (
          <label className="dataset-select">
            Historical dataset
            <select
              value={dataset.id}
              onChange={(event) => setSelected(event.target.value)}
            >
              {datasets.map((item) => (
                <option key={item.id} value={item.id}>
                  {timestamp(item.request.start)} to{" "}
                  {timestamp(item.finalized_end)} · {item.exchange}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p role="status">
            No historical {strategy.instrument} dataset is available. Ingest
            finalized candles to run this strategy.
          </p>
        )}
      </section>
      {dataset && (
        <BacktestForm
          key={dataset.id}
          dataset={dataset}
          strategyId={id}
          instrument={strategy.instrument}
          previousRun={backtest?.run_id}
          onCompare={onCompare}
          defaults={defaults}
        />
      )}
      <SubscriptionForm id={id} defaults={defaults} />
    </>
  );
}

export function Marketplace({
  onCompare,
}: {
  onCompare?: (id: string) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const catalog = useQuery({
    queryKey: ["marketplace"],
    queryFn: ({ signal }) => marketplace.catalogue(signal),
  });
  if (selected)
    return (
      <>
        <button type="button" onClick={() => setSelected(null)}>
          Back to marketplace
        </button>
        <StrategyDetail key={selected} id={selected} onCompare={onCompare} />
      </>
    );
  if (catalog.isPending) return <Loading />;
  if (catalog.error)
    return (
      <Failure error={catalog.error} retry={() => void catalog.refetch()} />
    );
  return (
    <section className="panel market-table">
      <p>Fictional demonstration algorithms · Historical Backtest</p>
      {catalog.data.items.length === ZERO ? (
        <p role="status">No marketplace strategies available.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Algorithm</th>
              <th>Category</th>
              <th>Market</th>
              <th>Interval</th>
              <th>Return</th>
              <th>Max drawdown</th>
              <th>Backtest period (UTC)</th>
              <th>Subscription</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {catalog.data.items.map((item) => (
              <tr key={item.strategy_id}>
                <th scope="row">{item.name}</th>
                <td>{item.category}</td>
                <td>{item.instrument}</td>
                <td>{item.resolution}</td>
                <td>
                  {item.backtest
                    ? rate.format(item.backtest.total_return)
                    : "Not backtested"}
                </td>
                <td>
                  {item.backtest
                    ? rate.format(item.backtest.max_drawdown)
                    : "—"}
                </td>
                <td>
                  {item.backtest
                    ? `${iso(item.backtest.start).split("T").shift()} – ${iso(item.backtest.end).split("T").shift()}`
                    : "—"}
                </td>
                <td>{item.subscribed ? "Subscribed" : "Available"}</td>
                <td>
                  <button
                    type="button"
                    aria-label={`View strategy ${item.name}`}
                    onClick={() => setSelected(item.strategy_id)}
                  >
                    View strategy
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
