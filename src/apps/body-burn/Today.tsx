import { useMemo, useState } from 'react';
import { BY_ID } from './exercises';
import {
  addDays,
  dayKey,
  estimateKcal,
  generate,
  LEVELS,
  levelHint,
  planLabel,
  streak,
  weekdayIndex,
  weekStart,
  workoutFor,
  type CustomWorkout,
  type LogEntry,
  type Schedule,
  type Settings,
  type Workout,
} from './plan';

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Written for this app; general, conservative guidance.
const TIPS = [
  'Weight loss mostly comes from eating a little less than you burn. Training helps you keep muscle and makes the deficit easier.',
  'Protein at every meal keeps you full and helps your muscles recover.',
  'Walking adds up: everyday steps often burn more than the workout itself.',
  'Aim for 7–9 hours of sleep. Poor sleep makes hunger and cravings worse.',
  'Consistency beats intensity. Three short workouts every week beat one hard one a month.',
  'Drink water before meals and during training.',
  'Scale weight goes up and down daily. Look at the trend over weeks, not single days.',
  'Sore? A stretch day or an easy walk helps more than doing nothing.',
];

interface Props {
  settings: Settings;
  schedule: Schedule;
  customs: CustomWorkout[];
  log: LogEntry[];
  seedFor: (date: string) => string;
  onShuffle: (date: string) => void;
  onStart: (w: Workout) => void;
  onEditDay: (weekday: number) => void;
  onLevel: (dir: 1 | -1) => void;
  onAcceptSafety: () => void;
}

export function Today(p: Props) {
  const today = new Date();
  const start = weekStart(today);
  const [selected, setSelected] = useState(weekdayIndex(today));
  const [showList, setShowList] = useState(false);
  const date = addDays(start, selected);
  const key = dayKey(date);
  const plan = p.schedule[selected];
  const workout = useMemo(() => workoutFor(plan, p.customs, p.settings, p.seedFor(key)), [plan, p.customs, p.settings, p.seedFor, key]);
  const kcal = workout ? estimateKcal(workout.steps, p.settings.weightKg) : 0;

  const doneDays = new Set(p.log.filter((l) => l.completed >= 0.5).map((l) => l.date));
  const weekKeys = DAY_SHORT.map((_, i) => dayKey(addDays(start, i)));
  const weekLog = p.log.filter((l) => weekKeys.includes(l.date));
  const planned = p.schedule.filter((d) => d.kind !== 'rest').length;
  const doneCount = weekKeys.filter((k) => doneDays.has(k)).length;
  const minutes = Math.round(weekLog.reduce((a, l) => a + l.seconds, 0) / 60);
  const weekKcal = weekLog.reduce((a, l) => a + l.kcal, 0);
  const st = streak(p.log, p.schedule, today);
  const hint = levelHint(p.log, p.settings.level);
  const tip = TIPS[Math.floor(today.getTime() / 86400000) % TIPS.length];
  const isToday = selected === weekdayIndex(today);
  const doneSelected = doneDays.has(key);

  return (
    <div className="bb-pane">
      {!p.settings.acceptedSafety && (
        <section className="bb-card bb-safety">
          <h2>👋 Before you start</h2>
          <p className="small">
            Check with a doctor first if you have a heart condition, high blood pressure, joint problems, are pregnant, or haven't exercised in a long time. Stop if you feel
            pain, dizziness or chest tightness.
          </p>
          <p className="small muted">Tip: turn on low-impact mode in Plan to replace jumping with quieter, knee-friendly moves.</p>
          <button className="btn primary" onClick={p.onAcceptSafety}>
            Got it
          </button>
        </section>
      )}

      <div className="bb-week" role="tablist" aria-label="This week">
        {DAY_SHORT.map((d, i) => {
          const k = weekKeys[i];
          const lbl = planLabel(p.schedule[i], p.customs);
          const isT = i === weekdayIndex(today);
          return (
            <button
              key={d}
              role="tab"
              aria-selected={selected === i}
              aria-label={`${d}: ${lbl.name}${doneDays.has(k) ? ', done' : ''}`}
              className={`bb-day${selected === i ? ' sel' : ''}${isT ? ' today' : ''}${doneDays.has(k) ? ' done' : ''}`}
              onClick={() => {
                setSelected(i);
                setShowList(false);
              }}
            >
              <span className="d">{d}</span>
              <span className="n">{addDays(start, i).getDate()}</span>
              <span className="i" aria-hidden>
                {doneDays.has(k) ? '✅' : lbl.icon}
              </span>
            </button>
          );
        })}
      </div>

      {hint && (
        <section className="bb-card bb-hint">
          {hint === 'up' ? (
            <>
              <span>😌 Your last workouts felt easy. Ready for {LEVELS[(p.settings.level + 1) as 1 | 2 | 3].name}?</span>
              <button className="btn small" onClick={() => p.onLevel(1)}>
                Level up
              </button>
            </>
          ) : (
            <>
              <span>🥵 Recent workouts felt too hard. Try {LEVELS[(p.settings.level - 1) as 1 | 2 | 3].name} for a while?</span>
              <button className="btn small" onClick={() => p.onLevel(-1)}>
                Make it easier
              </button>
            </>
          )}
        </section>
      )}

      <section className="bb-card bb-workout">
        <div className="muted small">
          {isToday ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}
          {doneSelected && ' · ✅ done'}
        </div>
        {workout ? (
          <>
            <h2 className="bb-wtitle">
              <span aria-hidden>{workout.icon}</span> {workout.title}
            </h2>
            <div className="bb-meta">
              <span>⏱ {Math.round(workout.seconds / 60)} min</span>
              <span>🔁 {workout.rounds} round{workout.rounds === 1 ? '' : 's'}</span>
              <span>🏃 {workout.exercises.length} moves</span>
              <span title="Estimate">🔥 ≈{kcal} kcal</span>
            </div>
            <div className="bb-meta small muted">
              <span>
                {workout.focus === 'mobility' ? 'Gentle' : LEVELS[p.settings.level].name} · {workout.work}s on / {workout.rest}s off
              </span>
              {p.settings.lowImpact && <span>🤫 Low impact</span>}
              {p.settings.warmup && workout.focus !== 'mobility' && <span>Warm-up & cool-down included</span>}
            </div>
            <div className="bb-chips" aria-label="Exercises">
              {workout.exercises.map((id) => (
                <span key={id} className="chip static small">
                  {BY_ID[id]?.icon} {BY_ID[id]?.name}
                </span>
              ))}
            </div>
            <button className="btn link small" onClick={() => setShowList(!showList)} aria-expanded={showList}>
              {showList ? 'Hide' : 'Show'} full timeline
            </button>
            {showList && (
              <ol className="bb-timeline">
                {workout.steps.map((s, i) => (
                  <li key={i} className={`tl-${s.kind}`}>
                    <span>
                      {s.kind === 'rest' || s.kind === 'roundRest' ? (s.kind === 'roundRest' ? '⏸ Round break' : '⏸ Rest') : `${BY_ID[s.exerciseId]?.icon} ${BY_ID[s.exerciseId]?.name}`}
                      {s.kind === 'warmup' && <span className="muted"> · warm-up</span>}
                      {s.kind === 'cooldown' && <span className="muted"> · stretch</span>}
                    </span>
                    <span className="muted">{s.seconds}s</span>
                  </li>
                ))}
              </ol>
            )}
            <div className="bb-actions">
              <button className="btn primary bb-start" onClick={() => p.onStart(workout)}>
                ▶ {doneSelected ? 'Do it again' : 'Start workout'}
              </button>
              <button className="btn" onClick={() => p.onShuffle(key)} aria-label="Shuffle exercises" disabled={plan.kind === 'custom'}>
                🔀
              </button>
              <button className="btn" onClick={() => p.onEditDay(selected)} aria-label={`Edit ${DAY_SHORT[selected]} in schedule`}>
                ✏️
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="bb-wtitle">😴 Rest day</h2>
            <p className="small muted">Muscles get stronger while you recover. A walk or some gentle stretching still helps.</p>
            <div className="bb-actions">
              <button className="btn" onClick={() => p.onStart(generate('mobility', 10, p.settings, p.seedFor(key)))}>
                🧘 10-min stretch
              </button>
              <button className="btn" onClick={() => p.onStart(generate('cardio', 15, { ...p.settings, lowImpact: true }, p.seedFor(key)))}>
                ❤️ 15-min easy cardio
              </button>
              <button className="btn" onClick={() => p.onEditDay(selected)} aria-label={`Edit ${DAY_SHORT[selected]} in schedule`}>
                ✏️
              </button>
            </div>
          </>
        )}
      </section>

      <section className="bb-stats" aria-label="This week">
        <div>
          <b>
            {doneCount}/{planned}
          </b>
          <span>workouts</span>
        </div>
        <div>
          <b>{minutes}</b>
          <span>minutes</span>
        </div>
        <div>
          <b>≈{weekKcal}</b>
          <span>kcal</span>
        </div>
        <div>
          <b>🔥 {st}</b>
          <span>day streak</span>
        </div>
      </section>

      <section className="bb-card bb-tip">
        <b>💡 Tip</b>
        <p className="small">{tip}</p>
      </section>
      {p.settings.weightKg == null && <p className="small muted center">Calories use 70 kg until you add your weight in Plan → Settings.</p>}
    </div>
  );
}
