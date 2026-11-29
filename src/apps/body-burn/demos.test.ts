import { describe, expect, it } from 'vitest';
import { DEMOS } from './demos';
import { EXERCISES } from './exercises';
import { LEN, prepare } from './figure';

describe('exercise demonstrations', () => {
  it('exist for every exercise and stay on the floor within a sensible frame', () => {
    for (const e of EXERCISES) {
      const spec = DEMOS[e.id];
      expect(spec, e.id).toBeDefined();
      const p = prepare(spec);
      for (let ms = 0; ms <= p.cycle; ms += 50) {
        const s = p.at(ms);
        const pts = Object.values(s);
        const ys = [...pts.map((q) => q[1]), s.head[1] + LEN.head];
        expect(pts.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])), e.id).toBe(true);
        // Something always touches the floor (y = 0) unless the pose is a jump.
        expect(Math.max(...ys), e.id).toBeGreaterThan(-30);
        expect(Math.max(...ys), e.id).toBeLessThanOrEqual(0.001);
      }
      const [, , w, h] = p.viewBox.split(' ').map(Number);
      expect(w, e.id).toBeLessThan(260);
      expect(h, e.id).toBeLessThan(220);
    }
    expect(Object.keys(DEMOS).sort()).toEqual(EXERCISES.map((e) => e.id).sort());
  });
});
