import { useState } from 'react';
import { Demo } from './Demo';
import { BY_ID, CATEGORY_LABEL, EXERCISES, type Category, type Exercise } from './exercises';

const CATS: (Category | 'all')[] = ['all', 'cardio', 'lower', 'upper', 'core', 'warmup', 'stretch'];

export function Moves({ onOpen }: { onOpen: (id: string) => void }) {
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [quiet, setQuiet] = useState(false);
  const [q, setQ] = useState('');
  const list = EXERCISES.filter(
    (e) => (cat === 'all' || e.category === cat) && (!quiet || e.impact === 'low') && (!q || `${e.name} ${e.muscles}`.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <div className="bb-pane">
      <input className="input" placeholder="Search exercises or muscles…" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips scroll bb-filter" role="tablist" aria-label="Category">
        {CATS.map((k) => (
          <button key={k} role="tab" aria-selected={cat === k} className={`chip small${cat === k ? ' on' : ''}`} onClick={() => setCat(k)}>
            {k === 'all' ? 'All' : CATEGORY_LABEL[k]}
          </button>
        ))}
      </div>
      <label className="switch small">
        <input type="checkbox" checked={quiet} onChange={(e) => setQuiet(e.target.checked)} />
        <span>🤫 No jumping only</span>
      </label>
      <p className="small muted">
        {list.length} exercises · no equipment needed{list.some((e) => e.id === 'wall-sit' || e.id === 'wall-pushup') ? ' (a wall helps for a few)' : ''}
      </p>
      <div className="bb-move-list">
        {list.map((e) => (
          <button key={e.id} className="bb-move" onClick={() => onOpen(e.id)}>
            <span className="mthumb" aria-hidden>
              <Demo id={e.id} play={false} label={false} />
            </span>
            <span className="grow">
              <b>{e.name}</b>
              <span className="small muted bb-block">{e.muscles}</span>
            </span>
            {e.impact === 'high' && <span className="tag small">jump</span>}
            <span className="lvl" aria-label={`Level ${e.level} of 3`}>
              {'●'.repeat(e.level)}
              {'○'.repeat(3 - e.level)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function MoveDetail({ ex, onOpen, onTry, onClose }: { ex: Exercise; onOpen: (id: string) => void; onTry: (e: Exercise) => void; onClose: () => void }) {
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const video = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${ex.name} exercise proper form`)}`;
  const alt = (id: string | undefined, label: string) => {
    const a = id ? BY_ID[id] : undefined;
    return a ? (
      <button className="chip" onClick={() => onOpen(a.id)}>
        {label}: {a.icon} {a.name}
      </button>
    ) : null;
  };
  return (
    <div className="overlay" role="dialog" aria-label={ex.name}>
      <header className="bar sticky">
        <button className="icon-btn" aria-label="Back" onClick={onClose}>
          ←
        </button>
        <h1 className="ellipsis">{ex.name}</h1>
      </header>
      <div className="overlay-body bb-pane">
        <div className="bb-demo" onClick={() => setPlaying(!playing)}>
          <Demo id={ex.id} play={playing} speed={slow ? 0.4 : 1} />
          <div className="bb-demo-ctl">
            <button
              className={`chip small${slow ? ' on' : ''}`}
              aria-pressed={slow}
              onClick={(e) => {
                e.stopPropagation();
                setSlow(!slow);
              }}
            >
              🐢 Slow
            </button>
            <button
              className="chip small"
              aria-label={playing ? 'Pause demonstration' : 'Play demonstration'}
              onClick={(e) => {
                e.stopPropagation();
                setPlaying(!playing);
              }}
            >
              {playing ? '⏸' : '▶'}
            </button>
          </div>
        </div>
        <div className="bb-chips center">
          <span className="chip static">{CATEGORY_LABEL[ex.category]}</span>
          <span className="chip static">
            Level {'●'.repeat(ex.level)}
            {'○'.repeat(3 - ex.level)}
          </span>
          <span className="chip static">{ex.impact === 'high' ? '🦘 Jumping' : '🤫 Low impact'}</span>
        </div>
        <section className="bb-card">
          <h2>How to</h2>
          <ol className="bb-howto">
            {ex.cues.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
          {ex.perSide && <p className="small">🔁 Works one side at a time. In workouts you'll hear a beep halfway to switch.</p>}
          <p className="small muted">Works: {ex.muscles}</p>
        </section>
        {(ex.easier || ex.harder) && (
          <section className="bb-card">
            <h2>Alternatives</h2>
            <div className="bb-chips">
              {alt(ex.easier, 'Easier')}
              {alt(ex.harder, 'Harder')}
            </div>
          </section>
        )}
        <a className="btn bb-video" href={video} target="_blank" rel="noopener noreferrer">
          🎬 Watch video examples on YouTube
        </a>
        <button className="btn primary bb-start" onClick={() => onTry(ex)}>
          ▶ Practise: 3 × 30 s
        </button>
      </div>
    </div>
  );
}
