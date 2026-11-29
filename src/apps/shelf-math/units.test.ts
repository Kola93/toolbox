import { describe, expect, it } from 'vitest';
import { parseLabel, rank, unitPrice, type Item } from './units';

const item = (over: Partial<Item>): Item => ({ id: over.name ?? 'x', name: 'x', price: null, count: 1, amount: null, unit: 'g', deal: { kind: 'none' }, ...over });

describe('label parsing', () => {
  it('separates the shelf price from the printed unit price and size', () => {
    const g = parseLabel('Pasta Fusilli\n500 g\n€ 1,49\n€ 2,98/kg');
    expect(g.prices).toEqual([1.49]);
    expect(g.quantities.map((q) => [q.count, q.amount, q.unit])).toEqual([[1, 500, 'g']]);
    expect(g.unitPrices).toMatchObject([{ value: 2.98, base: 'kg' }]);
    expect(g.currency).toBe('€');
    expect(g.name).toBe('Pasta Fusilli');
  });

  it('reads multipacks, per-100 unit prices, split cents and offers', () => {
    const g = parseLabel('Cola 6 x 330 ml\n4 49\nper 100 ml 0,23\n2 voor 7,50');
    expect(g.quantities[0]).toMatchObject({ count: 6, amount: 330, unit: 'ml' });
    expect(g.prices).toContain(4.49);
    expect(g.unitPrices[0].base).toBe('l');
    expect(g.unitPrices[0].value).toBeCloseTo(2.3, 6);
    expect(g.deals[0].deal).toEqual({ kind: 'bundle', qty: 2, price: 7.5 });
    expect(parseLabel('3 for 2').deals[0].deal).toEqual({ kind: 'buyPay', buy: 3, pay: 2 });
    expect(parseLabel('1+1 gratis').deals[0].deal).toEqual({ kind: 'buyPay', buy: 2, pay: 1 });
    expect(parseLabel('2e halve prijs').deals[0].deal).toEqual({ kind: 'buyPay', buy: 2, pay: 1.5 });
    expect(parseLabel('-25% korting').deals[0].deal).toEqual({ kind: 'percent', off: 25 });
  });
});

describe('unit prices', () => {
  it('normalises units, applies offers and ranks within comparable groups', () => {
    const big = item({ name: 'big', price: 3.0, amount: 1, unit: 'kg' });
    const small = item({ name: 'small', price: 1.75, amount: 500, unit: 'g', deal: { kind: 'buyPay', buy: 3, pay: 2 } });
    const multipack = item({ name: 'cans', price: 4.5, count: 6, amount: 33, unit: 'cl' });
    const eggs = item({ name: 'eggs', price: 2.4, amount: 12, unit: 'pcs' });
    expect(unitPrice(small)).toMatchObject({ base: 'kg', regular: 3.5 });
    expect(unitPrice(small)!.value).toBeCloseTo(2.3333, 3);
    expect(unitPrice(multipack)!.value).toBeCloseTo(2.2727, 3);
    expect(unitPrice(eggs)!.base).toBe('pcs');
    expect(unitPrice(eggs)!.value).toBeCloseTo(0.2, 6);

    const groups = rank([big, small, item({ name: 'unknown', price: 2 }), multipack]);
    const kg = groups.find((g) => g.base === 'kg')!;
    expect(kg.rows.map((r) => r.item.name)).toEqual(['small', 'big']);
    expect(kg.rows[0].best).toBe(true);
    expect(kg.rows[1].moreThanBest).toBeCloseTo(3 / 2.3333 - 1, 3);
    expect(groups.at(-1)!.base).toBeNull();
  });
});
