import { useMemo, useState } from 'react';
import { boothTitle, BOOTH_BY_ID, ENTRANCES, EXHIBITORS_AT, SHOW } from './data';
import { dayWindow, defaultDays, fmtClock, stopMinutes, timeline, type BoothState, type Plan, type ScoutSettings, type States } from './plan';
import type { Pt } from './route';
import { CUSTOM_COLOR, TOPICS, type Relevance, type Topic, type TopicId } from './topics';

export function shortDesc(boothId: number, max = 150): string {
  const d = (EXHIBITORS_AT.get(boothId) ?? []).map((e) => e.desc).find(Boolean) ?? '';
  const first = d.split(/(?<=[.!?])\s/)[0] ?? '';
  const s = first.length > 40 ? first : d;
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export function TopicIcons({ rel, topics }: { rel?: Relevance; topics: Topic[] }) {
  if (!rel?.matches.length) return null;
  return (
    <span className="topic-icons">
      {rel.matches.map((m) => {
        const t = topics.find((x) => x.id === m.topic);
        return (
          <span key={m.topic} title={`${t?.name} (${m.level})`} className={m.level} style={{ color: t?.color }}>
            {t?.icon}
          </span>
        );
      })}
    </span>
  );
}

const fmtDur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.round(m)} min`);
const fmtFeet = (ft: number) => (ft >= 5280 ? `${(ft / 5280).toFixed(1)} mi` : `${Math.round(ft / 10) * 10} ft`);

interface Props {
  plan: Plan | null;
  setPlan: (p: Plan) => void;
  settings: ScoutSettings;
  setSettings: (s: ScoutSettings) => void;
  states: States;
  setBooth: (id: number, patch: Partial<BoothState>) => void;
  rel: Map<number, Relevance>;
  topics: Topic[];
  day: string;
  setDay: (d: string) => void;
  dayStart: (day: string, stops: number[]) => Pt;
  onGenerate: (s: ScoutSettings) => void;
  onReoptimize: () => void;
  onOpen: (id: number) => void;
  onShowMap: () => void;
  candidateCounts: Record<string, number>;
}

export function PlanTab(p: Props) {
  const s = p.settings;
  const [showSettings, setShowSettings] = useState(!p.plan);
  const [draft, setDraft] = useState<ScoutSettings>(() => ({ ...s, days: s.days.length ? s.days : defaultDays() }));
  const dayInfo = SHOW.days.find((d) => d.key === p.day) ?? SHOW.days[0];
  const stops = p.plan?.days[p.day] ?? [];
  const start = p.dayStart(p.day, stops);
  const tl = useMemo(() => timeline(dayInfo, stops, p.states, s, start), [dayInfo, stops, p.states, s, start]);
  const visited = stops.filter((id) => p.states[id]?.visited).length;
  const over = tl.minutes - tl.window.minutes;

  const move = (from: number, dir: -1 | 1) => {
    if (!p.plan) return;
    const list = [...stops];
    const to = from + dir;
    if (to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
    p.setPlan({ ...p.plan, days: { ...p.plan.days, [p.day]: list } });
  };
  const moveToDay = (id: number, target: string) => {
    if (!p.plan) return;
    const days = Object.fromEntries(Object.entries(p.plan.days).map(([k, v]) => [k, v.filter((x) => x !== id)]));
    const unscheduled = p.plan.unscheduled.filter((x) => x !== id);
    if (target === 'none') unscheduled.unshift(id);
    else days[target] = [...(days[target] ?? []), id];
    p.setPlan({ ...p.plan, days, unscheduled });
  };

  return (
    <div className="scout-pane">
      <div className="day-chips" role="tablist" aria-label="Show days">
        {SHOW.days.map((d) => {
          const w = dayWindow(d);
          const n = p.plan?.days[d.key]?.length ?? 0;
          return (
            <button key={d.key} role="tab" aria-selected={p.day === d.key} className={`day-chip${p.day === d.key ? ' on' : ''} ${w.status}`} onClick={() => p.setDay(d.key)}>
              <b>{d.label.split(' ')[0]}</b>
              <span>{d.label.split(' ').slice(1).join(' ')}</span>
              <span className="small">{w.status === 'past' ? 'done' : `${n} stops`}</span>
            </button>
          );
        })}
      </div>

      {!p.plan ? (
        <section className="card scout-card">
          <h2>🗓️ Build your booth plan</h2>
          <p className="small">
            Picks the booths that match your topics, splits them over the remaining show days by area of the hall, and orders each day into a short walking route through the
            aisles.
          </p>
        </section>
      ) : (
        <section className="card scout-card">
          <div className="row spread">
            <h2>{dayInfo.label}</h2>
            <span className="muted small">
              Hall {dayInfo.open}–{dayInfo.close}
            </span>
          </div>
          {tl.window.status === 'past' ? (
            <p className="small muted">This day is over.</p>
          ) : (
            <p className="small">
              {tl.window.status === 'today' ? `${fmtDur(tl.window.minutes)} left today` : `${fmtDur(tl.window.minutes)} of hall time`}
              {s.reserve[p.day] ? ` (−${s.reserve[p.day]} min reserved)` : ''}
            </p>
          )}
          <div className="scout-stats">
            <div>
              <b>
                {visited}/{stops.length}
              </b>
              <span>visited</span>
            </div>
            <div>
              <b>{fmtFeet(tl.route.distance)}</b>
              <span>walking</span>
            </div>
            <div className={over > 0 && tl.window.status !== 'past' ? 'warn' : ''}>
              <b>{fmtDur(tl.minutes)}</b>
              <span>{over > 0 && tl.window.status !== 'past' ? `${Math.round(over)} min over` : 'needed'}</span>
            </div>
          </div>
          <div className="row">
            <button className="btn primary" onClick={p.onShowMap} disabled={!stops.length}>
              🗺️ Show route
            </button>
            <button className="btn" onClick={p.onReoptimize} disabled={stops.length < 2} title="Re-order unvisited stops from where you are">
              🔄 Re-optimise
            </button>
          </div>
        </section>
      )}

      {p.plan && (
        <ol className="stops">
          <li className="stop-start muted small">
            Start: {ENTRANCES.find((e) => Math.abs(e.x - start.x) < 0.01 && Math.abs(e.y - start.y) < 0.01)?.name ?? 'your position'} · {fmtClock(tl.window.status === 'past' ? 0 : tl.window.start)}
          </li>
          {stops.map((id, i) => {
            const st = p.states[id] ?? {};
            const late = tl.window.status !== 'past' && tl.eta[i] + stopMinutes(st, s) > tl.window.end;
            return (
              <li key={id} className={`stop-card${st.visited ? ' done' : ''}${late ? ' late' : ''}`}>
                <button className="stop-num" aria-label={st.visited ? 'Mark not visited' : 'Mark visited'} onClick={() => p.setBooth(id, { visited: st.visited ? undefined : new Date().toISOString() })}>
                  {st.visited ? '✓' : i + 1}
                </button>
                <div className="stop-main" onClick={() => p.onOpen(id)}>
                  <div className="stop-title">
                    {st.priority === 'must' && '⭐ '}
                    <b>{boothTitle(id)}</b>
                  </div>
                  <div className="small muted">
                    Booth {BOOTH_BY_ID.get(id)?.label} · {tl.window.status === 'past' ? '' : `~${fmtClock(tl.eta[i])} · `}
                    {stopMinutes(st, s)} min <TopicIcons rel={p.rel.get(id)} topics={p.topics} />
                    {st.note && ' · 📝'}
                  </div>
                  <div className="small stop-desc">{shortDesc(id)}</div>
                  {late && <div className="small warn">Past closing time. Move it to another day.</div>}
                </div>
                <div className="stop-tools">
                  <button className="icon-btn small" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button className="icon-btn small" aria-label="Move down" disabled={i === stops.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </button>
                  <select className="day-move" aria-label="Move to day" value={p.day} onChange={(e) => moveToDay(id, e.target.value)}>
                    {SHOW.days.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label.split(' ')[0]}
                      </option>
                    ))}
                    <option value="none">Remove</option>
                  </select>
                </div>
              </li>
            );
          })}
          {!stops.length && <li className="muted small">No stops on this day.</li>}
        </ol>
      )}

      {p.plan && p.plan.unscheduled.length > 0 && (
        <details className="card scout-card">
          <summary>
            <b>Didn't fit ({p.plan.unscheduled.length})</b> <span className="muted small">lower-scoring matches; add any to {dayInfo.label.split(' ')[0]}</span>
          </summary>
          <ul className="unsched">
            {p.plan.unscheduled.map((id) => (
              <li key={id}>
                <span onClick={() => p.onOpen(id)}>
                  {boothTitle(id)} <span className="muted small">· {BOOTH_BY_ID.get(id)?.label}</span> <TopicIcons rel={p.rel.get(id)} topics={p.topics} />
                </span>
                <button className="btn small" onClick={() => moveToDay(id, p.day)}>
                  + Add
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="card scout-card" open={showSettings} onToggle={(e) => setShowSettings((e.target as HTMLDetailsElement).open)}>
        <summary>
          <b>⚙️ Plan settings</b>
        </summary>
        <h3>Topics</h3>
        <div className="chips">
          {[...TOPICS, { id: 'custom' as TopicId, icon: '⭐', short: 'My keywords', color: CUSTOM_COLOR }].map((t) => {
            const on = draft.topics.includes(t.id);
            return (
              <button
                key={t.id}
                className={`chip${on ? ' on' : ''}`}
                style={on ? { borderColor: t.color } : undefined}
                aria-pressed={on}
                onClick={() => setDraft({ ...draft, topics: on ? draft.topics.filter((x) => x !== t.id) : [...draft.topics, t.id] })}
              >
                {t.icon} {t.short} {p.candidateCounts[t.id] != null && <span className="muted">· {p.candidateCounts[t.id]}</span>}
              </button>
            );
          })}
        </div>
        {draft.topics.includes('custom') && (
          <input className="input" placeholder="Your keywords, comma separated (e.g. LVC, haptics)" value={draft.customKeywords} onChange={(e) => setDraft({ ...draft, customKeywords: e.target.value })} />
        )}
        <label className="switch small">
          <input type="checkbox" checked={draft.includeRelated} onChange={(e) => setDraft({ ...draft, includeRelated: e.target.checked })} />
          <span>Include related matches (adjacent tech like game engines, terrain, geospatial)</span>
        </label>
        <h3>Days</h3>
        {SHOW.days.map((d) => {
          const w = dayWindow(d);
          const on = draft.days.includes(d.key);
          return (
            <div key={d.key} className="row day-row">
              <label className="switch small">
                <input type="checkbox" checked={on} disabled={w.status === 'past'} onChange={(e) => setDraft({ ...draft, days: e.target.checked ? [...draft.days, d.key].sort() : draft.days.filter((x) => x !== d.key) })} />
                <span>
                  {d.label} <span className="muted">{d.open}–{d.close}{w.status === 'past' ? ' · over' : ''}</span>
                </span>
              </label>
              {on && (
                <label className="small reserve">
                  Keep free
                  <select value={draft.reserve[d.key] ?? 0} onChange={(e) => setDraft({ ...draft, reserve: { ...draft.reserve, [d.key]: Number(e.target.value) } })}>
                    {[0, 30, 60, 90, 120, 180, 240].map((m) => (
                      <option key={m} value={m}>
                        {m ? fmtDur(m) : 'none'}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          );
        })}
        <h3>Time per booth</h3>
        <div className="row">
          <label className="small">
            Regular{' '}
            <select value={draft.minutesPerStop} onChange={(e) => setDraft({ ...draft, minutesPerStop: Number(e.target.value) })}>
              {[3, 5, 8, 10, 15, 20].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
          <label className="small">
            ⭐ Must see{' '}
            <select value={draft.mustMinutes} onChange={(e) => setDraft({ ...draft, mustMinutes: Number(e.target.value) })}>
              {[10, 15, 20, 30, 45].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
          <label className="small">
            Start at{' '}
            <select value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })}>
              <option value="auto">Nearest entrance</option>
              {ENTRANCES.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          className="btn primary wide"
          disabled={!draft.days.length || (!draft.topics.length && !Object.values(p.states).some((x) => x.added || x.priority === 'must'))}
          onClick={() => {
            if (p.plan && !confirm('Replace the current plan? Visited flags, notes and priorities are kept.')) return;
            p.setSettings(draft);
            p.onGenerate(draft);
            setShowSettings(false);
          }}
        >
          {p.plan ? '🔄 Rebuild plan' : '✨ Build my plan'}
        </button>
        <p className="small muted">⭐ Must-see and ➕ added booths are always included; 🚫 skipped ones never are.</p>
      </details>
    </div>
  );
}
