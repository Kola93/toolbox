import { describe, expect, it } from 'vitest';
import { BOOTHS, boothSize, boothZone, ENTRANCES, EXHIBITORS, SHOW } from './data';
import { activeTopics, boothRelevance, dayWindow, DEFAULT_SETTINGS, generatePlan, normalizeSettings, timeline, type States } from './plan';
import { astar, boothDoor, grid, nearestOpen, orderStops } from './route';
import { ALL_TOPICS, categoryTopic, customTopic, relevance, TOPICS } from './topics';

const ex = (name: string) => EXHIBITORS.find((e) => e.name === name)!;
const topicsOf = (name: string) =>
  Object.fromEntries(relevance(ex(name), TOPICS).matches.map((m) => [m.topic, m.level]));

describe('topic matching', () => {
  it('finds strong matches in descriptions and categories, ignoring look-alike words', () => {
    expect(topicsOf('Epic Games')).toMatchObject({ unreal: 'strong' });
    expect(topicsOf('Cesium')).toMatchObject({ openworld: 'strong', unreal: 'strong', twins: 'strong' });
    expect(relevance({ name: 'X', desc: 'Our community and its opportunity are main concerns, says Kaiser.', cats: [] }, TOPICS).matches).toEqual([]);
    expect(relevance({ name: 'X', desc: 'We use AI and Unity for training.', cats: [] }, TOPICS).matches).toEqual([
      { topic: 'ai', level: 'strong', terms: ['ai'] },
      { topic: 'unreal', level: 'related', terms: ['unity'] },
    ]);
  });
});

describe('walking routes', () => {
  it('reaches every booth from the entrance through the aisles', () => {
    const g = grid();
    const start = nearestOpen(g, ENTRANCES[0]);
    const unreachable = BOOTHS.filter((b) => astar(g, start, boothDoor(g, b.id)).length === 0).map((b) => b.label);
    expect(unreachable).toEqual([]);
  });

  it('orders stops to avoid back-tracking', () => {
    const left = BOOTHS.filter((b) => b.y > 80).sort((a, b) => a.x - b.x);
    const ids = [left.at(-1)!.id, left[0].id, left[Math.floor(left.length / 2)].id];
    expect(orderStops({ x: 0, y: 100 }, ids)).toEqual([left[0].id, left[Math.floor(left.length / 2)].id, left.at(-1)!.id]);
  });
});

describe('daily plans', () => {
  const tue = SHOW.days[1];
  it('knows the remaining hall time for past, current and future days', () => {
    expect(dayWindow(tue, { day: '2026-12-01', minutes: 13 * 60 + 40 })).toMatchObject({ status: 'today', minutes: 290, start: 820 });
    expect(dayWindow(tue, { day: '2026-12-01', minutes: 9 * 60 })).toMatchObject({ minutes: 390 });
    expect(dayWindow(tue, { day: '2026-12-02', minutes: 600 })).toMatchObject({ status: 'past', minutes: 0 });
  });

  it('spreads matching booths over the days without duplicates, keeping must-sees and skipping skips', () => {
    const now = { day: '2026-12-01', minutes: 13 * 60 };
    const cesium = ex('Cesium').boothId!;
    const epic = ex('Epic Games').boothId!;
    const states: States = { [cesium]: { priority: 'skip' }, [BOOTHS[0].id]: { priority: 'must' } };
    const s = { ...DEFAULT_SETTINGS, days: ['2026-12-01', '2026-12-02', '2026-12-03'] };
    const plan = generatePlan(states, s, now);
    const all = Object.values(plan.days).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain(BOOTHS[0].id);
    expect([...all, ...plan.unscheduled]).not.toContain(cesium);
    expect(epic).toBe(cesium);
    expect(Object.keys(plan.days)).toEqual(s.days);
    for (const d of SHOW.days.filter((x) => s.days.includes(x.key))) {
      const t = timeline(d, plan.days[d.key], states, s, ENTRANCES[0], now);
      expect(t.minutes, d.key).toBeLessThanOrEqual(t.window.minutes * 1.15 + 15);
      expect(t.route.legs.every((l) => l.points.length > 0)).toBe(true);
    }
  });
});

describe('more topics, categories and custom searches', () => {
  const strongCount = (t: Parameters<typeof boothRelevance>[1][number]) =>
    BOOTHS.filter((b) => boothRelevance(b.id, [t]).matches.some((m) => m.level === 'strong')).length;

  it('gives every built-in topic a useful, not overly broad, set of booths', () => {
    const counts = Object.fromEntries(ALL_TOPICS.map((t) => [t.id, strongCount(t)]));
    for (const [id, n] of Object.entries(counts)) {
      expect(n, `${id}: ${n}`).toBeGreaterThanOrEqual(3);
      expect(n, `${id}: ${n}`).toBeLessThanOrEqual(220);
    }
  });

  it('matches custom keywords in names, descriptions and category names, at word starts only', () => {
    const t = customTopic({ id: 'h', name: 'Haptics', keywords: 'haptic, force feedback' })!;
    expect(relevance({ name: 'X', desc: 'Haptic gloves with force feedback.', cats: [] }, [t]).matches[0]).toMatchObject({ level: 'strong', terms: ['haptic', 'force feedback'] });
    expect(relevance({ name: 'X', desc: 'Prophaptic', cats: [] }, [t]).matches).toEqual([]);
    const cyber = customTopic({ id: 'c', name: '', keywords: 'cyber' })!;
    expect(relevance({ name: 'X', desc: '', cats: ['Cyber'] }, [cyber]).matches).toHaveLength(1);
    expect(customTopic({ id: 'e', name: 'Empty', keywords: ' , ' })).toBeNull();
  });

  it('turns selected categories into one topic and migrates the old keyword box', () => {
    const cats = categoryTopic(['Healthcare Simulation & Training'])!;
    expect(strongCount(cats)).toBe(6);
    const s = normalizeSettings({ topics: ['ai', 'custom'], customKeywords: 'LVC' });
    expect(s.customSearches).toEqual([{ id: 'custom', name: 'My keywords', keywords: 'LVC' }]);
    expect(activeTopics({ ...s, categories: ['Cyber'] }).map((t) => t.id)).toEqual(['ai', 'custom', 'cats']);
  });

  it('classifies booths by size and location', () => {
    const byLabel = (l: string) => BOOTHS.find((b) => b.label === l)!;
    expect(boothSize(byLabel('235'))).toBe('small');
    expect(boothSize(byLabel('271'))).toBe('large');
    expect(boothZone(BOOTHS.find((b) => b.label.startsWith('MR'))!)).toBe('meeting');
    expect(BOOTHS.some((b) => boothZone(b) === 'pavilion')).toBe(true);
  });
});
