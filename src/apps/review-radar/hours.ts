export interface HoursPoint {
  day: number; // 0 = Sunday
  hour: number;
  minute: number;
}

export interface HoursPeriod {
  open: HoursPoint;
  close?: HoursPoint | null;
}

export interface OpenStatus {
  isOpen?: boolean;
  label: string;
  soon?: boolean;
}

const WEEK = 7 * 1440;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const toMin = (p: HoursPoint) => p.day * 1440 + p.hour * 60 + p.minute;
const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (weekMin: number) => {
  const m = ((weekMin % WEEK) + WEEK) % WEEK;
  return `${pad(Math.floor((m % 1440) / 60))}:${pad(m % 60)}`;
};
const dayOf = (weekMin: number) => DAYS[Math.floor((((weekMin % WEEK) + WEEK) % WEEK) / 1440)];

export function placeLocalWeekMinute(now: Date, utcOffsetMinutes: number): number {
  const local = new Date(now.getTime() + utcOffsetMinutes * 60000);
  return local.getUTCDay() * 1440 + local.getUTCHours() * 60 + local.getUTCMinutes();
}

export function openStatus(periods: HoursPeriod[] | undefined, utcOffsetMinutes: number | undefined, now = new Date()): OpenStatus {
  if (!periods || periods.length === 0 || utcOffsetMinutes == null) return { label: 'Hours unknown' };
  if (periods.length === 1 && !periods[0].close && toMin(periods[0].open) === 0) {
    return { isOpen: true, label: 'Open 24 hours' };
  }
  const t = placeLocalWeekMinute(now, utcOffsetMinutes);
  let nextOpen = Infinity;
  for (const p of periods) {
    const start = toMin(p.open);
    let end = p.close ? toMin(p.close) : start + WEEK;
    if (end <= start) end += WEEK;
    for (const tt of [t, t + WEEK]) {
      if (tt >= start && tt < end) {
        const left = end - tt;
        return { isOpen: true, soon: left <= 60, label: `${left <= 60 ? 'Closes soon' : 'Open'} · until ${fmt(end)}` };
      }
    }
    nextOpen = Math.min(nextOpen, (((start - t) % WEEK) + WEEK) % WEEK);
  }
  if (!isFinite(nextOpen)) return { isOpen: false, label: 'Closed' };
  const at = t + nextOpen;
  const sameDay = Math.floor(t / 1440) === Math.floor(at / 1440) && nextOpen < 1440;
  return {
    isOpen: false,
    soon: nextOpen <= 60,
    label: `${nextOpen <= 60 ? 'Opens soon' : 'Closed'} · opens ${fmt(at)}${sameDay ? '' : ' ' + dayOf(at)}`,
  };
}
