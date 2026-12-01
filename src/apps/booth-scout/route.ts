import { BOOTH_BY_ID, BOOTHS, FEET_PER_UNIT, type Booth } from './data';

export interface Pt {
  x: number;
  y: number;
}

const RES = 0.25;
const PAD = 0.08;
/** Hall walls (map units), traced from the official outline: an L-shaped hall with entrances on the south wall. */
const HALL_POLY: Pt[] = [
  { x: 7.3, y: 54.9 },
  { x: 62.5, y: 54.9 },
  { x: 62.5, y: 6.9 },
  { x: 100, y: 6.9 },
  { x: 100, y: 113.9 },
  { x: 7.3, y: 113.9 },
];

function inPoly(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export interface Grid {
  x0: number;
  y0: number;
  cols: number;
  rows: number;
  /** 1 = walkable. */
  open: Uint8Array;
}

export function buildGrid(booths: Booth[] = BOOTHS, poly: Pt[] = HALL_POLY): Grid {
  const x0 = Math.min(...poly.map((p) => p.x));
  const y0 = Math.min(...poly.map((p) => p.y));
  const cols = Math.ceil((Math.max(...poly.map((p) => p.x)) - x0) / RES) + 1;
  const rows = Math.ceil((Math.max(...poly.map((p) => p.y)) - y0) / RES) + 1;
  const open = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) open[r * cols + c] = inPoly({ x: x0 + c * RES, y: y0 + r * RES }, poly) ? 1 : 0;
  for (const b of booths) {
    // Only cells whose centre lies inside the (slightly padded) booth are blocked, so 10 ft aisles stay open.
    const c1 = Math.max(0, Math.ceil((b.x - PAD - x0) / RES));
    const c2 = Math.min(cols - 1, Math.floor((b.x + b.w + PAD - x0) / RES));
    const r1 = Math.max(0, Math.ceil((b.y - PAD - y0) / RES));
    const r2 = Math.min(rows - 1, Math.floor((b.y + b.h + PAD - y0) / RES));
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) open[r * cols + c] = 0;
  }
  return { x0, y0, cols, rows, open };
}

let shared: Grid | null = null;
export const grid = () => (shared ??= buildGrid());

const cellOf = (g: Grid, p: Pt) => ({ c: Math.round((p.x - g.x0) / RES), r: Math.round((p.y - g.y0) / RES) });
const ptOf = (g: Grid, i: number): Pt => ({ x: g.x0 + (i % g.cols) * RES, y: g.y0 + Math.floor(i / g.cols) * RES });

/** Nearest walkable cell to a point (searching outward in rings). */
export function nearestOpen(g: Grid, p: Pt): number {
  const { c, r } = cellOf(g, p);
  for (let d = 0; d < 60; d++) {
    let best = -1;
    let bestD = Infinity;
    for (let dr = -d; dr <= d; dr++) {
      for (let dc = -d; dc <= d; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= g.rows || cc >= g.cols || !g.open[rr * g.cols + cc]) continue;
        const dist = dr * dr + dc * dc;
        if (dist < bestD) {
          bestD = dist;
          best = rr * g.cols + cc;
        }
      }
    }
    if (best >= 0) return best;
  }
  return Math.max(0, Math.min(g.cols * g.rows - 1, r * g.cols + c));
}

/** Where you stand to visit a booth: the aisle spot closest to its centre. */
const doorCache = new Map<number, number>();
export function boothDoor(g: Grid, boothId: number): number {
  let d = doorCache.get(boothId);
  if (d == null) {
    const b = BOOTH_BY_ID.get(boothId)!;
    d = nearestOpen(g, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
    doorCache.set(boothId, d);
  }
  return d;
}
export const doorPoint = (boothId: number): Pt => ptOf(grid(), boothDoor(grid(), boothId));

class Heap {
  private items: number[] = [];
  private pri: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, p: number) {
    const a = this.items;
    const q = this.pri;
    a.push(item);
    q.push(p);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (q[parent] <= q[i]) break;
      [a[i], a[parent]] = [a[parent], a[i]];
      [q[i], q[parent]] = [q[parent], q[i]];
      i = parent;
    }
  }
  pop(): number {
    const a = this.items;
    const q = this.pri;
    const top = a[0];
    const lastA = a.pop()!;
    const lastQ = q.pop()!;
    if (a.length) {
      a[0] = lastA;
      q[0] = lastQ;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && q[l] < q[m]) m = l;
        if (r < a.length && q[r] < q[m]) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        [q[i], q[m]] = [q[m], q[i]];
        i = m;
      }
    }
    return top;
  }
}

const DIRS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** A* shortest walk between two cells; returns cell indices (empty if unreachable). */
export function astar(g: Grid, from: number, to: number): number[] {
  if (from === to) return [from];
  const n = g.cols * g.rows;
  const gScore = new Float32Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const tc = to % g.cols;
  const tr = Math.floor(to / g.cols);
  const h = (i: number) => {
    const dc = Math.abs((i % g.cols) - tc);
    const dr = Math.abs(Math.floor(i / g.cols) - tr);
    return Math.max(dc, dr) + (Math.SQRT2 - 1) * Math.min(dc, dr);
  };
  const heap = new Heap();
  gScore[from] = 0;
  heap.push(from, h(from));
  while (heap.size) {
    const cur = heap.pop();
    if (cur === to) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const c = cur % g.cols;
    const r = Math.floor(cur / g.cols);
    for (const [dc, dr, cost] of DIRS) {
      const cc = c + dc;
      const rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= g.cols || rr >= g.rows) continue;
      const ni = rr * g.cols + cc;
      if (!g.open[ni]) continue;
      // No squeezing diagonally between two booth corners.
      if (dc && dr && (!g.open[r * g.cols + cc] || !g.open[rr * g.cols + c])) continue;
      const ng = gScore[cur] + cost;
      if (ng < gScore[ni]) {
        gScore[ni] = ng;
        came[ni] = cur;
        heap.push(ni, ng + h(ni));
      }
    }
  }
  if (came[to] < 0) return [];
  const path = [to];
  for (let i = to; i !== from; i = came[i]) path.push(came[i]);
  return path.reverse();
}

function lineOpen(g: Grid, a: number, b: number): boolean {
  let c0 = a % g.cols;
  let r0 = Math.floor(a / g.cols);
  const c1 = b % g.cols;
  const r1 = Math.floor(b / g.cols);
  const dc = Math.abs(c1 - c0);
  const dr = -Math.abs(r1 - r0);
  const sc = c0 < c1 ? 1 : -1;
  const sr = r0 < r1 ? 1 : -1;
  let err = dc + dr;
  for (;;) {
    if (!g.open[r0 * g.cols + c0]) return false;
    if (c0 === c1 && r0 === r1) return true;
    const e2 = 2 * err;
    if (e2 >= dr) {
      err += dr;
      c0 += sc;
    }
    if (e2 <= dc) {
      err += dc;
      r0 += sr;
    }
  }
}

/** Removes zig-zags: keeps only the corners needed to stay in the aisles. */
function smooth(g: Grid, path: number[]): number[] {
  if (path.length < 3) return path;
  const out = [path[0]];
  let anchor = 0;
  for (let i = 2; i < path.length; i++) {
    if (!lineOpen(g, path[anchor], path[i])) {
      out.push(path[i - 1]);
      anchor = i - 1;
    }
  }
  out.push(path[path.length - 1]);
  return out;
}

export interface Leg {
  points: Pt[];
  /** Length in map units. */
  length: number;
}

const legCache = new Map<string, Leg>();
export function walk(from: number, to: number): Leg {
  const key = `${from}>${to}`;
  const hit = legCache.get(key);
  if (hit) return hit;
  const g = grid();
  const cells = smooth(g, astar(g, from, to));
  const points = cells.map((i) => ptOf(g, i));
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  const leg = { points, length };
  legCache.set(key, leg);
  return leg;
}

/** Aisle distances are close to Manhattan distance between booth doors; cheap enough for ordering. */
const approx = (a: Pt, b: Pt) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Visiting order from a start point: nearest neighbour, then 2-opt improvement (open path). */
export function orderStops(start: Pt, stops: number[]): number[] {
  if (stops.length < 2) return [...stops];
  const pts = new Map(stops.map((id) => [id, doorPoint(id)]));
  const left = new Set(stops);
  const order: number[] = [];
  let cur = start;
  while (left.size) {
    let best = -1;
    let bestD = Infinity;
    for (const id of left) {
      const d = approx(cur, pts.get(id)!);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    order.push(best);
    left.delete(best);
    cur = pts.get(best)!;
  }
  const at = (i: number) => (i < 0 ? start : pts.get(order[i])!);
  for (let improved = true, guard = 0; improved && guard < 50; guard++) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let k = i + 1; k < order.length; k++) {
        const before = approx(at(i - 1), at(i)) + (k + 1 < order.length ? approx(at(k), at(k + 1)) : 0);
        const after = approx(at(i - 1), at(k)) + (k + 1 < order.length ? approx(at(i), at(k + 1)) : 0);
        if (after < before - 1e-6) {
          order.splice(i, k - i + 1, ...order.slice(i, k + 1).reverse());
          improved = true;
        }
      }
    }
  }
  return order;
}

export interface Route {
  legs: Leg[];
  /** Feet. */
  distance: number;
}

export function routeThrough(start: Pt, stops: number[]): Route {
  const g = grid();
  let from = nearestOpen(g, start);
  const legs: Leg[] = [];
  for (const id of stops) {
    const to = boothDoor(g, id);
    legs.push(walk(from, to));
    from = to;
  }
  return { legs, distance: legs.reduce((a, l) => a + l.length, 0) * FEET_PER_UNIT };
}

/** Crowded show-floor walking pace. */
export const FEET_PER_MINUTE = 200;
