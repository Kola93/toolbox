import { useState } from 'react';
import { addDays, dayKey, formatDuration, fromKey, streak, weekStart, type LogEntry, type Schedule, type WeightEntry } from './plan';

interface Props {
  log: LogEntry[];
  setLog: (fn: (l: LogEntry[]) => LogEntry[]) => void;
  weights: WeightEntry[];
  setWeights: (fn: (w: WeightEntry[]) => WeightEntry[]) => void;
  schedule: Schedule;
}

const FEEL_ICON = { easy: '😌', ok: '💪', hard: '🥵' } as const;

function WeekChart({ log }: { log: LogEntry[] }) {
  const start = weekStart(new Date());
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const s = addDays(start, -7 * (7 - i));
    const keys = new Set(Array.from({ length: 7 }, (_, d) => dayKey(addDays(s, d))));
    const entries = log.filter((l) => keys.has(l.date));
    return { label: s.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), min: Math.round(entries.reduce((a, l) => a + l.seconds, 0) / 60), n: entries.length };
  });
  const max = Math.max(30, ...weeks.map((w) => w.min));
  const W = 320;
  const H = 140;
  const bw = W / weeks.length;
  return (
    <figure className="bb-chart">
      <svg viewBox={`0 0 ${W} ${H + 34}`} role="img" aria-label="Training minutes per week for the last 8 weeks">
        {weeks.map((w, i) => {
          const h = (w.min / max) * H;
          return (
            <g key={i}>
              <rect x={i * bw + 6} y={H - h + 14} width={bw - 12} height={Math.max(h, 1)} rx={4} className={i === weeks.length - 1 ? 'bar-now' : 'bar'} />
              <text x={i * bw + bw / 2} y={H - h + 10} textAnchor="middle" className="bar-val">
                {w.min || ''}
              </text>
              <text x={i * bw + bw / 2} y={H + 30} textAnchor="middle" className="bar-lbl">
                {w.label}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="small muted">Minutes per week (week starting). This week is highlighted.</figcaption>
    </figure>
  );
}

function WeightChart({ weights }: { weights: WeightEntry[] }) {
  const pts = [...weights].sort((a, b) => a.date.localeCompare(b.date)).slice(-60);
  if (pts.length < 2) return <p className="small muted">Add at least two weigh-ins to see your trend.</p>;
  const t = pts.map((p) => fromKey(p.date).getTime());
  const kgs = pts.map((p) => p.kg);
  const lo = Math.floor(Math.min(...kgs) - 1);
  const hi = Math.ceil(Math.max(...kgs) + 1);
  const W = 320;
  const H = 140;
  const x = (v: number) => 30 + ((v - t[0]) / Math.max(1, t[t.length - 1] - t[0])) * (W - 40);
  const y = (kg: number) => 10 + ((hi - kg) / (hi - lo)) * H;
  // 7-point moving average smooths out daily water-weight swings.
  const avg = kgs.map((_, i) => {
    const win = kgs.slice(Math.max(0, i - 6), i + 1);
    return win.reduce((a, b) => a + b, 0) / win.length;
  });
  const line = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(t[i]).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <figure className="bb-chart">
      <svg viewBox={`0 0 ${W} ${H + 30}`} role="img" aria-label={`Weight from ${kgs[0]} kg to ${kgs[kgs.length - 1]} kg`}>
        {[hi, (hi + lo) / 2, lo].map((v) => (
          <g key={v}>
            <line x1={30} x2={W - 10} y1={y(v)} y2={y(v)} className="grid" />
            <text x={26} y={y(v) + 4} textAnchor="end" className="bar-lbl">
              {v.toFixed(0)}
            </text>
          </g>
        ))}
        <path d={line(kgs)} className="w-raw" />
        <path d={line(avg)} className="w-avg" />
        {pts.map((p, i) => (
          <circle key={p.date} cx={x(t[i])} cy={y(kgs[i])} r={2.5} className="w-dot" />
        ))}
        <text x={30} y={H + 26} className="bar-lbl">
          {fromKey(pts[0].date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
        </text>
        <text x={W - 10} y={H + 26} textAnchor="end" className="bar-lbl">
          {fromKey(pts[pts.length - 1].date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
        </text>
      </svg>
      <figcaption className="small muted">Dots are weigh-ins; the thick line is the 7-entry average.</figcaption>
    </figure>
  );
}

export function Progress({ log, setLog, weights, setWeights, schedule }: Props) {
  const [kg, setKg] = useState('');
  const totalMin = Math.round(log.reduce((a, l) => a + l.seconds, 0) / 60);
  const totalKcal = log.reduce((a, l) => a + l.kcal, 0);
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const change = first && last && sorted.length > 1 ? last.kg - first.kg : null;

  const addWeight = () => {
    const v = Number(kg.replace(',', '.'));
    if (!(v >= 30 && v <= 300)) return;
    const date = dayKey(new Date());
    setWeights((w) => [...w.filter((x) => x.date !== date), { date, kg: Math.round(v * 10) / 10 }]);
    setKg('');
  };

  return (
    <div className="bb-pane">
      <section className="bb-stats">
        <div>
          <b>{log.length}</b>
          <span>workouts</span>
        </div>
        <div>
          <b>{totalMin}</b>
          <span>minutes</span>
        </div>
        <div>
          <b>≈{totalKcal.toLocaleString()}</b>
          <span>kcal</span>
        </div>
        <div>
          <b>🔥 {streak(log, schedule, new Date())}</b>
          <span>day streak</span>
        </div>
      </section>

      <section className="bb-card">
        <h2>📊 Activity</h2>
        <WeekChart log={log} />
      </section>

      <section className="bb-card">
        <h2>⚖️ Weight</h2>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            addWeight();
          }}
        >
          <input className="input" inputMode="decimal" placeholder="Today's weight (kg)" aria-label="Today's weight in kg" value={kg} onChange={(e) => setKg(e.target.value)} />
          <button className="btn primary" type="submit">
            Save
          </button>
        </form>
        {last && (
          <p className="small">
            Latest <b>{last.kg} kg</b>
            {change != null && (
              <>
                {' '}
                · {change <= 0 ? '▼' : '▲'} {Math.abs(change).toFixed(1)} kg since {fromKey(first.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
              </>
            )}
          </p>
        )}
        <WeightChart weights={weights} />
        <p className="small muted">Weigh yourself at the same time of day, e.g. in the morning before breakfast. A healthy pace is about 0.5–1 kg per week.</p>
        {sorted.length > 0 && (
          <details>
            <summary className="small">All weigh-ins ({sorted.length})</summary>
            <ul className="bb-history">
              {[...sorted].reverse().map((w) => (
                <li key={w.date}>
                  <span>{fromKey(w.date).toLocaleDateString()}</span>
                  <b>{w.kg} kg</b>
                  <button className="icon-btn small" aria-label={`Delete weigh-in ${w.date}`} onClick={() => setWeights((ws) => ws.filter((x) => x.date !== w.date))}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="bb-card">
        <h2>🕘 History</h2>
        {log.length === 0 && <p className="small muted">Finish a workout and it shows up here.</p>}
        <ul className="bb-history">
          {log.slice(0, 50).map((l) => (
            <li key={l.id}>
              <span className="grow">
                <b>
                  {l.icon} {l.title}
                </b>
                <span className="small muted bb-block">
                  {fromKey(l.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {formatDuration(l.seconds)} · ≈{l.kcal} kcal
                  {l.completed < 0.99 && ` · ${Math.round(l.completed * 100)}% done`}
                </span>
              </span>
              {l.feel && <span title={l.feel}>{FEEL_ICON[l.feel]}</span>}
              <button className="icon-btn small" aria-label={`Delete ${l.title} on ${l.date}`} onClick={() => confirm('Delete this workout from history?') && setLog((x) => x.filter((y) => y.id !== l.id))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
        <p className="small muted">Everything is stored only on this device.</p>
      </section>
    </div>
  );
}
