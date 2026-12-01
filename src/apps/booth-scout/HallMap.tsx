import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { BOOTHS, ENTRANCES, HALL, MARKINGS } from './data';
import type { Pt } from './route';

export interface BoothLook {
  fill?: string;
  /** 0..1 */
  strength?: number;
  visited?: boolean;
  must?: boolean;
  dim?: boolean;
  label?: string;
}

export interface MapMarker {
  boothId: number;
  at: Pt;
  n: number;
  done?: boolean;
  next?: boolean;
}

export interface HallMapHandle {
  focus: (p: Pt, zoom?: number) => void;
  fitAll: () => void;
}

interface Props {
  looks: Map<number, BoothLook>;
  selected?: number;
  route?: Pt[][];
  markers?: MapMarker[];
  me?: Pt | null;
  onSelect: (boothId: number | null) => void;
  handle?: Ref<HallMapHandle>;
}

const BOUNDS = { x: 6, y: 4, w: 96, h: 112 };
const MIN_S = 2;
const MAX_S = 90;

interface View {
  s: number;
  tx: number;
  ty: number;
}

export function HallMap({ looks, selected, route, markers, me, onSelect, handle }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const layer = useRef<SVGGElement>(null);
  const [view, setView] = useState<View>({ s: 6, tx: 0, ty: 0 });
  const live = useRef<View>(view);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; startDist?: number; startS?: number; anchor?: Pt; last?: { x: number; y: number }; downAt: number } | null>(null);
  const commitTimer = useRef(0);

  const apply = (v: View, commit = false) => {
    const w = wrap.current;
    if (w) {
      // Keep at least part of the hall on screen.
      const minTx = w.clientWidth - (BOUNDS.x + BOUNDS.w) * v.s - w.clientWidth * 0.5;
      const maxTx = -BOUNDS.x * v.s + w.clientWidth * 0.5;
      const minTy = w.clientHeight - (BOUNDS.y + BOUNDS.h) * v.s - w.clientHeight * 0.5;
      const maxTy = -BOUNDS.y * v.s + w.clientHeight * 0.5;
      v = { s: v.s, tx: Math.min(maxTx, Math.max(minTx, v.tx)), ty: Math.min(maxTy, Math.max(minTy, v.ty)) };
    }
    live.current = v;
    layer.current?.setAttribute('transform', `translate(${v.tx} ${v.ty}) scale(${v.s})`);
    window.clearTimeout(commitTimer.current);
    if (commit) setView(v);
    else commitTimer.current = window.setTimeout(() => setView(live.current), 120);
  };

  const fitAll = useCallback(() => {
    const w = wrap.current;
    if (!w || !w.clientWidth) return;
    const s = Math.min(w.clientWidth / BOUNDS.w, w.clientHeight / BOUNDS.h);
    apply({ s, tx: (w.clientWidth - BOUNDS.w * s) / 2 - BOUNDS.x * s, ty: (w.clientHeight - BOUNDS.h * s) / 2 - BOUNDS.y * s }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const focus = useCallback((p: Pt, zoom?: number) => {
    const w = wrap.current;
    if (!w) return;
    const s = Math.max(live.current.s, zoom ?? 14);
    apply({ s, tx: w.clientWidth / 2 - p.x * s, ty: w.clientHeight * 0.4 - p.y * s }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(handle, () => ({ focus, fitAll }), [focus, fitAll]);
  useLayoutEffect(() => fitAll(), [fitAll]);
  useEffect(() => {
    const w = wrap.current;
    if (!w) return;
    const ro = new ResizeObserver(() => apply(live.current, true));
    ro.observe(w);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toWorld = (cx: number, cy: number): Pt => {
    const r = wrap.current!.getBoundingClientRect();
    const v = live.current;
    return { x: (cx - r.left - v.tx) / v.s, y: (cy - r.top - v.ty) / v.s };
  };
  const zoomAt = (cx: number, cy: number, s: number) => {
    const r = wrap.current!.getBoundingClientRect();
    const p = toWorld(cx, cy);
    const ns = Math.min(MAX_S, Math.max(MIN_S, s));
    apply({ s: ns, tx: cx - r.left - p.x * ns, ty: cy - r.top - p.y * ns });
  };

  const onDown = (e: React.PointerEvent) => {
    try {
      wrap.current?.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already released */
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 1) gesture.current = { moved: 0, last: pts[0], downAt: Date.now() };
    else if (pts.length === 2 && gesture.current) {
      const [a, b] = pts;
      gesture.current.startDist = Math.hypot(a.x - b.x, a.y - b.y);
      gesture.current.startS = live.current.s;
      gesture.current.anchor = toWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
      gesture.current.moved += 10;
    }
  };
  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const g = gesture.current;
    if (pts.length >= 2 && g.startDist && g.startS && g.anchor) {
      const [a, b] = pts;
      const s = Math.min(MAX_S, Math.max(MIN_S, (g.startS * Math.hypot(a.x - b.x, a.y - b.y)) / g.startDist));
      const r = wrap.current!.getBoundingClientRect();
      const mx = (a.x + b.x) / 2 - r.left;
      const my = (a.y + b.y) / 2 - r.top;
      apply({ s, tx: mx - g.anchor.x * s, ty: my - g.anchor.y * s });
    } else if (pts.length === 1 && g.last) {
      const dx = e.clientX - g.last.x;
      const dy = e.clientY - g.last.y;
      g.moved += Math.abs(dx) + Math.abs(dy);
      g.last = { x: e.clientX, y: e.clientY };
      const v = live.current;
      apply({ s: v.s, tx: v.tx + dx, ty: v.ty + dy });
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 1 && g) {
      g.last = [...pointers.current.values()][0];
      g.startDist = undefined;
      return;
    }
    if (pointers.current.size === 0) {
      if (g && g.moved < 8 && Date.now() - g.downAt < 600) {
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-booth]');
        onSelect(el ? Number(el.getAttribute('data-booth')) : null);
      }
      gesture.current = null;
      apply(live.current, true);
    }
  };

  const s = view.s;
  const showLabels = s >= 9;
  const showNames = s >= 22;

  return (
    <div
      ref={wrap}
      className="hall"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={(e) => zoomAt(e.clientX, e.clientY, live.current.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2))}
      onDoubleClick={(e) => zoomAt(e.clientX, e.clientY, live.current.s * 1.8)}
    >
      <svg className="hall-svg" role="img" aria-label="Exhibit hall map">
        <g ref={layer} transform={`translate(${view.tx} ${view.ty}) scale(${view.s})`}>
          <image href={HALL.url} x={HALL.x} y={HALL.y} width={HALL.w} height={HALL.h} className="hall-outline" preserveAspectRatio="none" />
          {MARKINGS.filter((m) => m.kind === 'solid').map((m) => (
            <g key={m.name} className="pavilion">
              <rect x={m.x} y={m.y} width={m.w} height={m.h} rx={0.4} />
              {s >= 5 && (
                <text x={m.x + m.w / 2} y={m.y - 0.3} fontSize={Math.min(1.4, 14 / s)}>
                  {m.name}
                </text>
              )}
            </g>
          ))}
          {BOOTHS.map((b) => {
            const l = looks.get(b.id);
            return (
              <g key={b.id} data-booth={b.id} className={`booth${l?.dim ? ' dim' : ''}${l?.visited ? ' visited' : ''}${l?.must ? ' must' : ''}${selected === b.id ? ' sel' : ''}`}>
                <rect x={b.x} y={b.y} width={b.w} height={b.h} style={l?.fill ? { fill: l.fill, fillOpacity: l.strength ?? 1 } : undefined} />
                {showLabels && (
                  <text x={b.x + b.w / 2} y={b.y + Math.min(b.h, 1) * 0.42} fontSize={Math.min(0.32, 4 / s)} className="blabel">
                    {b.label}
                  </text>
                )}
                {showNames && l?.label && b.w * s > 34 && (
                  <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 0.2} fontSize={Math.min(0.3, b.w / Math.max(6, l.label.length) * 1.6)} className="bname">
                    {l.label.length > 26 ? `${l.label.slice(0, 25)}…` : l.label}
                  </text>
                )}
                {l?.visited && (
                  <text x={b.x + b.w - 0.08} y={b.y + 0.42} fontSize={0.42} className="bcheck">
                    ✓
                  </text>
                )}
              </g>
            );
          })}
          {route?.map((pts, i) => (
            <polyline key={i} points={pts.map((p) => `${p.x},${p.y}`).join(' ')} className={`route r${i % 2}`} strokeWidth={Math.max(0.12, 3 / s)} />
          ))}
          {ENTRANCES.map((e) => (
            <g key={e.id} className="entrance">
              <circle cx={e.x} cy={e.y} r={Math.max(0.35, 5 / s)} />
              {s >= 4 && (
                <text x={e.x} y={e.y + Math.max(0.9, 13 / s)} fontSize={Math.max(0.6, 10 / s)}>
                  {e.name}
                </text>
              )}
            </g>
          ))}
          {markers?.map((m) => {
            const r = Math.max(0.42, 9 / s);
            return (
              <g key={m.boothId} className={`stop${m.done ? ' done' : ''}${m.next ? ' next' : ''}`} data-booth={m.boothId}>
                <circle cx={m.at.x} cy={m.at.y} r={r} />
                <text x={m.at.x} y={m.at.y + r * 0.36} fontSize={r * 1.05}>
                  {m.done ? '✓' : m.n}
                </text>
              </g>
            );
          })}
          {me && (
            <g className="me">
              <circle cx={me.x} cy={me.y} r={Math.max(0.5, 10 / s)} />
              <circle cx={me.x} cy={me.y} r={Math.max(0.25, 5 / s)} className="dot" />
            </g>
          )}
        </g>
      </svg>
      <div className="hall-zoom">
        <button className="icon-btn" aria-label="Zoom in" onPointerDown={(e) => e.stopPropagation()} onClick={() => {
          const r = wrap.current!.getBoundingClientRect();
          zoomAt(r.left + r.width / 2, r.top + r.height / 2, live.current.s * 1.6);
        }}>
          ＋
        </button>
        <button className="icon-btn" aria-label="Zoom out" onPointerDown={(e) => e.stopPropagation()} onClick={() => {
          const r = wrap.current!.getBoundingClientRect();
          zoomAt(r.left + r.width / 2, r.top + r.height / 2, live.current.s / 1.6);
        }}>
          －
        </button>
        <button className="icon-btn" aria-label="Show whole hall" onPointerDown={(e) => e.stopPropagation()} onClick={fitAll}>
          ⤢
        </button>
      </div>
    </div>
  );
}
