import { useState } from 'react';
import { BY_ID, CATEGORY_LABEL, EXERCISES, type Category } from './exercises';
import { buildCustom, clock, type CustomWorkout, type Settings } from './plan';

const WORK = [20, 30, 40, 45, 60];
const REST = [10, 15, 20, 30];
const CATS: Category[] = ['cardio', 'lower', 'upper', 'core', 'warmup', 'stretch'];

interface Props {
  initial: CustomWorkout | null;
  settings: Settings;
  onSave: (c: CustomWorkout) => void;
  onDelete: (id: string) => void;
  onSaveStart: (c: CustomWorkout) => void;
  onClose: () => void;
}

export function Builder({ initial, settings, onSave, onDelete, onSaveStart, onClose }: Props) {
  const [c, setC] = useState<CustomWorkout>(initial ?? { id: `c${Date.now().toString(36)}`, name: '', exercises: [], work: 40, rest: 20, rounds: 3 });
  const [cat, setCat] = useState<Category>('cardio');
  const set = <K extends keyof CustomWorkout>(k: K, v: CustomWorkout[K]) => setC({ ...c, [k]: v });
  const move = (i: number, d: number) => {
    const x = [...c.exercises];
    [x[i], x[i + d]] = [x[i + d], x[i]];
    set('exercises', x);
  };
  const named = { ...c, name: c.name.trim() || 'My workout' };
  const preview = c.exercises.length ? buildCustom(named, settings, 'preview') : null;
  const valid = c.exercises.length > 0;

  return (
    <div className="overlay" role="dialog" aria-label="Custom workout">
      <header className="bar sticky">
        <button className="icon-btn" aria-label="Back" onClick={onClose}>
          ←
        </button>
        <h1>{initial ? 'Edit workout' : 'New workout'}</h1>
        {initial && (
          <button className="btn link danger" onClick={() => confirm(`Delete “${initial.name}”?`) && onDelete(initial.id)}>
            Delete
          </button>
        )}
      </header>
      <div className="overlay-body bb-pane">
        <label className="field-inline">
          <span>Name</span>
          <input className="input" placeholder="My workout" value={c.name} onChange={(e) => set('name', e.target.value)} />
        </label>
        <h3>Work time</h3>
        <div className="seg" role="radiogroup" aria-label="Work seconds">
          {WORK.map((w) => (
            <button key={w} role="radio" aria-checked={c.work === w} className={c.work === w ? 'on' : ''} onClick={() => set('work', w)}>
              {w}s
            </button>
          ))}
        </div>
        <h3>Rest time</h3>
        <div className="seg" role="radiogroup" aria-label="Rest seconds">
          {REST.map((r) => (
            <button key={r} role="radio" aria-checked={c.rest === r} className={c.rest === r ? 'on' : ''} onClick={() => set('rest', r)}>
              {r}s
            </button>
          ))}
        </div>
        <h3>Rounds</h3>
        <div className="seg" role="radiogroup" aria-label="Rounds">
          {[1, 2, 3, 4, 5].map((r) => (
            <button key={r} role="radio" aria-checked={c.rounds === r} className={c.rounds === r ? 'on' : ''} onClick={() => set('rounds', r)}>
              {r}
            </button>
          ))}
        </div>

        <h3>Your exercises ({c.exercises.length})</h3>
        {c.exercises.length === 0 && <p className="small muted">Add exercises from the list below.</p>}
        <ol className="bb-picked">
          {c.exercises.map((id, i) => (
            <li key={`${id}-${i}`}>
              <span>
                {BY_ID[id]?.icon} {BY_ID[id]?.name}
              </span>
              <span className="bb-picked-btns">
                <button className="icon-btn small" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button className="icon-btn small" aria-label="Move down" disabled={i === c.exercises.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
                <button className="icon-btn small" aria-label={`Remove ${BY_ID[id]?.name}`} onClick={() => set('exercises', c.exercises.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ol>
        {preview && (
          <p className="small muted">
            ⏱ {clock(preview.seconds)} total{settings.warmup ? ' incl. warm-up & cool-down' : ''}
            {settings.lowImpact && ' · jumping moves swapped for low-impact versions'}
          </p>
        )}

        <h3>Add exercises</h3>
        <div className="chips scroll" role="tablist" aria-label="Category">
          {CATS.map((k) => (
            <button key={k} role="tab" aria-selected={cat === k} className={`chip small${cat === k ? ' on' : ''}`} onClick={() => setCat(k)}>
              {CATEGORY_LABEL[k]}
            </button>
          ))}
        </div>
        <div className="bb-add-list">
          {EXERCISES.filter((e) => e.category === cat).map((e) => (
            <button key={e.id} className="bb-add" onClick={() => set('exercises', [...c.exercises, e.id])} aria-label={`Add ${e.name}`}>
              <span aria-hidden>{e.icon}</span>
              <span className="grow">{e.name}</span>
              {e.impact === 'high' && <span className="tag small">jump</span>}
              <span className="lvl" aria-label={`Level ${e.level}`}>
                {'●'.repeat(e.level)}
                {'○'.repeat(3 - e.level)}
              </span>
              <span aria-hidden>＋</span>
            </button>
          ))}
        </div>
      </div>
      <footer className="bb-sticky-foot">
        <button className="btn" disabled={!valid} onClick={() => onSave(named)}>
          💾 Save
        </button>
        <button className="btn primary" disabled={!valid} onClick={() => onSaveStart(named)}>
          ▶ Save & start
        </button>
      </footer>
    </div>
  );
}
