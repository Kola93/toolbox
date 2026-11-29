import { useState } from 'react';
import {
  estimateKcal,
  FOCUS,
  LEVELS,
  MINUTE_OPTIONS,
  planLabel,
  PRESETS,
  workoutFor,
  type CustomWorkout,
  type DayPlan,
  type Focus,
  type Level,
  type Schedule,
  type Settings,
} from './plan';

const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const FOCUS_ORDER: Focus[] = ['hiit', 'full', 'lower', 'upper', 'core', 'cardio', 'mobility'];

interface Props {
  settings: Settings;
  setSettings: (s: Settings) => void;
  schedule: Schedule;
  setSchedule: (s: Schedule) => void;
  customs: CustomWorkout[];
  editing: number | null;
  setEditing: (d: number | null) => void;
  onEditCustom: (id: string) => void;
  onStartCustom: (c: CustomWorkout) => void;
}

function DayEditor({ day, plan, customs, onChange, onClose, onNewCustom }: { day: number; plan: DayPlan; customs: CustomWorkout[]; onChange: (p: DayPlan) => void; onClose: () => void; onNewCustom: () => void }) {
  const minutes = plan.kind === 'focus' ? plan.minutes : 20;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet" role="dialog" aria-label={`Edit ${DAY_LONG[day]}`} onClick={(e) => e.stopPropagation()}>
        <header className="row spread sheet-head">
          <h2>{DAY_LONG[day]}</h2>
          <button className="icon-btn small" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </header>
        <div className="sheet-body">
          <h3>Workout</h3>
          <div className="bb-focus-grid" role="radiogroup" aria-label="Workout type">
            <button role="radio" aria-checked={plan.kind === 'rest'} className={`bb-focus${plan.kind === 'rest' ? ' on' : ''}`} onClick={() => onChange({ kind: 'rest' })}>
              <span className="fi" aria-hidden>
                😴
              </span>
              <b>Rest</b>
              <span className="small muted">Recover</span>
            </button>
            {FOCUS_ORDER.map((f) => {
              const on = plan.kind === 'focus' && plan.focus === f;
              return (
                <button key={f} role="radio" aria-checked={on} className={`bb-focus${on ? ' on' : ''}`} onClick={() => onChange({ kind: 'focus', focus: f, minutes })}>
                  <span className="fi" aria-hidden>
                    {FOCUS[f].icon}
                  </span>
                  <b>{FOCUS[f].name}</b>
                  <span className="small muted">{FOCUS[f].desc}</span>
                </button>
              );
            })}
          </div>

          {plan.kind === 'focus' && (
            <>
              <h3>Duration</h3>
              <div className="seg" role="radiogroup" aria-label="Minutes">
                {MINUTE_OPTIONS.map((m) => (
                  <button key={m} role="radio" aria-checked={minutes === m} className={minutes === m ? 'on' : ''} onClick={() => onChange({ ...plan, minutes: m })}>
                    {m} min
                  </button>
                ))}
              </div>
            </>
          )}

          <h3>Your custom workouts</h3>
          {customs.length === 0 && <p className="small muted">None yet.</p>}
          <div className="bb-chips">
            {customs.map((c) => {
              const on = plan.kind === 'custom' && plan.customId === c.id;
              return (
                <button key={c.id} className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChange({ kind: 'custom', customId: c.id })}>
                  ⭐ {c.name}
                </button>
              );
            })}
            <button className="chip ghost" onClick={onNewCustom}>
              + New custom workout
            </button>
          </div>
        </div>
        <footer className="sheet-foot">
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        </footer>
      </section>
    </div>
  );
}

export function PlanTab(p: Props) {
  const s = p.settings;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => p.setSettings({ ...s, [k]: v });
  const [weightText, setWeightText] = useState(s.weightKg ? String(s.weightKg) : '');

  const workouts = p.schedule.map((d, i) => workoutFor(d, p.customs, s, `week-${i}`));
  const weekMin = Math.round(workouts.reduce((a, w) => a + (w?.seconds ?? 0), 0) / 60);
  const weekKcal = workouts.reduce((a, w) => a + (w ? estimateKcal(w.steps, s.weightKg) : 0), 0);
  const sessions = workouts.filter(Boolean).length;
  const activePreset = PRESETS.find((x) => JSON.stringify(x.schedule) === JSON.stringify(p.schedule))?.id;

  return (
    <div className="bb-pane">
      <section className="bb-card">
        <h2>📅 Weekly schedule</h2>
        <p className="small muted">
          {sessions} workouts · {weekMin} min · ≈{weekKcal.toLocaleString()} kcal per week. Health guidelines suggest at least 150 min of moderate or 75 min of vigorous activity a
          week, and walking counts too.
        </p>
        <ul className="bb-days">
          {p.schedule.map((d, i) => {
            const l = planLabel(d, p.customs);
            const w = workouts[i];
            return (
              <li key={i}>
                <button className={`bb-dayrow${d.kind === 'rest' ? ' rest' : ''}`} onClick={() => p.setEditing(i)} aria-label={`${DAY_LONG[i]}: ${l.name}. Tap to change`}>
                  <span className="dn">{DAY_LONG[i].slice(0, 3)}</span>
                  <span className="di" aria-hidden>
                    {l.icon}
                  </span>
                  <span className="dl">
                    <b>{l.name}</b>
                    {w && <span className="small muted">{Math.round(w.seconds / 60)} min · ≈{estimateKcal(w.steps, s.weightKg)} kcal</span>}
                  </span>
                  <span className="muted" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <h3>Start from a template</h3>
        <div className="bb-presets">
          {PRESETS.map((x) => (
            <button
              key={x.id}
              className={`bb-preset${activePreset === x.id ? ' on' : ''}`}
              aria-pressed={activePreset === x.id}
              onClick={() => activePreset !== x.id && confirm(`Replace your week with “${x.name}”?`) && p.setSchedule(x.schedule)}
            >
              <b>{x.name}</b>
              <span className="small muted">{x.desc}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="bb-card">
        <h2>⚙️ Training settings</h2>
        <h3>Level</h3>
        <div className="seg" role="radiogroup" aria-label="Level">
          {([1, 2, 3] as Level[]).map((l) => (
            <button key={l} role="radio" aria-checked={s.level === l} className={s.level === l ? 'on' : ''} onClick={() => set('level', l)}>
              {LEVELS[l].name}
            </button>
          ))}
        </div>
        <p className="small muted">
          {LEVELS[s.level].work}s work / {LEVELS[s.level].rest}s rest, {LEVELS[s.level].count} moves per round.
        </p>
        <label className="switch">
          <input type="checkbox" checked={s.lowImpact} onChange={(e) => set('lowImpact', e.target.checked)} />
          <span>
            🤫 Low impact: no jumping
            <span className="small muted bb-block">Kinder to knees and neighbours downstairs.</span>
          </span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={s.warmup} onChange={(e) => set('warmup', e.target.checked)} />
          <span>🌅 Warm-up & cool-down stretches</span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={s.sound} onChange={(e) => set('sound', e.target.checked)} />
          <span>🔔 Beeps for countdown and next exercise</span>
        </label>
        <label className="field-inline">
          <span>⚖️ Your weight (kg), for calorie estimates</span>
          <input
            className="input"
            inputMode="decimal"
            placeholder="70"
            value={weightText}
            onChange={(e) => setWeightText(e.target.value)}
            onBlur={() => {
              const v = Number(weightText.replace(',', '.'));
              set('weightKg', v >= 30 && v <= 300 ? Math.round(v * 10) / 10 : null);
            }}
          />
        </label>
      </section>

      <section className="bb-card">
        <div className="row spread">
          <h2>⭐ Custom workouts</h2>
          <button className="btn small" onClick={() => p.onEditCustom('new')}>
            + New
          </button>
        </div>
        {p.customs.length === 0 && <p className="small muted">Pick your own exercises, timing and rounds, then put them in your schedule.</p>}
        {p.customs.map((c) => (
          <div key={c.id} className="bb-custom">
            <button className="bb-custom-main" onClick={() => p.onEditCustom(c.id)}>
              <b>{c.name}</b>
              <span className="small muted">
                {c.exercises.length} moves · {c.work}s/{c.rest}s · {c.rounds} round{c.rounds === 1 ? '' : 's'}
              </span>
            </button>
            <button className="btn small" onClick={() => p.onStartCustom(c)} aria-label={`Start ${c.name}`}>
              ▶
            </button>
          </div>
        ))}
      </section>

      {p.editing != null && (
        <DayEditor
          day={p.editing}
          plan={p.schedule[p.editing]}
          customs={p.customs}
          onChange={(d) => p.setSchedule(p.schedule.map((x, i) => (i === p.editing ? d : x)))}
          onClose={() => p.setEditing(null)}
          onNewCustom={() => {
            p.setEditing(null);
            p.onEditCustom('new');
          }}
        />
      )}
    </div>
  );
}
