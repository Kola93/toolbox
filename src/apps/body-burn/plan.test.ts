import { describe, expect, it } from 'vitest';
import { BY_ID, EXERCISES } from './exercises';
import { adapt, buildCustom, estimateKcal, FOCUS, generate, levelHint, MINUTE_OPTIONS, streak, type Focus, type Level, type LogEntry, type Schedule } from './plan';

const base = { level: 2 as Level, lowImpact: false, warmup: true };

describe('workout generation', () => {
  it('fits the chosen duration for every focus, level and length', () => {
    for (const focus of Object.keys(FOCUS) as Focus[]) {
      for (const level of [1, 2, 3] as Level[]) {
        for (const minutes of MINUTE_OPTIONS) {
          const w = generate(focus, minutes, { ...base, level }, 'seed');
          // Strength/cardio sessions land within ~1.5 min; stretch sessions within 25%.
          const tol = focus === 'mobility' ? Math.max(180, minutes * 60 * 0.25) : 90;
          expect(Math.abs(w.seconds - minutes * 60), `${focus} L${level} ${minutes}m = ${w.seconds}s`).toBeLessThanOrEqual(tol);
        }
      }
    }
  });

  it('respects level and low-impact mode, and is stable per seed', () => {
    for (let i = 0; i < 30; i++) {
      const w = generate('hiit', 20, { level: 1, lowImpact: true, warmup: true }, `d${i}`);
      for (const s of w.steps) {
        expect(BY_ID[s.exerciseId].impact).toBe('low');
        if (s.kind === 'work') expect(BY_ID[s.exerciseId].level).toBe(1);
      }
      expect(new Set(w.exercises).size).toBe(w.exercises.length);
    }
    expect(generate('full', 20, base, 'a').exercises).toEqual(generate('full', 20, base, 'a').exercises);
    const variants = new Set(Array.from({ length: 6 }, (_, i) => generate('full', 20, base, `a#${i}`).exercises.join()));
    expect(variants.size).toBeGreaterThan(1);
  });

  it('builds circuits with rests between moves and longer breaks between rounds only', () => {
    const w = generate('core', 15, { ...base, warmup: false }, 'x');
    expect(w.steps[0].kind).toBe('work');
    expect(w.steps.at(-1)!.kind).toBe('work');
    expect(w.steps.filter((s) => s.kind === 'roundRest')).toHaveLength(w.rounds - 1);
    expect(w.steps.filter((s) => s.kind === 'work')).toHaveLength(w.rounds * w.exercises.length);
    expect(generate('mobility', 15, base, 'x').exercises.every((id) => ['warmup', 'stretch'].includes(BY_ID[id].category))).toBe(true);
  });

  it('swaps jumping moves in custom workouts when low-impact is on', () => {
    expect(adapt('burpees', true)).toBe('walkout-burpee');
    expect(adapt('burpees', false)).toBe('burpees');
    const w = buildCustom({ id: 'c', name: 'Mine', exercises: ['jumping-jacks', 'squat'], work: 30, rest: 10, rounds: 2 }, { ...base, lowImpact: true, warmup: false }, 's');
    expect(w.exercises).toEqual(['step-jacks', 'squat']);
    expect(w.seconds).toBe(2 * (30 + 10 + 30) + 30);
  });

  it('only references existing alternatives', () => {
    for (const e of EXERCISES) {
      if (e.easier) expect(BY_ID[e.easier], `${e.id}.easier`).toBeDefined();
      if (e.harder) expect(BY_ID[e.harder], `${e.id}.harder`).toBeDefined();
    }
  });
});

describe('calories', () => {
  it('scales with MET, body weight and time, with rest counted as light activity', () => {
    const steps = [
      { kind: 'work' as const, seconds: 3600, exerciseId: 'burpees' },
      { kind: 'rest' as const, seconds: 1800, exerciseId: 'burpees' },
    ];
    expect(estimateKcal(steps, 80)).toBe(Math.round(8 * 80 + 2 * 80 * 0.5));
    expect(estimateKcal(steps, null)).toBe(Math.round(8 * 70 + 2 * 70 * 0.5));
  });
});

describe('streak and level hints', () => {
  const sched: Schedule = [
    { kind: 'focus', focus: 'hiit', minutes: 20 },
    { kind: 'rest' },
    { kind: 'focus', focus: 'full', minutes: 20 },
    { kind: 'rest' },
    { kind: 'focus', focus: 'core', minutes: 20 },
    { kind: 'rest' },
    { kind: 'rest' },
  ];
  const entry = (date: string, extra: Partial<LogEntry> = {}): LogEntry => ({ id: date, date, title: 'x', icon: '', seconds: 600, kcal: 50, completed: 1, ...extra });

  it('skips scheduled rest days and an unfinished today, but breaks on a missed workout day', () => {
    // 2026-12-04 is a Friday; Mon/Wed/Fri are workout days.
    const fri = new Date(2026, 11, 4, 18);
    expect(streak([entry('2026-11-30'), entry('2026-12-02')], sched, fri)).toBe(2);
    expect(streak([entry('2026-11-30'), entry('2026-12-02'), entry('2026-12-04')], sched, fri)).toBe(3);
    expect(streak([entry('2026-11-30')], sched, fri)).toBe(0);
    expect(streak([entry('2026-12-02', { completed: 0.3 })], sched, fri)).toBe(0);
  });

  it('suggests levelling up after three easy sessions and down after two hard ones', () => {
    const easy = ['1', '2', '3'].map((d) => entry(d, { feel: 'easy' }));
    expect(levelHint(easy, 1)).toBe('up');
    expect(levelHint(easy, 3)).toBeNull();
    expect(levelHint([entry('1', { feel: 'hard' }), entry('2', { feel: 'hard' })], 2)).toBe('down');
    expect(levelHint([entry('1', { feel: 'ok' }), ...easy], 1)).toBeNull();
  });
});
