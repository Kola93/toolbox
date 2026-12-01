import { useState } from 'react';
import { boothTitle, BOOTH_BY_ID, BOOTHS, EXHIBITORS_AT, SHOW } from './data';
import type { States } from './plan';
import type { Relevance, Topic } from './topics';

interface Props {
  states: States;
  rel: Map<number, Relevance>;
  topics: Topic[];
  standalone?: boolean;
  onOpen: (id: number) => void;
  onReset: () => void;
}

/** Public link to the standalone planner. */
export const SHARE_URL = 'https://kola93.github.io/toolbox/scout/';

const csvCell = (v: string | number | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function rowsFor(states: States, rel: Map<number, Relevance>, topics: Topic[]) {
  return BOOTHS.filter((b) => {
    const s = states[b.id];
    return s && (s.visited || s.note || s.followUp || s.rating || s.priority === 'must');
  }).map((b) => {
    const s = states[b.id];
    const ex = EXHIBITORS_AT.get(b.id) ?? [];
    return {
      booth: b.label,
      name: boothTitle(b.id),
      url: ex.find((e) => e.url)?.url ?? '',
      topics: (rel.get(b.id)?.matches ?? []).map((m) => topics.find((t) => t.id === m.topic)?.short ?? m.topic).join(', '),
      visited: s.visited ? new Date(s.visited).toLocaleString() : '',
      priority: s.priority ?? '',
      rating: s.rating ?? '',
      followUp: s.followUp ? 'yes' : '',
      note: s.note ?? '',
    };
  });
}

export function NotesTab({ states, rel, topics, standalone, onOpen, onReset }: Props) {
  const [msg, setMsg] = useState('');
  const rows = rowsFor(states, rel, topics);
  const visitedCount = Object.values(states).filter((s) => s.visited).length;

  const text = () =>
    [`${SHOW.name}: booth notes`, '', ...rows.map((r) => [`■ ${r.name} (booth ${r.booth})${r.rating ? ` ${'★'.repeat(Number(r.rating))}` : ''}${r.followUp ? ' · FOLLOW UP' : ''}`, r.topics && `  Topics: ${r.topics}`, r.url && `  ${r.url}`, r.note && `  ${r.note.replace(/\n/g, '\n  ')}`].filter(Boolean).join('\n'))].join('\n\n');

  const share = async () => {
    const t = text();
    try {
      if (navigator.share) await navigator.share({ title: `${SHOW.name} notes`, text: t });
      else {
        await navigator.clipboard.writeText(t);
        setMsg('Copied to clipboard');
      }
    } catch {
      /* cancelled */
    }
  };
  const copy = async () => {
    await navigator.clipboard.writeText(text());
    setMsg('Copied to clipboard');
  };
  const csv = () => {
    const head = ['Booth', 'Exhibitor', 'Website', 'Topics', 'Visited', 'Priority', 'Rating', 'Follow up', 'Notes'];
    const body = rows.map((r) => [r.booth, r.name, r.url, r.topics, r.visited, r.priority, r.rating, r.followUp, r.note].map(csvCell).join(','));
    const blob = new Blob([[head.map(csvCell).join(','), ...body].join('\r\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'iitsec-2026-booth-notes.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="scout-pane">
      <section className="card scout-card">
        <h2>📊 Coverage</h2>
        <p className="small">
          {visitedCount} booth{visitedCount === 1 ? '' : 's'} visited.
        </p>
        {topics.map((t) => {
          const strong = BOOTHS.filter((b) => rel.get(b.id)?.matches.some((m) => m.topic === t.id && m.level === 'strong'));
          const done = strong.filter((b) => states[b.id]?.visited).length;
          const pct = strong.length ? (done / strong.length) * 100 : 0;
          return (
            <div key={t.id} className="cov-row">
              <span>
                {t.icon} {t.short}
              </span>
              <span className="cov-bar" role="progressbar" aria-valuenow={done} aria-valuemax={strong.length} aria-label={`${t.name}: ${done} of ${strong.length}`}>
                <span style={{ width: `${pct}%`, background: t.color }} />
              </span>
              <span className="small">
                {done}/{strong.length}
              </span>
            </div>
          );
        })}
      </section>

      <section className="card scout-card">
        <div className="row spread">
          <h2>📝 My notes ({rows.length})</h2>
        </div>
        {rows.length === 0 && <p className="small muted">Notes, ratings, follow-ups and visited booths collect here.</p>}
        {rows.length > 0 && (
          <div className="row">
            <button className="btn" onClick={share}>
              📤 Share
            </button>
            <button className="btn" onClick={copy}>
              📋 Copy
            </button>
            <button className="btn" onClick={csv}>
              ⬇️ CSV
            </button>
          </div>
        )}
        {msg && <p className="small muted">{msg}</p>}
        <ul className="note-list">
          {rows
            .sort((a, b) => Number(!!b.followUp) - Number(!!a.followUp) || Number(b.rating || 0) - Number(a.rating || 0))
            .map((r) => {
              const id = BOOTHS.find((b) => b.label === r.booth)!.id;
              return (
                <li key={r.booth}>
                  <button className="note-row" onClick={() => onOpen(id)}>
                    <span>
                      <b>{r.name}</b> <span className="muted small">· {BOOTH_BY_ID.get(id)?.label}</span>
                      {r.followUp && <span className="chip static small">📬 follow up</span>}
                      {r.rating && <span className="stars-static"> {'★'.repeat(Number(r.rating))}</span>}
                    </span>
                    {r.note && <span className="small note-text">{r.note}</span>}
                    {!r.note && r.visited && <span className="small muted">Visited {r.visited}</span>}
                  </button>
                </li>
              );
            })}
        </ul>
      </section>

      <section className="card scout-card">
        <h2>ℹ️ About the data</h2>
        <p className="small">
          Booths, exhibitors and descriptions come from the public{' '}
          <a href={SHOW.mapUrl} target="_blank" rel="noopener noreferrer">
            I/ITSEC 2026 floor plan
          </a>
          , saved {new Date(SHOW.fetchedAt).toLocaleString()}. Everything works offline. Notes stay on this device.
        </p>
        <p className="small muted">Unofficial attendee tool. Not affiliated with NDIA, NTSA or I/ITSEC. Check booth locations on the official map if something looks off.</p>
        <button
          className="btn"
          onClick={async () => {
            const data = { title: 'Booth Scout for I/ITSEC 2026', text: 'Offline I/ITSEC 2026 hall map and booth planner. Opens in your browser, nothing to install.', url: SHARE_URL };
            try {
              if (navigator.share) await navigator.share(data);
              else {
                await navigator.clipboard.writeText(SHARE_URL);
                setMsg('Link copied');
              }
            } catch {
              /* cancelled */
            }
          }}
        >
          🔗 Share this planner with a colleague
        </button>
        {!standalone && <p className="small muted">Link: {SHARE_URL}</p>}
        <button className="btn link danger" onClick={() => confirm('Delete all notes, visited flags, priorities and the plan?') && onReset()}>
          Reset all Booth Scout data
        </button>
      </section>
    </div>
  );
}
