import { useCallback, useEffect, useState } from 'react';
import { goBack, navigate } from '../../nav';
import { KEYS, useStore } from '../../storage';
import { useHashPath } from '../../useHashPath';
import { unlockAudio } from './audio';
import { Builder } from './Builder';
import { BY_ID, type Exercise } from './exercises';
import { MoveDetail, Moves } from './Moves';
import { PlanTab } from './PlanTab';
import {
  buildCustom,
  dayKey,
  DEFAULT_SCHEDULE,
  DEFAULT_SETTINGS,
  type CustomWorkout,
  type Level,
  type LogEntry,
  type Schedule,
  type Settings,
  type WeightEntry,
  type Workout,
} from './plan';
import { Player, type PlayResult } from './Player';
import { Progress } from './Progress';
import { Today } from './Today';
import './body-burn.css';

const BASE = '/app/body-burn';
type Tab = 'today' | 'plan' | 'moves' | 'progress';
const TABS: [Tab, string, string][] = [
  ['today', '🏠', 'Today'],
  ['plan', '📅', 'Plan'],
  ['moves', '🤸', 'Moves'],
  ['progress', '📈', 'Progress'],
];

export default function BodyBurn() {
  const [storedSettings, setSettings] = useStore<Settings>(KEYS.bbSettings, DEFAULT_SETTINGS);
  const settings = { ...DEFAULT_SETTINGS, ...storedSettings };
  const [schedule, setSchedule] = useStore<Schedule>(KEYS.bbSchedule, DEFAULT_SCHEDULE);
  const [customs, setCustoms] = useStore<CustomWorkout[]>(KEYS.bbCustom, []);
  const [log, setLog] = useStore<LogEntry[]>(KEYS.bbLog, []);
  const [weights, setWeights] = useStore<WeightEntry[]>(KEYS.bbWeights, []);
  const [shuffles, setShuffles] = useStore<Record<string, number>>(KEYS.bbShuffle, {});
  const [tab, setTab] = useState<Tab>('today');
  const [editing, setEditing] = useState<number | null>(null);
  const [active, setActive] = useState<Workout | null>(null);

  const path = useHashPath();
  const sub = path.startsWith(BASE) ? path.slice(BASE.length) : '';

  // The player needs an in-memory workout; after a reload, fall back to the home screen.
  useEffect(() => {
    if (sub === '/play' && !active) navigate(BASE);
  }, [sub, active]);

  const seedFor = useCallback((date: string) => `${date}#${shuffles[date] ?? 0}`, [shuffles]);

  const start = (w: Workout) => {
    unlockAudio();
    setActive(w);
    navigate(`${BASE}/play`);
  };
  const startCustom = (c: CustomWorkout) => start(buildCustom(c, settings, `${dayKey(new Date())}#${Date.now()}`));
  const saveCustom = (c: CustomWorkout) => setCustoms((list) => (list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [...list, c]));
  const tryMove = (e: Exercise) =>
    start({
      ...buildCustom({ id: `try-${e.id}`, name: e.name, exercises: [e.id], work: 30, rest: 15, rounds: 3 }, { ...settings, warmup: false, lowImpact: false }, 'try'),
      icon: e.icon,
    });

  const finish = (w: Workout, r: PlayResult) => {
    setLog((l) => [{ id: Date.now().toString(36), date: dayKey(new Date()), title: w.title, icon: w.icon, seconds: r.seconds, kcal: r.kcal, completed: r.completed, feel: r.feel }, ...l].slice(0, 1000));
    setActive(null);
    setTab(r.completed >= 0.5 ? 'today' : 'progress');
    goBack(BASE);
  };

  const customId = sub.startsWith('/custom/') ? decodeURIComponent(sub.slice('/custom/'.length)) : null;
  const moveId = sub.startsWith('/move/') ? decodeURIComponent(sub.slice('/move/'.length)) : null;
  const move = moveId ? BY_ID[moveId] : undefined;

  return (
    <div className="bb">
      <header className="bar">
        <button className="icon-btn" aria-label="Back to PocketDeck" onClick={() => navigate('/')}>
          ←
        </button>
        <h1>🔥 BodyBurn</h1>
        <span className="chip static small">{['', 'Beginner', 'Intermediate', 'Advanced'][settings.level]}</span>
      </header>

      <main className="bb-main">
        {tab === 'today' && (
          <Today
            settings={settings}
            schedule={schedule}
            customs={customs}
            log={log}
            seedFor={seedFor}
            onShuffle={(d) => setShuffles({ [d]: (shuffles[d] ?? 0) + 1 })}
            onStart={start}
            onEditDay={(d) => {
              setTab('plan');
              setEditing(d);
            }}
            onLevel={(dir) => setSettings({ ...settings, level: Math.min(3, Math.max(1, settings.level + dir)) as Level })}
            onAcceptSafety={() => setSettings({ ...settings, acceptedSafety: true })}
          />
        )}
        {tab === 'plan' && (
          <PlanTab
            settings={settings}
            setSettings={setSettings}
            schedule={schedule}
            setSchedule={setSchedule}
            customs={customs}
            editing={editing}
            setEditing={setEditing}
            onEditCustom={(id) => navigate(`${BASE}/custom/${encodeURIComponent(id)}`)}
            onStartCustom={startCustom}
          />
        )}
        {tab === 'moves' && <Moves onOpen={(id) => navigate(`${BASE}/move/${id}`)} />}
        {tab === 'progress' && <Progress log={log} setLog={setLog} weights={weights} setWeights={setWeights} schedule={schedule} />}
      </main>

      <nav className="bb-tabs" role="tablist">
        {TABS.map(([t, icon, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            <span aria-hidden>{icon}</span>
            {label}
          </button>
        ))}
      </nav>

      {move && <MoveDetail ex={move} onOpen={(id) => navigate(`${BASE}/move/${id}`)} onTry={tryMove} onClose={() => goBack(BASE)} />}

      {customId && (
        <Builder
          key={customId}
          initial={customs.find((c) => c.id === customId) ?? null}
          settings={settings}
          onSave={(c) => {
            saveCustom(c);
            goBack(BASE);
          }}
          onDelete={(id) => {
            setCustoms((list) => list.filter((x) => x.id !== id));
            setSchedule(schedule.map((d) => (d.kind === 'custom' && d.customId === id ? { kind: 'rest' } : d)));
            goBack(BASE);
          }}
          onSaveStart={(c) => {
            saveCustom(c);
            unlockAudio();
            setActive(buildCustom(c, settings, `${dayKey(new Date())}#${Date.now()}`));
            // Replace the builder in history so Back from the player returns to the app, not the builder.
            window.location.replace(`#${BASE}/play`);
          }}
          onClose={() => goBack(BASE)}
        />
      )}

      {sub === '/play' && active && (
        <Player
          workout={active}
          weightKg={settings.weightKg}
          sound={settings.sound}
          onDone={(r) => finish(active, r)}
          onExit={() => {
            setActive(null);
            goBack(BASE);
          }}
        />
      )}
    </div>
  );
}
