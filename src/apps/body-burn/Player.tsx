import { useEffect, useRef, useState } from 'react';
import { beep, vibrate } from './audio';
import { Demo } from './Demo';
import { BY_ID } from './exercises';
import { clock, estimateKcal, formatDuration, type Feel, type Step, type Workout } from './plan';

const READY_SECONDS = 10;

const PHASE: Record<Step['kind'] | 'ready', { label: string; cls: string }> = {
  ready: { label: 'Get ready', cls: 'ph-ready' },
  warmup: { label: 'Warm-up', cls: 'ph-warm' },
  work: { label: 'Work', cls: 'ph-work' },
  rest: { label: 'Rest', cls: 'ph-rest' },
  roundRest: { label: 'Round break', cls: 'ph-rest' },
  cooldown: { label: 'Cool-down', cls: 'ph-cool' },
};

export interface PlayResult {
  seconds: number;
  kcal: number;
  completed: number;
  feel?: Feel;
}

interface Props {
  workout: Workout;
  weightKg: number | null;
  sound: boolean;
  onDone: (r: PlayResult) => void;
  onExit: () => void;
}

const isActive = (s: Step) => s.kind !== 'rest' && s.kind !== 'roundRest';

export function Player({ workout, weightKg, sound, onDone, onExit }: Props) {
  const steps = workout.steps;
  // -1 is the "get ready" countdown before the first step.
  const [idx, setIdx] = useState(-1);
  const [remaining, setRemaining] = useState(READY_SECONDS);
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState(false);
  const endAt = useRef(Date.now() + READY_SECONDS * 1000);
  const doneSec = useRef<number[]>(steps.map(() => 0));
  const lastWhole = useRef(READY_SECONDS);
  const halfCued = useRef(false);

  const cur = idx >= 0 ? steps[idx] : undefined;
  const len = cur ? cur.seconds : READY_SECONDS;

  const goTo = (i: number) => {
    if (i >= steps.length) {
      setFinished(true);
      if (sound) [0, 180, 360].forEach((d, k) => setTimeout(() => beep(660 + k * 220, 180), d));
      vibrate([200, 100, 200]);
      return;
    }
    const st = steps[Math.max(0, i)];
    const sec = i < 0 ? READY_SECONDS : st.seconds;
    setIdx(i);
    setRemaining(sec);
    endAt.current = Date.now() + sec * 1000;
    lastWhole.current = sec;
    halfCued.current = false;
    if (i >= 0) {
      if (sound) beep(isActive(st) ? 990 : 520, isActive(st) ? 350 : 250);
      vibrate(isActive(st) ? 300 : 120);
    }
  };

  useEffect(() => {
    if (paused || finished) return;
    endAt.current = Date.now() + remaining * 1000;
    const t = setInterval(() => {
      const rem = (endAt.current - Date.now()) / 1000;
      if (idx >= 0) doneSec.current[idx] = Math.min(steps[idx].seconds, steps[idx].seconds - Math.max(0, rem));
      const whole = Math.ceil(rem);
      if (whole !== lastWhole.current) {
        lastWhole.current = whole;
        if (whole <= 3 && whole >= 1 && sound) beep(660, 90, 0.18);
      }
      const st = idx >= 0 ? steps[idx] : undefined;
      if (st && isActive(st) && BY_ID[st.exerciseId]?.perSide && !halfCued.current && rem <= st.seconds / 2) {
        halfCued.current = true;
        if (sound) beep(780, 200);
        vibrate(150);
      }
      if (rem <= 0) goTo(idx + 1);
      else setRemaining(rem);
    }, 200);
    return () => clearInterval(t);
    // remaining is only read when (re)starting the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, paused, finished]);

  // Keep the screen on while training.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const req = () => {
      if (document.visibilityState === 'visible' && !finished) navigator.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
    };
    req();
    document.addEventListener('visibilitychange', req);
    return () => {
      document.removeEventListener('visibilitychange', req);
      void lock?.release().catch(() => {});
    };
  }, [finished]);

  const activeTotal = steps.reduce((a, s) => a + (isActive(s) ? s.seconds : 0), 0);
  const activeDone = steps.reduce((a, s, i) => a + (isActive(s) ? doneSec.current[i] : 0), 0);
  const elapsed = doneSec.current.reduce((a, b) => a + b, 0);
  const completed = Math.min(1, activeDone / Math.max(1, activeTotal));
  const left = steps.slice(Math.max(0, idx)).reduce((a, s) => a + s.seconds, 0) - (idx >= 0 ? steps[idx].seconds - remaining : -remaining);
  const kcalSoFar = () => estimateKcal(steps.map((s, i) => ({ ...s, seconds: doneSec.current[i] })), weightKg);

  const exit = () => {
    if (elapsed < 60) return onExit();
    const pct = Math.round(completed * 100);
    if (confirm(`Stop here? You've done ${pct}% (${formatDuration(elapsed)}).\n\nOK saves it to your progress, Cancel keeps training.`)) {
      onDone({ seconds: Math.round(elapsed), kcal: kcalSoFar(), completed });
    }
  };

  if (finished) {
    const kcal = kcalSoFar();
    return (
      <div className="overlay bb-player" role="dialog" aria-label="Workout complete">
        <div className="bb-finish">
          <div className="bb-finish-icon" aria-hidden>
            🎉
          </div>
          <h1>Workout complete!</h1>
          <p className="muted">{workout.title}</p>
          <div className="bb-stats">
            <div>
              <b>{formatDuration(elapsed)}</b>
              <span>time</span>
            </div>
            <div>
              <b>≈{kcal}</b>
              <span>kcal</span>
            </div>
            <div>
              <b>{workout.exercises.length}</b>
              <span>exercises</span>
            </div>
          </div>
          <h2>How did it feel?</h2>
          <div className="bb-feel">
            {(
              [
                ['easy', '😌', 'Too easy'],
                ['ok', '💪', 'Just right'],
                ['hard', '🥵', 'Too hard'],
              ] as [Feel, string, string][]
            ).map(([f, icon, label]) => (
              <button key={f} className="btn" onClick={() => onDone({ seconds: Math.round(elapsed), kcal, completed, feel: f })}>
                <span aria-hidden>{icon}</span> {label}
              </button>
            ))}
          </div>
          <button className="btn link" onClick={() => onDone({ seconds: Math.round(elapsed), kcal, completed })}>
            Skip
          </button>
        </div>
      </div>
    );
  }

  const phase = PHASE[cur ? cur.kind : 'ready'];
  const showId = cur ? cur.exerciseId : steps[0].exerciseId;
  const ex = BY_ID[showId];
  const resting = !cur || !isActive(cur);
  const next = cur && isActive(cur) ? steps.slice(idx + 1).find(isActive) : undefined;
  const R = 92;
  const C = 2 * Math.PI * R;
  const frac = Math.max(0, Math.min(1, remaining / len));
  const switchSides = cur && isActive(cur) && ex?.perSide && remaining <= cur.seconds / 2;
  const easier = ex?.easier ? BY_ID[ex.easier] : undefined;

  return (
    <div className={`overlay bb-player ${phase.cls}`} role="dialog" aria-label={`${workout.title} in progress`}>
      <header className="bar">
        <button className="icon-btn" aria-label="Stop workout" onClick={exit}>
          ✕
        </button>
        <h1 className="ellipsis">
          {workout.icon} {workout.title}
        </h1>
        <span className="muted small">{clock(left)} left</span>
      </header>
      <div className="bb-progress" aria-hidden>
        <span style={{ width: `${(1 - left / Math.max(1, workout.seconds + READY_SECONDS)) * 100}%` }} />
      </div>

      <main className="bb-stage">
        <div className="bb-phase">
          {phase.label}
          {cur?.round && cur.rounds && cur.rounds > 1 && ` · Round ${cur.round}/${cur.rounds}`}
        </div>
        <div className="bb-ring" role="timer" aria-live="off" aria-label={`${Math.ceil(remaining)} seconds`}>
          <svg viewBox="0 0 200 200" aria-hidden>
            <circle cx="100" cy="100" r={R} className="ring-bg" />
            <circle cx="100" cy="100" r={R} className="ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} transform="rotate(-90 100 100)" />
          </svg>
          <div className="bb-ring-text">
            <div className="bb-ring-demo">
              <Demo id={showId} play={!paused} label={false} />
            </div>
            <span className="bb-time">{Math.ceil(remaining)}</span>
          </div>
        </div>

        <h2 className="bb-name">
          {resting && <span className="muted small">Next up · </span>}
          {ex?.name}
        </h2>
        {switchSides && <div className="bb-switch">🔁 Switch sides</div>}
        {ex && (
          <ul className="bb-cues">
            {ex.cues.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
        {cur?.kind === 'work' && easier && <p className="small muted">Too hard? Do {easier.name.toLowerCase()} instead.</p>}
        {next && (
          <p className="small muted bb-next">
            Then: {BY_ID[next.exerciseId]?.icon} {BY_ID[next.exerciseId]?.name}
          </p>
        )}
      </main>

      <footer className="bb-controls">
        <button className="icon-btn big" aria-label="Previous" disabled={idx <= 0} onClick={() => goTo(idx - 1)}>
          ⏮
        </button>
        <button className="bb-play" aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused(!paused)}>
          {paused ? '▶' : '⏸'}
        </button>
        <button className="icon-btn big" aria-label="Skip" onClick={() => goTo(idx + 1)}>
          ⏭
        </button>
      </footer>
    </div>
  );
}
