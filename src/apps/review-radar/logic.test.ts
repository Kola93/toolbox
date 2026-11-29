import { describe, expect, it } from 'vitest';
import { analyzePlace } from './analysis';
import { areaDishes, findDishes } from './dishes';
import { fairCenter, fairness } from './meet';
import { openStatus, type HoursPeriod } from './hours';
import { buildMatchers, findMatches, parseKeywords, snippetAround } from './keywords';
import { activeFilterCount, applyFilters, DEFAULT_FILTERS, serverFiltersLoosened } from './filters';
import type { Result } from './MapView';
import { toneOf } from './tone';
import type { PlaceInfo } from './types';

const hits = (text: string, ...kw: string[]) => findMatches(text, buildMatchers(kw)).map((r) => text.slice(r.start, r.end));

describe('keyword matching', () => {
  it('parses comma separated keywords, trimming and de-duplicating', () => {
    expect(parseKeywords(' Gluten  Free, vegan,,gluten free ')).toEqual(['gluten free', 'vegan']);
  });

  it('matches case, hyphen and spacing variants of multi-word keywords', () => {
    expect(hits('Great Gluten-Free pasta, glutenfree bread and gluten free cake', 'gluten free')).toEqual([
      'Gluten-Free',
      'glutenfree',
      'gluten free',
    ]);
  });

  it('matches plurals and y/ies but not words that merely contain the keyword', () => {
    expect(hits('Two vegans, one bakery and three bakeries. Veganism aside.', 'vegan', 'bakery')).toEqual([
      'vegans',
      'bakery',
      'bakeries',
    ]);
  });

  it('ignores accents in text and keyword while keeping original positions', () => {
    const text = 'The café has a terrace';
    expect(hits(text, 'cafe')).toEqual(['café']);
    expect(hits('Nice cafe', 'café')).toEqual(['cafe']);
  });

  it('builds a sentence snippet with ranges relative to the snippet', () => {
    const text = 'Lovely place. They have a gluten free menu! Staff were nice.';
    const ranges = findMatches(text, buildMatchers(['gluten free']));
    const s = snippetAround(text, ranges[0], ranges);
    expect(s.text).toBe('They have a gluten free menu!');
    expect(s.text.slice(s.ranges[0].start, s.ranges[0].end)).toBe('gluten free');
  });

  it('truncates long sentences around the match with ellipses', () => {
    const text = 'a '.repeat(200) + 'wifi' + ' b'.repeat(200);
    const ranges = findMatches(text, buildMatchers(['wifi']));
    const s = snippetAround(text, ranges[0], ranges, 60);
    expect(s.text.startsWith('…')).toBe(true);
    expect(s.text.endsWith('…')).toBe(true);
    expect(s.text.slice(s.ranges[0].start, s.ranges[0].end)).toBe('wifi');
  });
});

describe('opening hours', () => {
  const weekdays: HoursPeriod[] = [1, 2, 3, 4, 5].map((d) => ({ open: { day: d, hour: 9, minute: 0 }, close: { day: d, hour: 17, minute: 30 } }));
  // 2026-11-30 is a Monday. Offset 0 so UTC time = place time.
  const at = (iso: string) => new Date(iso);

  it('reports open with closing time, and closing soon in the last hour', () => {
    expect(openStatus(weekdays, 0, at('2026-11-30T12:00:00Z'))).toMatchObject({ isOpen: true, label: 'Open · until 17:30' });
    expect(openStatus(weekdays, 0, at('2026-11-30T17:00:00Z'))).toMatchObject({ isOpen: true, soon: true });
  });

  it('reports next opening across the weekend', () => {
    expect(openStatus(weekdays, 0, at('2026-12-05T12:00:00Z')).label).toBe('Closed · opens 09:00 Mon');
    expect(openStatus(weekdays, 0, at('2026-11-30T07:00:00Z')).label).toBe('Closed · opens 09:00');
  });

  it('applies the place UTC offset and handles periods past midnight', () => {
    const late: HoursPeriod[] = [{ open: { day: 5, hour: 18, minute: 0 }, close: { day: 6, hour: 2, minute: 0 } }];
    // Friday 23:30 UTC = Saturday 01:30 at +120 min, still inside the Friday night period.
    expect(openStatus(late, 120, at('2026-12-04T23:30:00Z'))).toMatchObject({ isOpen: true, soon: true });
    // Sunday 00:00 UTC (Sat → Sun wrap) is outside.
    expect(openStatus(late, 0, at('2026-12-06T00:00:00Z')).isOpen).toBe(false);
  });

  it('recognises 24/7 places and unknown hours', () => {
    expect(openStatus([{ open: { day: 0, hour: 0, minute: 0 } }], 0).label).toBe('Open 24 hours');
    expect(openStatus(undefined, 0).isOpen).toBeUndefined();
  });
});

describe('tone', () => {
  it('uses wording and star rating', () => {
    expect(toneOf('The gluten free pasta was amazing', 5)).toBe('positive');
    expect(toneOf('The gluten free dessert was dry and disappointing', 3)).toBe('negative');
    expect(toneOf('Gluten free options were not good', 3)).toBe('negative');
    expect(toneOf('They have gluten free bread', 1)).toBe('negative');
  });
});

describe('analyzePlace', () => {
  const place = (reviews: [number, string][], summary?: string): PlaceInfo => ({
    id: 'x',
    name: 'X',
    location: { lat: 0, lng: 0 },
    rating: 4.5,
    ratingCount: 100,
    reviewSummary: summary,
    reviews: reviews.map(([rating, text]) => ({ author: 'a', rating, text })),
    photos: [],
    attributes: [],
  });

  it('counts matching reviews once each and classifies status', () => {
    const m = buildMatchers(['vegan', 'quiet']);
    const a = analyzePlace(place([[5, 'Vegan menu. More vegan food!'], [4, 'Quiet and vegan friendly'], [3, 'ok']]), m);
    expect(a.status).toBe('confirmed');
    expect(a.reviewHits).toBe(2);
    expect(a.keywordCounts).toEqual({ vegan: 2, quiet: 1 });
    expect(a.coversAll).toBe(true);
  });

  it('falls back to summary, then likely, and ranks confirmed above likely', () => {
    const m = buildMatchers(['wifi']);
    const summary = analyzePlace(place([[5, 'nice']], 'Guests mention fast wifi.'), m);
    const likely = analyzePlace(place([[5, 'nice']]), m);
    const confirmed = analyzePlace(place([[4, 'Good wifi']]), m);
    expect(summary.status).toBe('summary');
    expect(likely.status).toBe('likely');
    expect(confirmed.score).toBeGreaterThan(summary.score);
    expect(summary.score).toBeGreaterThan(likely.score);
  });
});

describe('filters', () => {
  const mk = (over: Partial<PlaceInfo>, distance?: number): Result => {
    const place: PlaceInfo = { id: over.name ?? 'x', name: 'x', location: { lat: 0, lng: 0 }, reviews: [], photos: [], attributes: [], ...over };
    return { place, analysis: analyzePlace(place, []), distance };
  };
  const names = (rs: Result[]) => rs.map((r) => r.place.name);

  it('combines rating, price, review count, distance and required features', () => {
    const veg = { label: 'Vegetarian', icon: '', value: true, group: 'Food & drink' as const };
    const rs = [
      mk({ name: 'ok', rating: 4.5, ratingCount: 300, priceLevel: 'MODERATE', attributes: [veg] }, 400),
      mk({ name: 'lowRated', rating: 3.9, ratingCount: 300, priceLevel: 'MODERATE', attributes: [veg] }, 400),
      mk({ name: 'noPrice', rating: 4.5, ratingCount: 300, attributes: [veg] }, 400),
      mk({ name: 'fewReviews', rating: 4.5, ratingCount: 5, priceLevel: 'MODERATE', attributes: [veg] }, 400),
      mk({ name: 'far', rating: 4.5, ratingCount: 300, priceLevel: 'MODERATE', attributes: [veg] }, 3000),
      mk({ name: 'vegFalse', rating: 4.5, ratingCount: 300, priceLevel: 'MODERATE', attributes: [{ ...veg, value: false }] }, 400),
    ];
    const f = { ...DEFAULT_FILTERS, minRating: 4, prices: ['MODERATE'], minReviews: 20, maxDistance: 1000, features: ['Vegetarian'] };
    expect(names(applyFilters(rs, f, 0))).toEqual(['ok']);
    expect(activeFilterCount(f)).toBe(5);
  });

  it('hides closed businesses by default and only asks for a new search when server filters are loosened', () => {
    const rs = [mk({ name: 'open', businessStatus: 'OPERATIONAL' }), mk({ name: 'shut', businessStatus: 'CLOSED_PERMANENTLY' })];
    expect(names(applyFilters(rs, DEFAULT_FILTERS, 0))).toEqual(['open']);
    expect(names(applyFilters(rs, { ...DEFAULT_FILTERS, hideClosed: false }, 0))).toEqual(['open', 'shut']);
    const searched = { ...DEFAULT_FILTERS, minRating: 4, prices: ['MODERATE'] };
    expect(serverFiltersLoosened({ ...searched, minRating: 4.5, minReviews: 100 }, searched)).toBe(false);
    expect(serverFiltersLoosened({ ...searched, minRating: 0 }, searched)).toBe(true);
    expect(serverFiltersLoosened({ ...searched, prices: ['MODERATE', 'EXPENSIVE'] }, searched)).toBe(true);
  });
});

describe('dish radar', () => {
  const place = (id: string, reviews: [number, string][]): PlaceInfo => ({
    id, name: id, location: { lat: 0, lng: 0 }, photos: [], attributes: [],
    reviews: reviews.map(([rating, text]) => ({ author: 'a', rating, text })),
  });

  it('finds known and recommended dishes with one tone per review', () => {
    const p = place('a', [
      [5, 'Best carbonara ever, and the carbonara sauce was silky. Try the lamb shank!'],
      [2, 'The carbonara was cold and bland.'],
      [3, 'Good pizza, but the dessert was dry and disappointing.'],
      [4, 'Had the pleasure of meeting the owner. Lovely tiramisu.'],
    ]);
    const d = Object.fromEntries(findDishes(p).map((x) => [x.dish, x]));
    expect(d.carbonara).toMatchObject({ reviews: 2, positive: 1, negative: 1 });
    expect(d['lamb shank']).toMatchObject({ reviews: 1, positive: 1 });
    expect(d.tiramisu.positive).toBe(1);
    expect(d.pizza).toMatchObject({ positive: 1, negative: 0 });
    expect(Object.keys(d)).not.toContain('pleasure');
  });

  it('ranks dishes across places by how many places mention them', () => {
    const top = areaDishes([place('a', [[5, 'Great ramen.']]), place('b', [[4, 'Ramen and gyoza were tasty.']])]);
    expect(top[0]).toMatchObject({ dish: 'ramen', positive: 2 });
    expect(top[0].places.map((x) => x.place.id)).toHaveLength(2);
  });
});

describe('meet fair', () => {
  it('pulls the center towards slower travellers and scores unequal trips worse', () => {
    const c = fairCenter([
      { loc: { lat: 0, lng: 0 }, mode: 'WALKING' },
      { loc: { lat: 0, lng: 1 }, mode: 'DRIVING' },
    ]);
    expect(c.lng).toBeCloseTo(1 / 7, 5);
    expect(fairness([20, 20]).score).toBeLessThan(fairness([5, 25]).score);
    expect(fairness([10, 18, 14])).toMatchObject({ max: 18, min: 10, spread: 8, total: 42 });
  });
});
