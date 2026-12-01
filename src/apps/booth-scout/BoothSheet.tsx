import { useState } from 'react';
import { BOOTH_BY_ID, EXHIBITORS_AT, SHOW } from './data';
import type { BoothState, Priority } from './plan';
import { highlightRanges, TOPIC_BY_ID, type Relevance, type Topic, type TopicId } from './topics';

function Highlighted({ text, topics }: { text: string; topics: Topic[] }) {
  const ranges = highlightRanges(text, topics);
  const out: React.ReactNode[] = [];
  let pos = 0;
  ranges.forEach((r, i) => {
    if (r.start > pos) out.push(text.slice(pos, r.start));
    out.push(
      <mark key={i} style={{ background: `${r.color}33`, boxShadow: `inset 0 -2px 0 ${r.color}` }}>
        {text.slice(r.start, r.end)}
      </mark>,
    );
    pos = r.end;
  });
  out.push(text.slice(pos));
  return <>{out}</>;
}

interface Props {
  boothId: number;
  state: BoothState;
  relevance: Relevance;
  topics: Topic[];
  planDay?: string;
  onChange: (patch: Partial<BoothState>) => void;
  onTogglePlan: () => void;
  onNavigate: () => void;
  onHere: () => void;
  onClose: () => void;
}

const PRIORITIES: [Priority, string, string][] = [
  ['must', '⭐', 'Must see'],
  ['maybe', '👍', 'Maybe'],
  ['skip', '🚫', 'Skip'],
];

export function BoothSheet({ boothId, state, relevance, topics, planDay, onChange, onTogglePlan, onNavigate, onHere, onClose }: Props) {
  const booth = BOOTH_BY_ID.get(boothId)!;
  const exhibitors = (EXHIBITORS_AT.get(boothId) ?? []).filter((e, i, a) => a.findIndex((x) => x.name === e.name) === i);
  const [note, setNote] = useState(state.note ?? '');
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const day = SHOW.days.find((d) => d.key === planDay);

  return (
    <div className="sheet-backdrop scout-sheet" onClick={onClose}>
      <section className="sheet" role="dialog" aria-label={`Booth ${booth.label}`} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <div className="row spread">
            <h2>
              Booth {booth.label}
              <span className="muted small"> · {booth.size} ft</span>
            </h2>
            <button className="icon-btn small" aria-label="Close" onClick={onClose}>
              ✕
            </button>
          </div>
          {relevance.matches.length > 0 && (
            <div className="chips">
              {relevance.matches.map((m) => {
                const t = TOPIC_BY_ID[m.topic as Exclude<TopicId, 'custom'>] ?? topics.find((x) => x.id === m.topic);
                return (
                  <span key={m.topic} className={`chip static small topic-chip ${m.level}`} style={{ borderColor: t?.color }} title={m.terms.join(', ')}>
                    {t?.icon} {t?.short} {m.level === 'related' ? '(related)' : ''}
                  </span>
                );
              })}
            </div>
          )}
        </header>
        <div className="sheet-body">
          <div className="scout-actions">
            <button className={`btn${state.visited ? ' on' : ''}`} aria-pressed={!!state.visited} onClick={() => onChange({ visited: state.visited ? undefined : new Date().toISOString() })}>
              {state.visited ? '✅ Visited' : '◻️ Mark visited'}
            </button>
            <button className={`btn${planDay ? ' on' : ''}`} onClick={onTogglePlan}>
              {planDay ? `📅 In plan · ${day?.label ?? ''}` : '➕ Add to plan'}
            </button>
            <button className="btn" onClick={onNavigate}>
              🧭 Route here
            </button>
            <button className="btn" onClick={onHere} title="Use this booth as your current position for routes">
              📍 I'm here
            </button>
          </div>
          <div className="seg" role="radiogroup" aria-label="Priority">
            {PRIORITIES.map(([p, icon, label]) => (
              <button key={p} role="radio" aria-checked={state.priority === p} className={state.priority === p ? 'on' : ''} onClick={() => onChange({ priority: state.priority === p ? undefined : p })}>
                {icon} {label}
              </button>
            ))}
          </div>

          {exhibitors.map((e) => {
            const long = e.desc.length > 420;
            const open = expanded[e.id] || !long;
            return (
              <article key={e.id} className="exh">
                <h3>{e.name}</h3>
                <div className="muted small">
                  {[e.city, e.country].filter(Boolean).join(', ')}
                  {e.url && (
                    <>
                      {' · '}
                      <a href={/^https?:/i.test(e.url) ? e.url : `https://${e.url}`} target="_blank" rel="noopener noreferrer">
                        {e.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}
                      </a>
                    </>
                  )}
                </div>
                {e.desc ? (
                  <p className="desc">
                    <Highlighted text={open ? e.desc : `${e.desc.slice(0, 400)}…`} topics={topics} />
                    {long && (
                      <button className="btn link small" onClick={() => setExpanded({ ...expanded, [e.id]: !open })}>
                        {open ? ' Less' : ' More'}
                      </button>
                    )}
                  </p>
                ) : (
                  <p className="muted small">No description published.</p>
                )}
                {e.cats.length > 0 && (
                  <div className="chips">
                    {e.cats.map((c) => (
                      <span key={c} className="chip static small">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
                <a className="btn link small" href={SHOW.profileUrl(e.id)} target="_blank" rel="noopener noreferrer">
                  Official profile ↗
                </a>
              </article>
            );
          })}

          <label className="field-col">
            <span>📝 Notes</span>
            <textarea
              className="input"
              rows={4}
              placeholder="Who you met, what they showed, follow-ups…"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                onChange({ note: e.target.value.trim() ? e.target.value : undefined });
              }}
            />
          </label>
          <div className="row spread">
            <div className="stars" role="radiogroup" aria-label="Interest rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} role="radio" aria-checked={state.rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={`star${(state.rating ?? 0) >= n ? ' on' : ''}`} onClick={() => onChange({ rating: state.rating === n ? undefined : n })}>
                  ★
                </button>
              ))}
            </div>
            <label className="switch small">
              <input type="checkbox" checked={!!state.followUp} onChange={(e) => onChange({ followUp: e.target.checked || undefined })} />
              <span>📬 Follow up</span>
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}
