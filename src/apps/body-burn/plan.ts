import { BY_ID, EXERCISES, type Category, type Exercise } from './exercises';

export type Level = 1 | 2 | 3;
export type Focus = 'hiit' | 'full' | 'lower' | 'upper' | 'core' | 'cardio' | 'mobility';

export interface FocusInfo {
  name: string;
  icon: string;
  desc: string;
  slots: Category[];
}

export const FOCUS: Record<Focus, FocusInfo> = {
  hiit: { name: 'HIIT burn', icon: '🔥', desc: 'Short, intense intervals. Burns the most per minute.', slots: ['cardio', 'lower', 'cardio', 'core', 'cardio', 'upper'] },
  full: { name: 'Full body', icon: '🏋️', desc: 'Strength and cardio for every muscle group.', slots: ['lower', 'upper', 'cardio', 'core', 'lower', 'upper'] },
  lower: { name: 'Legs & glutes', icon: '🍑', desc: 'Your biggest muscles: high calorie burn.', slots: ['lower', 'lower', 'cardio', 'lower', 'core', 'lower'] },
  upper: { name: 'Upper body & core', icon: '💪', desc: 'Arms, chest, shoulders and abs.', slots: ['upper', 'core', 'upper', 'cardio', 'core', 'upper'] },
  core: { name: 'Core', icon: '🎯', desc: 'Abs, obliques and lower back.', slots: ['core', 'core', 'cardio', 'core', 'core', 'core'] },
  cardio: { name: 'Cardio', icon: '❤️', desc: 'Keep moving. Great on non-strength days.', slots: ['cardio', 'cardio', 'cardio', 'cardio', 'cardio', 'cardio'] },
  mobility: { name: 'Stretch & recover', icon: '🧘', desc: 'Gentle mobility for rest days and sore muscles.', slots: ['warmup', 'stretch', 'warmup', 'stretch', 'stretch', 'stretch', 'stretch', 'stretch'] },
};

export const LEVELS: Record<Level, { name: string; work: number; rest: number; roundRest: number; count: number }> = {
  1: { name: 'Beginner', work: 30, rest: 30, roundRest: 60, count: 5 },
  2: { name: 'Intermediate', work: 40, rest: 20, roundRest: 45, count: 6 },
  3: { name: 'Advanced', work: 45, rest: 15, roundRest: 30, count: 6 },
};

export const MINUTE_OPTIONS = [10, 15, 20, 30, 45];

export interface Settings {
  level: Level;
  lowImpact: boolean;
  warmup: boolean;
  sound: boolean;
  weightKg: number | null;
  acceptedSafety: boolean;
}

export const DEFAULT_SETTINGS: Settings = { level: 1, lowImpact: false, warmup: true, sound: true, weightKg: null, acceptedSafety: false };

export type DayPlan = { kind: 'rest' } | { kind: 'focus'; focus: Focus; minutes: number } | { kind: 'custom'; customId: string };
/** Monday … Sunday. */
export type Schedule = DayPlan[];

export interface CustomWorkout {
  id: string;
  name: string;
  exercises: string[];
  work: number;
  rest: number;
  rounds: number;
}

const rest = (): DayPlan => ({ kind: 'rest' });
const f = (focus: Focus, minutes: number): DayPlan => ({ kind: 'focus', focus, minutes });

export const PRESETS: { id: string; name: string; desc: string; schedule: Schedule }[] = [
  { id: 'starter', name: 'Starter · 3 days', desc: '15 min, every other day', schedule: [f('full', 15), rest(), f('hiit', 15), rest(), f('lower', 15), rest(), f('mobility', 10)] },
  { id: 'balanced', name: 'Balanced · 4 days', desc: '20 min, mixed strength and cardio', schedule: [f('hiit', 20), f('upper', 20), rest(), f('lower', 20), f('cardio', 20), rest(), f('mobility', 10)] },
  { id: 'burn', name: 'Fat burn · 5 days', desc: '30 min, maximum weekly burn', schedule: [f('hiit', 30), f('lower', 30), f('cardio', 30), f('upper', 30), f('hiit', 30), f('mobility', 15), rest()] },
  { id: 'daily', name: 'Daily habit · 7 days', desc: '10 min every day', schedule: [f('hiit', 10), f('core', 10), f('lower', 10), f('cardio', 10), f('upper', 10), f('full', 10), f('mobility', 10)] },
];

export const DEFAULT_SCHEDULE = PRESETS[0].schedule;

export type StepKind = 'warmup' | 'work' | 'rest' | 'roundRest' | 'cooldown';

export interface Step {
  kind: StepKind;
  seconds: number;
  /** Exercise performed (work/warm-up/cool-down) or coming up next (rests). */
  exerciseId: string;
  round?: number;
  rounds?: number;
}

export interface Workout {
  title: string;
  icon: string;
  focus: Focus | 'custom';
  exercises: string[];
  work: number;
  rest: number;
  rounds: number;
  steps: Step[];
  seconds: number;
}

// Small deterministic PRNG so the same day shows the same workout until you shuffle.
function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function eligible(e: Exercise, cat: Category, level: Level, lowImpact: boolean): boolean {
  return e.category === cat && e.level <= level && !(lowImpact && e.impact === 'high');
}

function pick(cat: Category, level: Level, lowImpact: boolean, taken: Set<string>, rand: () => number): string {
  let pool = EXERCISES.filter((e) => eligible(e, cat, level, lowImpact) && !taken.has(e.id));
  if (!pool.length) pool = EXERCISES.filter((e) => eligible(e, cat, level, lowImpact));
  // Moves at your level are 3× more likely than easier ones.
  const weights = pool.map((e) => (e.level === level ? 3 : 1));
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i].id;
  }
  return pool[pool.length - 1].id;
}

/** Swap jumping moves for their quiet version when low-impact mode is on. */
export function adapt(id: string, lowImpact: boolean): string {
  const e = BY_ID[id];
  if (!e || !lowImpact || e.impact === 'low') return id;
  return e.easier && BY_ID[e.easier]?.impact === 'low' ? e.easier : id;
}

function warmupSteps(seconds: number, rand: () => number, level: Level): Step[] {
  const n = Math.max(3, Math.round(seconds / 30));
  const taken = new Set<string>();
  return Array.from({ length: n }, () => {
    const id = pick('warmup', level, true, taken, rand);
    taken.add(id);
    return { kind: 'warmup' as const, seconds: 30, exerciseId: id };
  });
}

function cooldownSteps(seconds: number, rand: () => number): Step[] {
  const n = Math.max(2, Math.round(seconds / 30));
  const taken = new Set<string>();
  return Array.from({ length: n }, () => {
    const id = pick('stretch', 1, true, taken, rand);
    taken.add(id);
    return { kind: 'cooldown' as const, seconds: 30, exerciseId: id };
  });
}

function circuit(exercises: string[], work: number, restSec: number, rounds: number, roundRest: number): Step[] {
  const steps: Step[] = [];
  for (let r = 1; r <= rounds; r++) {
    exercises.forEach((id, i) => {
      steps.push({ kind: 'work', seconds: work, exerciseId: id, round: r, rounds });
      const last = i === exercises.length - 1;
      if (!last && restSec > 0) steps.push({ kind: 'rest', seconds: restSec, exerciseId: exercises[i + 1], round: r, rounds });
      if (last && r < rounds && roundRest > 0) steps.push({ kind: 'roundRest', seconds: roundRest, exerciseId: exercises[0], round: r + 1, rounds });
    });
  }
  return steps;
}

const total = (steps: Step[]) => steps.reduce((a, s) => a + s.seconds, 0);

export function generate(focus: Focus, minutes: number, s: Pick<Settings, 'level' | 'lowImpact' | 'warmup'>, seed: string): Workout {
  const rand = rng(`${seed}|${focus}|${minutes}|${s.level}|${s.lowImpact}`);
  const info = FOCUS[focus];
  const target = minutes * 60;

  if (focus === 'mobility') {
    const taken = new Set<string>();
    const n = Math.max(6, Math.round(target / 50));
    const exercises = Array.from({ length: n }, (_, i) => {
      const id = pick(info.slots[i % info.slots.length], s.level, true, taken, rand);
      taken.add(id);
      return id;
    });
    const steps = circuit(exercises, 40, 10, 1, 0);
    const rounds = Math.max(1, Math.round(target / total(steps)));
    const all = circuit(exercises, 40, 10, rounds, 15);
    return { title: info.name, icon: info.icon, focus, exercises, work: 40, rest: 10, rounds, steps: all, seconds: total(all) };
  }

  const lv = LEVELS[s.level];
  const warm = s.warmup ? warmupSteps(minutes >= 20 ? 180 : 120, rand, s.level) : [];
  const cool = s.warmup ? cooldownSteps(minutes >= 20 ? 120 : 60, rand) : [];
  const budget = target - total(warm) - total(cool);
  // Choose moves-per-round and rounds together so the session lands close to the chosen length,
  // preferring the level's usual number of moves.
  let best = { count: lv.count, rounds: 1, cost: Infinity };
  for (let count = Math.max(4, lv.count - 1); count <= lv.count + 2; count++) {
    const roundLen = count * lv.work + (count - 1) * lv.rest;
    for (let rounds = 1; rounds <= 10; rounds++) {
      const main = rounds * roundLen + (rounds - 1) * lv.roundRest;
      const cost = Math.abs(main - budget) + 20 * Math.abs(count - lv.count);
      if (cost < best.cost) best = { count, rounds, cost };
    }
  }
  const taken = new Set<string>();
  const exercises = Array.from({ length: best.count }, (_, i) => {
    const id = pick(info.slots[i % info.slots.length], s.level, s.lowImpact, taken, rand);
    taken.add(id);
    return id;
  });
  const rounds = best.rounds;
  const steps = [...warm, ...circuit(exercises, lv.work, lv.rest, rounds, lv.roundRest), ...cool];
  return { title: info.name, icon: info.icon, focus, exercises, work: lv.work, rest: lv.rest, rounds, steps, seconds: total(steps) };
}

export function buildCustom(c: CustomWorkout, s: Pick<Settings, 'level' | 'lowImpact' | 'warmup'>, seed: string): Workout {
  const rand = rng(`${seed}|${c.id}`);
  const exercises = c.exercises.filter((id) => BY_ID[id]).map((id) => adapt(id, s.lowImpact));
  const warm = s.warmup ? warmupSteps(120, rand, s.level) : [];
  const cool = s.warmup ? cooldownSteps(60, rand) : [];
  const steps = [...warm, ...circuit(exercises, c.work, c.rest, c.rounds, Math.max(30, c.rest)), ...cool];
  return { title: c.name, icon: '⭐', focus: 'custom', exercises, work: c.work, rest: c.rest, rounds: c.rounds, steps, seconds: total(steps) };
}

export function workoutFor(plan: DayPlan, customs: CustomWorkout[], s: Settings, seed: string): Workout | null {
  if (plan.kind === 'rest') return null;
  if (plan.kind === 'focus') return generate(plan.focus, plan.minutes, s, seed);
  const c = customs.find((x) => x.id === plan.customId);
  return c ? buildCustom(c, s, seed) : null;
}

// Rest periods are light activity (~2 MET); calories = MET × kg × hours.
const REST_MET = 2;
export const DEFAULT_WEIGHT = 70;

export function estimateKcal(steps: Step[], weightKg: number | null, fraction = 1): number {
  const kg = weightKg ?? DEFAULT_WEIGHT;
  const metSeconds = steps.reduce((a, st) => a + (st.kind === 'rest' || st.kind === 'roundRest' ? REST_MET : (BY_ID[st.exerciseId]?.met ?? 4)) * st.seconds, 0);
  return Math.round((metSeconds / 3600) * kg * fraction);
}

export function planLabel(plan: DayPlan, customs: CustomWorkout[]): { icon: string; name: string; minutes?: number } {
  if (plan.kind === 'rest') return { icon: '😴', name: 'Rest' };
  if (plan.kind === 'focus') return { icon: FOCUS[plan.focus].icon, name: FOCUS[plan.focus].name, minutes: plan.minutes };
  const c = customs.find((x) => x.id === plan.customId);
  return { icon: '⭐', name: c?.name ?? 'Missing workout' };
}

// Dates are local calendar days ("YYYY-MM-DD"), weeks start on Monday.
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function weekdayIndex(d: Date): number {
  return (d.getDay() + 6) % 7;
}

/** Parses "YYYY-MM-DD" as a local date (new Date("YYYY-MM-DD") would be UTC midnight). */
export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function weekStart(d: Date): Date {
  const x = addDays(d, -weekdayIndex(d));
  x.setHours(0, 0, 0, 0);
  return x;
}

export type Feel = 'easy' | 'ok' | 'hard';

export interface LogEntry {
  id: string;
  date: string;
  title: string;
  icon: string;
  seconds: number;
  kcal: number;
  completed: number;
  feel?: Feel;
}

export interface WeightEntry {
  date: string;
  kg: number;
}

/** Days in a row with a workout; scheduled rest days don't break the streak, and today doesn't count until it's over. */
export function streak(log: LogEntry[], schedule: Schedule, today: Date): number {
  const done = new Set(log.filter((l) => l.completed >= 0.5).map((l) => l.date));
  let count = 0;
  for (let i = 0; i < 400; i++) {
    const d = addDays(today, -i);
    const key = dayKey(d);
    if (done.has(key)) count++;
    else if (i === 0 || schedule[weekdayIndex(d)]?.kind === 'rest') continue;
    else break;
  }
  return count;
}

/** Suggests a level change after a run of sessions that felt too easy or too hard. */
export function levelHint(log: LogEntry[], level: Level): 'up' | 'down' | null {
  const rated = log.filter((l) => l.feel).slice(0, 3);
  if (level < 3 && rated.length === 3 && rated.every((l) => l.feel === 'easy')) return 'up';
  if (level > 1 && rated.length >= 2 && rated.slice(0, 2).every((l) => l.feel === 'hard')) return 'down';
  return null;
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m ? (s ? `${m} min ${s} s` : `${m} min`) : `${s} s`;
}

export function clock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
