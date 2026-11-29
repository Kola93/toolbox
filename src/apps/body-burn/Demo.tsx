import { useEffect, useMemo, useState } from 'react';
import { DEMOS } from './demos';
import { BY_ID } from './exercises';
import { prepare, type Prepared, type Skeleton } from './figure';

const cache = new Map<string, Prepared>();
function prepared(id: string): Prepared | null {
  const spec = DEMOS[id];
  if (!spec) return null;
  if (!cache.has(id)) cache.set(id, prepare(spec));
  return cache.get(id)!;
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const line = (...pts: [number, number][]) => pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');

function Figure({ s, front, wallX }: { s: Skeleton; front: boolean; wallX?: number }) {
  return (
    <>
      {wallX != null && <rect x={wallX} y={-150} width={6} height={150} className="fig-wall" />}
      <ellipse cx={s.hip[0]} cy={2} rx={front ? 26 : 34} ry={3} className="fig-shadow" />
      <g className={front ? 'fig-front' : 'fig-far'}>
        <polyline points={line(s.shF, s.elbowF, s.handF)} />
        <polyline points={line(s.hipF, s.kneeF, s.footF, s.toeF)} />
      </g>
      <g className="fig-near">
        {front && <polyline points={line(s.hipN, s.hipF)} />}
        <polyline points={line(s.hip, s.sh)} className="fig-torso" />
        {front && <polyline points={line(s.shN, s.shF)} />}
        <polyline points={line(s.hipN, s.kneeN, s.footN, s.toeN)} />
        <polyline points={line(s.shN, s.elbowN, s.handN)} />
        <circle cx={s.head[0]} cy={s.head[1]} r={9} className="fig-head" />
      </g>
    </>
  );
}

interface Props {
  id: string;
  /** Animate (default) or show the still thumbnail pose. */
  play?: boolean;
  speed?: number;
  className?: string;
  label?: boolean;
}

/** Looping stick-figure demonstration of an exercise. */
export function Demo({ id, play = true, speed = 1, className = '', label = true }: Props) {
  const p = useMemo(() => prepared(id), [id]);
  const animate = play && !reducedMotion() && !!p && p.spec.frames.length > 1;
  const [ms, setMs] = useState(0);

  useEffect(() => {
    if (!animate) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setMs((m) => m + (now - last) * speed);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate, speed, id]);

  if (!p) return <span className={`fig fig-emoji ${className}`}>{BY_ID[id]?.icon}</span>;
  const s = animate ? p.at(ms) : p.frame(p.spec.thumb ?? (p.spec.frames.length > 1 ? 1 : 0));
  return (
    <svg
      className={`fig ${className}`}
      viewBox={p.viewBox}
      role={label ? 'img' : undefined}
      aria-hidden={label ? undefined : true}
      aria-label={label ? `Animated demonstration of ${BY_ID[id]?.name ?? id}` : undefined}
      preserveAspectRatio="xMidYMax meet"
    >
      <line x1={-400} x2={400} y1={0} y2={0} className="fig-floor" />
      <Figure s={s} front={p.spec.view === 'front'} wallX={p.wallX} />
    </svg>
  );
}
