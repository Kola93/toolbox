import raw from './data/iitsec2026.json';
import hallUrl from './data/hall.gif';

export interface Booth {
  id: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  size: string;
}

export interface Marking {
  name: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Exhibitor {
  id: number;
  name: string;
  booth: string;
  boothId: number | null;
  city: string;
  country: string;
  url: string;
  desc: string;
  cats: string[];
}

export interface ShowDay {
  key: string;
  label: string;
  /** Exhibit hall hours, local show time (Orlando, US Eastern). */
  open: string;
  close: string;
}

export const SHOW = {
  name: raw.event,
  fetchedAt: raw.fetchedAt,
  source: raw.source,
  mapUrl: 'https://exhibits.iitsec.org/2026/public/EventMap.aspx',
  profileUrl: (id: number) => `https://exhibits.iitsec.org/2026/public/eBooth.aspx?BoothID=${id}&Nav=False`,
  timeZone: 'America/New_York',
  days: [
    { key: '2026-11-30', label: 'Mon 30 Nov', open: '12:00', close: '18:00' },
    { key: '2026-12-01', label: 'Tue 1 Dec', open: '12:00', close: '18:30' },
    { key: '2026-12-02', label: 'Wed 2 Dec', open: '09:30', close: '18:00' },
    { key: '2026-12-03', label: 'Thu 3 Dec', open: '09:30', close: '15:00' },
  ] as ShowDay[],
};

export const BOOTHS: Booth[] = raw.booths;
export const MARKINGS: Marking[] = raw.markings;
export const EXHIBITORS: Exhibitor[] = raw.exhibitors;

/** The hall outline image: 2097 × 2588 px at 19.65 px per map unit, origin at map (0, 0). */
export const HALL = { url: hallUrl, x: 0, y: 0, w: 2097 / 19.65, h: 2588 / 19.65 };

/** ~0.989 map units per 10 ft. */
export const FEET_PER_UNIT = 10 / 0.9891808;

export const BOOTH_BY_ID = new Map(BOOTHS.map((b) => [b.id, b]));

/** Exhibitors at each booth (co-exhibitors share a booth). */
export const EXHIBITORS_AT = new Map<number, Exhibitor[]>();
for (const e of EXHIBITORS) {
  if (e.boothId == null) continue;
  const list = EXHIBITORS_AT.get(e.boothId) ?? [];
  list.push(e);
  EXHIBITORS_AT.set(e.boothId, list);
}

export function boothTitle(boothId: number): string {
  const ex = EXHIBITORS_AT.get(boothId) ?? [];
  return ex.length ? ex.map((e) => e.name).filter((n, i, a) => a.indexOf(n) === i).join(' · ') : `Booth ${BOOTH_BY_ID.get(boothId)?.label ?? ''}`;
}

export const ENTRANCES = MARKINGS.filter((m) => /entrance/i.test(m.name)).map((m, i) => ({
  id: `entrance-${i}`,
  name: i === 0 ? 'West entrance' : i === 1 ? 'East entrance' : `Entrance ${i + 1}`,
  x: m.x + m.w / 2,
  y: m.y - 0.2,
}));

/** Official exhibitor categories with how many exhibitors list each, most common first. */
export const CATEGORIES: { name: string; count: number }[] = (() => {
  const m = new Map<string, number>();
  for (const e of EXHIBITORS) for (const c of e.cats) m.set(c, (m.get(c) ?? 0) + 1);
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
})();

/** Floor area in square feet, from "20 x 30". */
export function boothArea(b: Booth): number {
  const [w, h] = b.size.split('x').map((v) => Number(v.trim()));
  return w && h ? w * h : Math.round(b.w * b.h * FEET_PER_UNIT * FEET_PER_UNIT);
}

export type BoothSize = 'small' | 'medium' | 'large';
export function boothSize(b: Booth): BoothSize {
  const a = boothArea(b);
  return a <= 100 ? 'small' : a < 400 ? 'medium' : 'large';
}

export type BoothZone = 'meeting' | 'pavilion' | 'floor';
const PAVILIONS = MARKINGS.filter((m) => m.kind === 'solid' && !/meeting/i.test(m.name));
export function boothZone(b: Booth): BoothZone {
  if (/^MR/i.test(b.label)) return 'meeting';
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  return PAVILIONS.some((m) => cx >= m.x && cx <= m.x + m.w && cy >= m.y && cy <= m.y + m.h) ? 'pavilion' : 'floor';
}

export const isUS = (e: Exhibitor) => /united states|^usa?$/i.test(e.country.trim());
