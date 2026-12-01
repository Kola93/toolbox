import { BOOTHS, ENTRANCES, EXHIBITORS_AT, FEET_PER_UNIT, SHOW, type ShowDay } from './data';
import { doorPoint, FEET_PER_MINUTE, orderStops, routeThrough, type Pt } from './route';
import { ALL_TOPICS, categoryTopic, customTopic, relevance, type CustomSearch, type Relevance, type Topic, type TopicId } from './topics';

export type Priority = 'must' | 'maybe' | 'skip';

export interface BoothState {
  visited?: string;
  priority?: Priority;
  note?: string;
  followUp?: boolean;
  rating?: number;
  /** Added to the plan by hand. */
  added?: boolean;
}

export type States = Record<number, BoothState>;

export interface ScoutSettings {
  topics: TopicId[];
  includeRelated: boolean;
  /** Legacy single keyword list (now migrated into customSearches). */
  customKeywords: string;
  customSearches: CustomSearch[];
  /** Official exhibitor categories to include. */
  categories: string[];
  minutesPerStop: number;
  mustMinutes: number;
  days: string[];
  start: 'auto' | string;
  /** Minutes per day kept free for talks, meals, meetings. */
  reserve: Record<string, number>;
}

export const DEFAULT_SETTINGS: ScoutSettings = {
  topics: ['ai', 'procedural', 'openworld', 'twins', 'unreal'],
  includeRelated: false,
  customKeywords: '',
  customSearches: [],
  categories: [],
  minutesPerStop: 8,
  mustMinutes: 15,
  days: [],
  start: 'auto',
  reserve: {},
};

/** Fills new fields and moves the old single "My keywords" box into a named custom search. */
export function normalizeSettings(raw: Partial<ScoutSettings>): ScoutSettings {
  const s = { ...DEFAULT_SETTINGS, ...raw };
  if (s.customKeywords.trim() && !s.customSearches.some((c) => c.id === 'custom')) {
    s.customSearches = [{ id: 'custom', name: 'My keywords', keywords: s.customKeywords }, ...s.customSearches];
    s.customKeywords = '';
  }
  return s;
}

export interface Plan {
  days: Record<string, number[]>;
  unscheduled: number[];
  generatedAt: string;
}

export function activeTopics(s: ScoutSettings): Topic[] {
  const out = ALL_TOPICS.filter((t) => s.topics.includes(t.id));
  s.customSearches.forEach((c, i) => {
    const t = s.topics.includes(c.id) ? customTopic(c, i) : null;
    if (t) out.push(t);
  });
  const cats = categoryTopic(s.categories);
  if (cats) out.push(cats);
  return out;
}

/** Best relevance of the exhibitors sharing a booth. */
export function boothRelevance(boothId: number, topics: Topic[]): Relevance {
  let best: Relevance = { matches: [], score: 0 };
  const merged = new Map<TopicId, Relevance['matches'][number]>();
  for (const e of EXHIBITORS_AT.get(boothId) ?? []) {
    const r = relevance(e, topics);
    if (r.score > best.score) best = r;
    for (const m of r.matches) {
      const prev = merged.get(m.topic);
      if (!prev || (prev.level === 'related' && m.level === 'strong')) merged.set(m.topic, m);
    }
  }
  return { matches: [...merged.values()], score: best.score };
}

export function isCandidate(r: Relevance, s: ScoutSettings): boolean {
  return r.matches.some((m) => m.level === 'strong' || s.includeRelated);
}

export function stopMinutes(st: BoothState | undefined, s: ScoutSettings): number {
  return st?.priority === 'must' ? s.mustMinutes : s.minutesPerStop;
}

/** Wall-clock minutes since midnight in the show's time zone. */
export function showClock(now = new Date()): { day: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: SHOW.timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '0';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
export const fmtClock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;

/** Remaining exhibit-hall minutes on a day (from now if it's today; 0 for past days). */
export function dayWindow(d: ShowDay, now = showClock()): { start: number; end: number; minutes: number; status: 'past' | 'today' | 'future' } {
  const open = toMin(d.open);
  const end = toMin(d.close);
  if (d.key < now.day) return { start: end, end, minutes: 0, status: 'past' };
  if (d.key > now.day) return { start: open, end, minutes: end - open, status: 'future' };
  const start = Math.min(end, Math.max(open, now.minutes));
  return { start, end, minutes: end - start, status: 'today' };
}

export function defaultDays(now = showClock()): string[] {
  const days = SHOW.days.filter((d) => dayWindow(d, now).minutes >= 30).map((d) => d.key);
  return days.length ? days : SHOW.days.map((d) => d.key);
}

export function startPoint(s: ScoutSettings, firstStop?: number): Pt {
  const named = ENTRANCES.find((e) => e.id === s.start);
  if (named) return named;
  if (firstStop == null || !ENTRANCES.length) return ENTRANCES[0] ?? { x: 50, y: 113 };
  const p = doorPoint(firstStop);
  return ENTRANCES.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
}

export interface Candidate {
  boothId: number;
  score: number;
  must: boolean;
}

export function candidates(states: States, s: ScoutSettings): Candidate[] {
  const topics = activeTopics(s);
  const out: Candidate[] = [];
  for (const b of BOOTHS) {
    const st = states[b.id];
    if (st?.priority === 'skip') continue;
    const r = boothRelevance(b.id, topics);
    if (st?.added || st?.priority === 'must' || st?.priority === 'maybe' || isCandidate(r, s)) {
      out.push({ boothId: b.id, score: r.score + (st?.priority === 'must' ? 100 : 0) + (st?.added ? 5 : 0), must: st?.priority === 'must' });
    }
  }
  return out;
}

const WALK_PER_STOP = 1.5;

/**
 * Splits stops over the chosen days: one walking tour through all of them is cut into
 * consecutive pieces (so each day covers one area of the hall), sized to each day's free time.
 * Lower-scoring stops that don't fit are left unscheduled, never must-sees if avoidable.
 */
export function generatePlan(states: States, s: ScoutSettings, now = showClock()): Plan {
  const days = SHOW.days.filter((d) => s.days.includes(d.key));
  const capacity = days.map((d) => Math.max(0, dayWindow(d, now).minutes - (s.reserve[d.key] ?? 0)));
  const total = capacity.reduce((a, b) => a + b, 0);
  const cost = (id: number) => stopMinutes(states[id], s) + WALK_PER_STOP;

  let pool = candidates(states, s).sort((a, b) => b.score - a.score);
  const unscheduled: number[] = [];
  let used = pool.reduce((a, c) => a + cost(c.boothId), 0);
  while (used > total && pool.length) {
    const drop = pool.pop()!;
    unscheduled.push(drop.boothId);
    used -= cost(drop.boothId);
  }

  const tour = orderStops(ENTRANCES[0] ?? { x: 50, y: 113 }, pool.map((c) => c.boothId));
  const plan: Plan = { days: {}, unscheduled, generatedAt: new Date().toISOString() };
  let i = 0;
  days.forEach((d, di) => {
    const share = total ? (capacity[di] / total) * used : 0;
    const chunk: number[] = [];
    let t = 0;
    while (i < tour.length && (di === days.length - 1 || t + cost(tour[i]) / 2 <= share)) {
      chunk.push(tour[i]);
      t += cost(tour[i]);
      i++;
    }
    plan.days[d.key] = chunk.length ? orderStops(startPoint(s, chunk[0]), chunk) : [];
  });
  return plan;
}

export interface Timeline {
  route: ReturnType<typeof routeThrough>;
  eta: number[];
  /** Minutes needed including walking. */
  minutes: number;
  window: ReturnType<typeof dayWindow>;
}

export function timeline(day: ShowDay, stops: number[], states: States, s: ScoutSettings, start: Pt, now = showClock()): Timeline {
  const route = routeThrough(start, stops);
  const window = dayWindow(day, now);
  const startAt = window.status === 'past' ? toMin(day.open) : window.start;
  let t = startAt;
  const eta = stops.map((id, i) => {
    t += ((route.legs[i]?.length ?? 0) * FEET_PER_UNIT) / FEET_PER_MINUTE;
    const arrive = t;
    t += stopMinutes(states[id], s);
    return arrive;
  });
  return { route, eta, minutes: t - startAt, window };
}

/** Re-orders a day's remaining (unvisited) stops from a new position, keeping visited ones first. */
export function reoptimize(stops: number[], states: States, from: Pt): number[] {
  const done = stops.filter((id) => states[id]?.visited);
  const left = stops.filter((id) => !states[id]?.visited);
  return [...done, ...orderStops(from, left)];
}
