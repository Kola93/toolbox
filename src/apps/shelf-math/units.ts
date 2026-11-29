export type QtyUnit = 'g' | 'kg' | 'ml' | 'cl' | 'l' | 'pcs';
export type Base = 'kg' | 'l' | 'pcs';

export type Deal =
  | { kind: 'none' }
  /** "3 for 2", "1+1 free", "2nd half price" (buy 2 pay 1.5). */
  | { kind: 'buyPay'; buy: number; pay: number }
  /** "2 for €5". */
  | { kind: 'bundle'; qty: number; price: number }
  | { kind: 'percent'; off: number };

export interface Item {
  id: string;
  name: string;
  price: number | null;
  /** Packs in a multipack ("6 x 330 ml" → 6). */
  count: number;
  amount: number | null;
  unit: QtyUnit;
  deal: Deal;
  thumb?: string;
}

export interface Qty {
  count: number;
  amount: number;
  unit: QtyUnit;
  text: string;
}

export interface LabelUnitPrice {
  value: number;
  base: Base;
  text: string;
}

export interface LabelGuess {
  prices: number[];
  quantities: Qty[];
  unitPrices: LabelUnitPrice[];
  deals: { deal: Deal; text: string }[];
  currency?: string;
  name?: string;
}

const UNIT_ALIASES: Record<string, QtyUnit> = {
  g: 'g', gr: 'g', gram: 'g', grams: 'g', gramm: 'g',
  kg: 'kg', kilo: 'kg', kilogram: 'kg',
  ml: 'ml', cl: 'cl',
  l: 'l', ltr: 'l', liter: 'l', litre: 'l', liters: 'l', litres: 'l',
  st: 'pcs', stk: 'pcs', stuk: 'pcs', stuks: 'pcs', pc: 'pcs', pcs: 'pcs', piece: 'pcs', pieces: 'pcs', pz: 'pcs', pack: 'pcs',
  roll: 'pcs', rolls: 'pcs', rol: 'pcs', rollen: 'pcs', tabs: 'pcs', caps: 'pcs', eggs: 'pcs', eieren: 'pcs', sheets: 'pcs',
};
const UNIT_RE = Object.keys(UNIT_ALIASES).sort((a, b) => b.length - a.length).join('|');
const NUM = String.raw`\d+(?:[.,]\d+)?`;

export function toNumber(s: string): number {
  // "1.000" with three decimals is a thousands separator on labels; otherwise both . and , are decimal points.
  if (/^\d{1,3}[.,]\d{3}$/.test(s)) return Number(s.replace(/[.,]/, ''));
  return Number(s.replace(',', '.'));
}

export const BASE_OF: Record<QtyUnit, Base> = { g: 'kg', kg: 'kg', ml: 'l', cl: 'l', l: 'l', pcs: 'pcs' };
const TO_BASE: Record<QtyUnit, number> = { g: 0.001, kg: 1, ml: 0.001, cl: 0.01, l: 1, pcs: 1 };

export function parseLabel(raw: string): LabelGuess {
  const lower = raw.replace(/[|]/g, ' ').replace(/[ \t]+/g, ' ').toLowerCase();
  const used: [number, number][] = [];
  const overlaps = (s: number, e: number) => used.some(([a, b]) => s < b && a < e);

  const currency = lower.match(/[€£$]|\beur\b|\bkr\b/)?.[0];

  // Unit prices first ("€ 4,98/kg", "per kg 4,98", "1 kg = 4.98", "per 100 g 0,45"), so their numbers aren't mistaken for the price.
  const unitPrices: LabelUnitPrice[] = [];
  const S = '[ \\t]*';
  const perRe = new RegExp(
    String.raw`(?:[€£$]${S})?(${NUM})${S}(?:[€£$]|eur)?${S}(?:/|per|pro|le|al|p\.)${S}(100${S}(?:g|ml)|kg|kilo|l|liter|litre|ltr|st|stk|stuk|pc|pcs|piece)\b`,
    'gi',
  );
  const perRe2 = new RegExp(
    String.raw`(?:(?:per|pro|prix au|prijs per)${S}|1${S})(100${S}(?:g|ml)|kg|kilo|l|liter|litre|ltr)${S}[=:]?${S}(?:[€£$]${S})?(${NUM})`,
    'gi',
  );
  const addUnitPrice = (value: number, unitText: string, start: number, end: number, t: string) => {
    const u = unitText.replace(/[ \t]+/g, '');
    let base: Base;
    let v = value;
    if (u === '100g' || u === '100ml') {
      base = u === '100g' ? 'kg' : 'l';
      v = value * 10;
    } else base = BASE_OF[UNIT_ALIASES[u] ?? 'pcs'];
    if (v > 0) unitPrices.push({ value: v, base, text: t.trim() });
    used.push([start, end]);
  };
  for (const m of lower.matchAll(perRe)) addUnitPrice(toNumber(m[1]), m[2], m.index!, m.index! + m[0].length, m[0]);
  for (const m of lower.matchAll(perRe2)) {
    if (!overlaps(m.index!, m.index! + m[0].length)) addUnitPrice(toNumber(m[2]), m[1], m.index!, m.index! + m[0].length, m[0]);
  }

  const deals: { deal: Deal; text: string }[] = [];
  const addDeal = (deal: Deal, m: RegExpMatchArray) => {
    deals.push({ deal, text: m[0].trim() });
    used.push([m.index!, m.index! + m[0].length]);
  };
  for (const m of lower.matchAll(/\b(\d)[ \t]*\+[ \t]*(\d)\b[ \t]*(?:gratis|free|offert|kostenlos)?/g)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a >= 1 && b >= 1 && a + b <= 10) addDeal({ kind: 'buyPay', buy: a + b, pay: a }, m);
  }
  const forRe = new RegExp(String.raw`\b(\d)[ \t]*(?:for|voor|pour|für|fur)[ \t]*(?:the price of[ \t]*)?([€£$][ \t]*)?(${NUM})[ \t]*([€£$]|eur)?`, 'g');
  for (const m of lower.matchAll(forRe)) {
    if (overlaps(m.index!, m.index! + m[0].length)) continue;
    const n = Number(m[1]);
    const isMoney = !!(m[2] || m[4]) || /[.,]\d{2}$/.test(m[3]);
    const v = toNumber(m[3]);
    if (isMoney && n >= 2) addDeal({ kind: 'bundle', qty: n, price: v }, m);
    else if (!isMoney && Number.isInteger(v) && v >= 1 && v < n) addDeal({ kind: 'buyPay', buy: n, pay: v }, m);
  }
  for (const m of lower.matchAll(/\b(?:2(?:nd|e|de|ème|eme)?|second|tweede|zweite)[ \t]*(?:at[ \t]*)?(?:half price|halve prijs|halber preis|à moitié prix|-50[ \t]*%)/g)) {
    addDeal({ kind: 'buyPay', buy: 2, pay: 1.5 }, m);
  }
  for (const m of lower.matchAll(/(?:-[ \t]*(\d{1,2})[ \t]*%|(\d{1,2})[ \t]*%[ \t]*(?:off|korting|rabatt|de réduction|de reduction|sconto|descuento))/g)) {
    if (overlaps(m.index!, m.index! + m[0].length)) continue;
    addDeal({ kind: 'percent', off: Number(m[1] ?? m[2]) }, m);
  }

  const quantities: Qty[] = [];
  const multiRe = new RegExp(String.raw`\b(\d{1,2})[ \t]*[x×*][ \t]*(${NUM})[ \t]*(${UNIT_RE})\b|\b(${NUM})[ \t]*(${UNIT_RE})[ \t]*[x×*][ \t]*(\d{1,2})\b`, 'gi');
  for (const m of lower.matchAll(multiRe)) {
    if (overlaps(m.index!, m.index! + m[0].length)) continue;
    const [count, amount, unit] = m[1] ? [m[1], m[2], m[3]] : [m[6], m[4], m[5]];
    quantities.push({ count: Number(count), amount: toNumber(amount), unit: UNIT_ALIASES[unit], text: m[0].trim() });
    used.push([m.index!, m.index! + m[0].length]);
  }
  const qtyRe = new RegExp(String.raw`\b(${NUM})[ \t]*(${UNIT_RE})\b`, 'gi');
  for (const m of lower.matchAll(qtyRe)) {
    if (overlaps(m.index!, m.index! + m[0].length)) continue;
    const amount = toNumber(m[1]);
    if (amount > 0) quantities.push({ count: 1, amount, unit: UNIT_ALIASES[m[2]], text: m[0].trim() });
    used.push([m.index!, m.index! + m[0].length]);
  }

  // Prices: two-decimal figures, "2,-", or a big figure split from small superscript cents on its own line ("2 49").
  const prices: number[] = [];
  const add = (v: number) => {
    if (v > 0 && v < 10000 && !prices.includes(v)) prices.push(v);
  };
  for (const m of lower.matchAll(/(?:[€£$][ \t]*)?\b(\d{1,4})[.,](\d{2})\b(?![ \t]*%)/g)) {
    if (!overlaps(m.index!, m.index! + m[0].length)) add(Number(`${m[1]}.${m[2]}`));
  }
  for (const m of lower.matchAll(/(?:[€£$][ \t]*)?\b(\d{1,3})[.,]-/g)) {
    if (!overlaps(m.index!, m.index! + m[0].length)) add(Number(m[1]));
  }
  for (const line of lower.split('\n')) {
    const m = line.trim().match(/^[€£$]?[ \t]*(\d{1,3})[ \t]+(\d{2})[ \t]*[€£$]?$/);
    if (m) add(Number(`${m[1]}.${m[2]}`));
  }
  return { prices, quantities, unitPrices, deals, currency: currency === 'eur' ? '€' : currency, name: guessName(raw) };
}

// The first mostly-letters line is usually the product name.
export function guessName(raw: string): string | undefined {
  for (const line of raw.split('\n')) {
    const t = line.replace(/[^\p{L}\p{N}&'’ .,-]/gu, ' ').replace(/\s+/g, ' ').trim();
    const letters = (t.match(/\p{L}/gu) ?? []).length;
    if (letters >= 4 && letters / t.replace(/ /g, '').length > 0.7) return t.slice(0, 40);
  }
  return undefined;
}

export function effectivePrice(item: Pick<Item, 'price' | 'deal'>): number | null {
  if (item.price == null) return null;
  const d = item.deal;
  switch (d.kind) {
    case 'none':
      return item.price;
    case 'buyPay':
      return (item.price * d.pay) / d.buy;
    case 'bundle':
      return d.price / d.qty;
    case 'percent':
      return item.price * (1 - d.off / 100);
  }
}

export function baseAmount(item: Pick<Item, 'count' | 'amount' | 'unit'>): number | null {
  if (!item.amount || item.amount <= 0) return null;
  return Math.max(1, item.count) * item.amount * TO_BASE[item.unit];
}

export interface UnitPrice {
  value: number;
  regular: number;
  base: Base;
}

export function unitPrice(item: Item): UnitPrice | null {
  const amt = baseAmount(item);
  const eff = effectivePrice(item);
  if (amt == null || eff == null || item.price == null) return null;
  return { value: eff / amt, regular: item.price / amt, base: BASE_OF[item.unit] };
}

export interface Ranked {
  item: Item;
  up: UnitPrice | null;
  /** 0.23 = 23% more expensive per unit than the cheapest in its group. */
  moreThanBest?: number;
  best?: boolean;
}

// Groups by what can be compared (weight, volume, count) and ranks each group by unit price.
export function rank(items: Item[]): { base: Base | null; rows: Ranked[] }[] {
  const groups = new Map<Base | null, Ranked[]>();
  for (const item of items) {
    const up = unitPrice(item);
    const key = up?.base ?? null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({ item, up });
  }
  const out = [...groups.entries()].map(([base, rows]) => {
    rows.sort((a, b) => (a.up?.value ?? Infinity) - (b.up?.value ?? Infinity));
    const best = rows[0]?.up?.value;
    const priced = rows.filter((r) => r.up).length;
    if (best != null && priced > 1) {
      rows.forEach((r) => {
        if (r.up) {
          r.moreThanBest = r.up.value / best - 1;
          r.best = r.up.value <= best * 1.0001;
        }
      });
    }
    return { base, rows };
  });
  return out.sort((a, b) => (a.base == null ? 1 : 0) - (b.base == null ? 1 : 0) || b.rows.length - a.rows.length);
}

export function dealLabel(d: Deal, sym: string): string {
  switch (d.kind) {
    case 'none':
      return '';
    case 'buyPay':
      return d.pay === 1.5 && d.buy === 2 ? '2nd half price' : `${d.buy} for ${d.pay}`;
    case 'bundle':
      return `${d.qty} for ${sym}${d.price.toFixed(2)}`;
    case 'percent':
      return `−${d.off}%`;
  }
}

export function dealMinQty(d: Deal): number {
  return d.kind === 'buyPay' ? d.buy : d.kind === 'bundle' ? d.qty : 1;
}
