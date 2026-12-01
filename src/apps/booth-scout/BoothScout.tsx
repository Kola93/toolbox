import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { goBack, navigate } from '../../nav';
import { KEYS, useStore } from '../../storage';
import { useHashPath } from '../../useHashPath';
import { BoothSheet } from './BoothSheet';
import { boothTitle, BOOTH_BY_ID, BOOTHS, SHOW } from './data';
import { HallMap, type BoothLook, type HallMapHandle, type MapMarker } from './HallMap';
import { ListTab } from './ListTab';
import { NotesTab } from './NotesTab';
import {
  activeTopics,
  boothRelevance,
  candidates,
  dayWindow,
  DEFAULT_SETTINGS,
  normalizeSettings,
  generatePlan,
  reoptimize,
  showClock,
  startPoint,
  type BoothState,
  type Plan,
  type ScoutSettings,
  type States,
} from './plan';
import { PlanTab, shortDesc, TopicIcons } from './PlanTab';
import { doorPoint, FEET_PER_MINUTE, routeThrough, type Pt } from './route';
import { ALL_TOPICS, type TopicId } from './topics';
import './booth-scout.css';

const APP_BASE = '/app/booth-scout';
type Tab = 'map' | 'plan' | 'list' | 'notes';

function initialDay(): string {
  const now = showClock();
  const live = SHOW.days.find((d) => dayWindow(d, now).status !== 'past');
  return live?.key ?? SHOW.days[SHOW.days.length - 1].key;
}

interface Props {
  /** Runs as its own web page (no PocketDeck shell); routes live at the root of the hash. */
  standalone?: boolean;
}

export default function BoothScout({ standalone = false }: Props) {
  const BASE = standalone ? '' : APP_BASE;
  const [states, setStates] = useStore<States>(KEYS.scoutStates, {});
  const [plan, setPlan] = useStore<Plan | null>(KEYS.scoutPlan, null);
  const [storedSettings, setSettings] = useStore<ScoutSettings>(KEYS.scoutSettings, DEFAULT_SETTINGS);
  const [me, setMe] = useStore<number | null>(KEYS.scoutMe, null);
  const [day, setDay] = useStore<string>(KEYS.scoutDay, initialDay());
  const settings = useMemo(() => normalizeSettings(storedSettings), [storedSettings]);
  const [tab, setTab] = useState<Tab>(plan ? 'map' : 'plan');
  const [navTarget, setNavTarget] = useState<number | null>(null);
  const [hidden, setHidden] = useState<TopicId[]>([]);
  const [onlyMatches, setOnlyMatches] = useState(false);
  const mapRef = useRef<HallMapHandle>(null);

  const path = useHashPath();
  const sub = path.startsWith(BASE) ? path.slice(BASE.length) : '';
  const sheetId = sub.startsWith('/booth/') ? Number(sub.slice('/booth/'.length)) : null;

  const topics = useMemo(() => activeTopics(settings), [settings]);
  const rel = useMemo(() => new Map(BOOTHS.map((b) => [b.id, boothRelevance(b.id, topics)])), [topics]);
  const planned = useMemo(() => new Set(Object.values(plan?.days ?? {}).flat()), [plan]);
  const planDayOf = (id: number) => Object.entries(plan?.days ?? {}).find(([, v]) => v.includes(id))?.[0];

  const setBooth = useCallback(
    (id: number, patch: Partial<BoothState>) => {
      setStates((s) => {
        const next: BoothState = { ...s[id], ...patch };
        for (const k of Object.keys(next) as (keyof BoothState)[]) if (next[k] === undefined) delete next[k];
        const out = { ...s };
        if (Object.keys(next).length) out[id] = next;
        else delete out[id];
        return out;
      });
      if (patch.visited) setMe(id);
    },
    [setStates, setMe],
  );

  const dayInfo = SHOW.days.find((d) => d.key === day) ?? SHOW.days[0];
  const dayStops = plan?.days[day] ?? [];
  const isToday = dayWindow(dayInfo).status === 'today';
  const mePoint: Pt | null = me != null && BOOTH_BY_ID.has(me) ? doorPoint(me) : null;
  const dayStart = useCallback(
    (d: string, stops: number[]): Pt => {
      const info = SHOW.days.find((x) => x.key === d)!;
      return mePoint && dayWindow(info).status === 'today' ? mePoint : startPoint(settings, stops[0]);
    },
    [mePoint, settings],
  );

  const remaining = dayStops.filter((id) => !states[id]?.visited);
  const next = remaining[0];
  const routeStart = mePoint ?? startPoint(settings, remaining[0]);
  const route = useMemo(() => {
    if (navTarget != null) return routeThrough(mePoint ?? startPoint(settings, navTarget), [navTarget]);
    return remaining.length ? routeThrough(routeStart, remaining) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navTarget, remaining.join(','), routeStart.x, routeStart.y]);
  const nextLeg = useMemo(() => (next != null ? routeThrough(routeStart, [next]) : null), [next, routeStart.x, routeStart.y]);

  const markers: MapMarker[] = navTarget != null ? [{ boothId: navTarget, at: doorPoint(navTarget), n: 1, next: true }] : dayStops.map((id, i) => ({ boothId: id, at: doorPoint(id), n: i + 1, done: !!states[id]?.visited, next: id === next }));

  const looks = useMemo(() => {
    const m = new Map<number, BoothLook>();
    for (const b of BOOTHS) {
      const r = rel.get(b.id);
      const st = states[b.id];
      const shown = r?.matches.filter((x) => !hidden.includes(x.topic)) ?? [];
      const strong = shown.find((x) => x.level === 'strong');
      const top = strong ?? shown[0];
      const t = top ? topics.find((x) => x.id === top.topic) : undefined;
      m.set(b.id, {
        fill: st?.priority === 'skip' ? undefined : t?.color,
        strength: strong ? 0.85 : 0.3,
        visited: !!st?.visited,
        must: st?.priority === 'must',
        dim: st?.priority === 'skip' || (onlyMatches && !shown.length && !st?.priority && !planned.has(b.id)),
        label: boothTitle(b.id),
      });
    }
    return m;
  }, [rel, states, topics, hidden, onlyMatches, planned]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    const all = BOOTHS.map((b) => boothRelevance(b.id, ALL_TOPICS));
    for (const t of ALL_TOPICS) c[t.id] = all.filter((r) => r.matches.some((m) => m.topic === t.id && m.level === 'strong')).length;
    return c;
  }, []);

  const openBooth = (id: number) => navigate(`${BASE}/booth/${id}`);
  const showRoute = (focus?: Pt) => {
    setTab('map');
    requestAnimationFrame(() => (focus ? mapRef.current?.focus(focus, 10) : mapRef.current?.fitAll()));
  };

  const generate = (s: ScoutSettings) => {
    const p = generatePlan(states, s);
    setPlan(p);
    const first = s.days.find((d) => dayWindow(SHOW.days.find((x) => x.key === d)!).status !== 'past' && p.days[d]?.length) ?? s.days[0];
    if (first) setDay(first);
  };

  useEffect(() => {
    if (navTarget != null && states[navTarget]?.visited) setNavTarget(null);
  }, [navTarget, states]);

  const togglePlan = (id: number) => {
    const inDay = planDayOf(id);
    const base: Plan = plan ?? { days: {}, unscheduled: [], generatedAt: new Date().toISOString() };
    if (inDay) {
      setPlan({ ...base, days: { ...base.days, [inDay]: base.days[inDay].filter((x) => x !== id) } });
      setBooth(id, { added: undefined });
    } else {
      setPlan({ ...base, days: { ...base.days, [day]: [...(base.days[day] ?? []), id] }, unscheduled: base.unscheduled.filter((x) => x !== id) });
      setBooth(id, { added: true });
    }
  };

  const cand = useMemo(() => candidates(states, settings).length, [states, settings]);
  const nextFeet = nextLeg?.distance ?? 0;

  return (
    <div className="scout">
      <header className="bar">
        {!standalone && (
          <button className="icon-btn" aria-label="Back to PocketDeck" onClick={() => navigate('/')}>
            ←
          </button>
        )}
        <h1>🧭 Booth Scout</h1>
        <span className="chip static small">I/ITSEC 2026</span>
      </header>

      <main className="scout-main">
        <div className="map-tab" hidden={tab !== 'map'}>
          <HallMap looks={looks} selected={sheetId ?? undefined} route={route?.legs.map((l) => l.points)} markers={markers} me={mePoint} onSelect={(id) => id != null && openBooth(id)} handle={mapRef} />
          <div className="map-top">
            <div className="chips scroll">
              {SHOW.days.map((d) => (
                <button key={d.key} className={`chip small${day === d.key ? ' on' : ''}`} onClick={() => { setDay(d.key); setNavTarget(null); }}>
                  {d.label.split(' ')[0]} {plan?.days[d.key]?.length ? `· ${plan.days[d.key].filter((x) => !states[x]?.visited).length}` : ''}
                </button>
              ))}
            </div>
            <div className="chips scroll legend" aria-label="Topic colours; tap to hide or show">
              <button className={`chip small${onlyMatches ? ' on' : ''}`} aria-pressed={onlyMatches} onClick={() => setOnlyMatches(!onlyMatches)} title="Fade booths that match none of your topics">
                🎯 Matches only
              </button>
              {topics.map((t) => {
                const off = hidden.includes(t.id);
                return (
                  <button key={t.id} className={`chip small legend-chip${off ? ' off' : ''}`} aria-pressed={!off} onClick={() => setHidden(off ? hidden.filter((x) => x !== t.id) : [...hidden, t.id])}>
                    <span className="swatch" style={{ background: t.color }} /> {t.icon} {t.short}
                  </button>
                );
              })}
              <button className="chip small ghost" onClick={() => setTab('plan')} title="Choose topics, categories and custom searches">
                ＋ Topics
              </button>
            </div>
          </div>
          {navTarget != null ? (
            <div className="next-card">
              <div className="grow" onClick={() => openBooth(navTarget)}>
                <div className="small muted">Route to</div>
                <b>{boothTitle(navTarget)}</b>
                <div className="small">
                  Booth {BOOTH_BY_ID.get(navTarget)?.label} · {Math.round(route?.distance ?? 0)} ft · ~{Math.max(1, Math.round((route?.distance ?? 0) / FEET_PER_MINUTE))} min walk
                  {!mePoint && ' from the entrance'}
                </div>
              </div>
              <button className="btn" onClick={() => setNavTarget(null)}>
                ✕
              </button>
            </div>
          ) : next != null ? (
            <div className="next-card">
              <div className="grow" onClick={() => openBooth(next)}>
                <div className="small muted">
                  Next stop {dayStops.indexOf(next) + 1}/{dayStops.length} · {dayInfo.label.split(' ')[0]}
                  {!isToday && ' (preview)'}
                </div>
                <b>{boothTitle(next)}</b> <TopicIcons rel={rel.get(next)} topics={topics} />
                <div className="small">
                  Booth {BOOTH_BY_ID.get(next)?.label} · {Math.round(nextFeet)} ft · ~{Math.max(1, Math.round(nextFeet / FEET_PER_MINUTE))} min {mePoint ? 'from you' : 'from the entrance'}
                </div>
                <div className="small muted ellipsis">{shortDesc(next, 90)}</div>
              </div>
              <button className="btn primary" onClick={() => setBooth(next, { visited: new Date().toISOString() })} aria-label="Mark visited">
                ✓
              </button>
            </div>
          ) : (
            plan &&
            dayStops.length > 0 && (
              <div className="next-card">
                <div className="grow">🎉 All {dayStops.length} stops visited for {dayInfo.label}.</div>
              </div>
            )
          )}
          {!plan && (
            <div className="next-card">
              <div className="grow small">
                {cand} booths match your topics. <b>Build a plan</b> to get daily routes.
              </div>
              <button className="btn primary" onClick={() => setTab('plan')}>
                Plan
              </button>
            </div>
          )}
        </div>

        {tab === 'plan' && (
          <PlanTab
            plan={plan}
            setPlan={setPlan}
            settings={settings}
            setSettings={setSettings}
            states={states}
            setBooth={setBooth}
            rel={rel}
            topics={topics}
            day={day}
            setDay={setDay}
            dayStart={dayStart}
            onGenerate={generate}
            onReoptimize={() => plan && setPlan({ ...plan, days: { ...plan.days, [day]: reoptimize(dayStops, states, dayStart(day, dayStops)) } })}
            onOpen={openBooth}
            onShowMap={() => {
              setNavTarget(null);
              showRoute();
            }}
            candidateCounts={counts}
          />
        )}
        {tab === 'list' && <ListTab states={states} rel={rel} topics={topics} planned={planned} onOpen={openBooth} />}
        {tab === 'notes' && (
          <NotesTab
            standalone={standalone}
            states={states}
            rel={rel}
            topics={topics}
            onOpen={openBooth}
            onReset={() => {
              setStates({});
              setPlan(null);
              setMe(null);
            }}
          />
        )}
      </main>

      <nav className="scout-tabs" role="tablist">
        {(
          [
            ['map', '🗺️', 'Map'],
            ['plan', '📅', 'Plan'],
            ['list', '🔎', 'Exhibitors'],
            ['notes', '📝', 'Notes'],
          ] as [Tab, string, string][]
        ).map(([t, icon, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            <span aria-hidden>{icon}</span>
            {label}
          </button>
        ))}
      </nav>

      {sheetId != null && BOOTH_BY_ID.has(sheetId) && (
        <BoothSheet
          key={sheetId}
          boothId={sheetId}
          state={states[sheetId] ?? {}}
          relevance={rel.get(sheetId)!}
          topics={topics}
          planDay={planDayOf(sheetId)}
          onChange={(patch) => setBooth(sheetId, patch)}
          onTogglePlan={() => togglePlan(sheetId)}
          onNavigate={() => {
            setNavTarget(sheetId);
            goBack(BASE);
            showRoute(doorPoint(sheetId));
          }}
          onHere={() => {
            setMe(sheetId);
            goBack(BASE);
          }}
          onClose={() => goBack(BASE)}
        />
      )}
    </div>
  );
}
