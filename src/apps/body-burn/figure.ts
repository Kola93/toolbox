/** [upper segment, lower segment] absolute angles in degrees: 0 = straight down, 90 = forward (or outward in front view), 180 = straight up. */
export type Limb = [number, number];

export interface Pose {
  /** Torso angle from the hip: 0 = upright, 90 = leaning forward horizontally, -90 = lying back. */
  t: number;
  aN: Limb;
  aF: Limb;
  lN: Limb;
  lF: Limb;
  /** Horizontal hip shift. */
  x?: number;
  /** Height above the floor (jumps). */
  air?: number;
  /** Head tilt relative to the torso. */
  head?: number;
  /** 0 = flat foot, 1 = on the toes. */
  toe?: number;
}

export interface DemoSpec {
  view: 'side' | 'front';
  /** Body part that stays planted while the rest moves. */
  anchor?: 'foot' | 'hand' | 'knee' | 'none';
  wall?: 'front' | 'back';
  /** Key poses, each with the time in ms to move to the next one. */
  frames: [Pose, number][];
  /** Frame used for still thumbnails. */
  thumb?: number;
}

type Pt = [number, number];

export interface Skeleton {
  hip: Pt;
  hipN: Pt;
  hipF: Pt;
  sh: Pt;
  shN: Pt;
  shF: Pt;
  head: Pt;
  elbowN: Pt;
  handN: Pt;
  elbowF: Pt;
  handF: Pt;
  kneeN: Pt;
  footN: Pt;
  toeN: Pt;
  kneeF: Pt;
  footF: Pt;
  toeF: Pt;
}

export const LEN = { torso: 46, neck: 13, head: 9, upperArm: 26, forearm: 24, thigh: 32, shin: 32, foot: 9 };

const rad = (d: number) => (d * Math.PI) / 180;
const seg = (o: Pt, a: number, len: number, mirror: number): Pt => [o[0] + mirror * Math.sin(rad(a)) * len, o[1] + Math.cos(rad(a)) * len];

export function skeleton(p: Pose, view: 'side' | 'front'): Skeleton {
  const front = view === 'front';
  const hip: Pt = [p.x ?? 0, 0];
  const sh: Pt = [hip[0] + Math.sin(rad(p.t)) * LEN.torso, hip[1] - Math.cos(rad(p.t)) * LEN.torso];
  const ht = rad(p.t + (p.head ?? 0));
  const head: Pt = [sh[0] + Math.sin(ht) * LEN.neck, sh[1] - Math.cos(ht) * LEN.neck];
  // In front view, shoulders and hips are spread across the body, and the far side is mirrored.
  const perp: Pt = [Math.cos(rad(p.t)), Math.sin(rad(p.t))];
  const off = (o: Pt, d: number): Pt => (front ? [o[0] + perp[0] * d, o[1] + perp[1] * d] : o);
  const shN = off(sh, 12);
  const shF = off(sh, -12);
  const hipN = off(hip, 7);
  const hipF = off(hip, -7);
  const mF = front ? -1 : 1;
  const elbowN = seg(shN, p.aN[0], LEN.upperArm, 1);
  const handN = seg(elbowN, p.aN[1], LEN.forearm, 1);
  const elbowF = seg(shF, p.aF[0], LEN.upperArm, mF);
  const handF = seg(elbowF, p.aF[1], LEN.forearm, mF);
  const kneeN = seg(hipN, p.lN[0], LEN.thigh, 1);
  const footN = seg(kneeN, p.lN[1], LEN.shin, 1);
  const kneeF = seg(hipF, p.lF[0], LEN.thigh, mF);
  const footF = seg(kneeF, p.lF[1], LEN.shin, mF);
  // Side view: the foot points "forward" relative to the shin, tilting further down when on the toes.
  const toe = (foot: Pt, shinA: number, m: number): Pt => {
    if (front) return [foot[0] + m * 6, foot[1]];
    const a = rad(shinA + 90 + (p.toe ?? 0) * 55);
    return [foot[0] + Math.sin(a) * LEN.foot, foot[1] + Math.cos(a) * LEN.foot];
  };
  return {
    hip,
    hipN,
    hipF,
    sh,
    shN,
    shF,
    head,
    elbowN,
    handN,
    elbowF,
    handF,
    kneeN,
    footN,
    toeN: toe(footN, p.lN[1], 1),
    kneeF,
    footF,
    toeF: toe(footF, p.lF[1], -1),
  };
}

function lowest(s: Skeleton): number {
  return Math.max(s.head[1] + LEN.head, s.hip[1], s.sh[1], s.elbowN[1], s.handN[1], s.elbowF[1], s.handF[1], s.kneeN[1], s.kneeF[1], s.footN[1], s.footF[1], s.toeN[1], s.toeF[1]);
}

function anchorX(s: Skeleton, a: DemoSpec['anchor']): number | null {
  switch (a ?? 'foot') {
    case 'foot':
      return (s.footN[0] + s.footF[0]) / 2;
    case 'hand':
      return (s.handN[0] + s.handF[0]) / 2;
    case 'knee':
      return (s.kneeN[0] + s.kneeF[0]) / 2;
    default:
      return null;
  }
}

function move(s: Skeleton, dx: number, dy: number): Skeleton {
  const out = {} as Skeleton;
  for (const k of Object.keys(s) as (keyof Skeleton)[]) out[k] = [s[k][0] + dx, s[k][1] + dy];
  return out;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpLimb = (a: Limb, b: Limb, k: number): Limb => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

export function blend(a: Pose, b: Pose, k: number): Pose {
  return {
    t: lerp(a.t, b.t, k),
    aN: lerpLimb(a.aN, b.aN, k),
    aF: lerpLimb(a.aF, b.aF, k),
    lN: lerpLimb(a.lN, b.lN, k),
    lF: lerpLimb(a.lF, b.lF, k),
    x: lerp(a.x ?? 0, b.x ?? 0, k),
    air: lerp(a.air ?? 0, b.air ?? 0, k),
    head: lerp(a.head ?? 0, b.head ?? 0, k),
    toe: lerp(a.toe ?? 0, b.toe ?? 0, k),
  };
}

export interface Prepared {
  spec: DemoSpec;
  cycle: number;
  viewBox: string;
  wallX?: number;
  /** Skeleton at a time in ms, standing on the floor (y = 0). */
  at: (ms: number) => Skeleton;
  frame: (i: number) => Skeleton;
}

export function prepare(spec: DemoSpec): Prepared {
  const ax0 = anchorX(skeleton(spec.frames[0][0], spec.view), spec.anchor);
  const place = (p: Pose): Skeleton => {
    let s = skeleton(p, spec.view);
    const ax = anchorX(s, spec.anchor);
    const dx = ax0 != null && ax != null ? ax0 - ax : 0;
    s = move(s, dx, -lowest(s));
    return move(s, 0, -(p.air ?? 0));
  };
  const cycle = spec.frames.reduce((a, [, ms]) => a + ms, 0);
  const at = (ms: number): Skeleton => {
    if (spec.frames.length === 1) return place(spec.frames[0][0]);
    let t = ((ms % cycle) + cycle) % cycle;
    for (let i = 0; i < spec.frames.length; i++) {
      const [pose, dur] = spec.frames[i];
      if (t <= dur) {
        const next = spec.frames[(i + 1) % spec.frames.length][0];
        const k = t / dur;
        return place(blend(pose, next, k * k * (3 - 2 * k)));
      }
      t -= dur;
    }
    return place(spec.frames[0][0]);
  };
  // Frame the whole motion so the figure never leaves the picture.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = 0;
  for (let ms = 0; ms < Math.max(cycle, 1); ms += Math.max(20, cycle / 60)) {
    const s = at(ms);
    for (const p of Object.values(s)) {
      minX = Math.min(minX, p[0]);
      maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, p[1]);
    }
    minY = Math.min(minY, s.head[1] - LEN.head);
  }
  const f0 = at(0);
  const wallX = spec.wall === 'front' ? Math.max(f0.handN[0], f0.handF[0]) + 5 : spec.wall === 'back' ? Math.min(f0.sh[0], f0.hip[0]) - 7 : undefined;
  if (wallX != null) {
    minX = Math.min(minX, wallX - 4);
    maxX = Math.max(maxX, wallX + 4);
  }
  const w = Math.max(maxX - minX + 36, 150);
  const h = Math.max(-minY + 20, 150);
  const cx = (minX + maxX) / 2;
  return {
    spec,
    cycle,
    viewBox: `${(cx - w / 2).toFixed(1)} ${(-h + 8).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`,
    wallX,
    at,
    frame: (i) => place(spec.frames[Math.min(i, spec.frames.length - 1)][0]),
  };
}
