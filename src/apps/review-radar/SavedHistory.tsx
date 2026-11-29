import { useState } from 'react';
import type { Filters } from './filters';
import { formatDistance, distanceMeters, type LatLng } from './geo';
import { newListId, type SavedList } from './saved';

interface SavedProps {
  lists: SavedList[];
  setLists: (fn: (prev: SavedList[]) => SavedList[]) => void;
  userLoc?: LatLng | null;
  onOpen: (id: string) => void;
}

export function SavedView({ lists, setLists, userLoc, onOpen }: SavedProps) {
  const [name, setName] = useState('');
  return (
    <div className="pane">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setLists((prev) => [...prev, { id: newListId(), name: name.trim(), places: [] }]);
          setName('');
        }}
      >
        <input className="input" placeholder="New list (e.g. Weekend trip)" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" type="submit">
          + List
        </button>
      </form>
      {lists.map((l) => (
        <section key={l.id} className="section">
          <div className="row spread">
            <h2>
              {l.name} <span className="muted">({l.places.length})</span>
            </h2>
            {l.id !== 'favorites' && (
              <button
                className="btn link danger"
                onClick={() => confirm(`Delete list “${l.name}”?`) && setLists((prev) => prev.filter((x) => x.id !== l.id))}
              >
                Delete list
              </button>
            )}
          </div>
          {l.places.length === 0 && <p className="muted small">Empty. Open a place and tap a list under “Save to list”.</p>}
          {l.places.map((p) => (
            <div key={p.id} className="saved-row" onClick={() => onOpen(p.id)}>
              <div>
                <b>{p.name}</b>
                <div className="muted small">
                  {p.rating != null && `★ ${p.rating.toFixed(1)} · `}
                  {p.type && `${p.type} · `}
                  {p.address}
                  {userLoc && ` · ${formatDistance(distanceMeters(userLoc, p.location))}`}
                </div>
              </div>
              <button
                className="icon-btn small"
                aria-label={`Remove ${p.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setLists((prev) => prev.map((x) => (x.id === l.id ? { ...x, places: x.places.filter((y) => y.id !== p.id) } : x)));
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export interface HistoryEntry {
  id: string;
  at: string;
  what: string;
  keywords: string;
  where?: string;
  openNow: boolean;
  minRating: number;
  /** Legacy entries only. */
  maxPrice?: number;
  filters?: Filters;
  areaOnly: boolean;
  bounds?: { north: number; south: number; east: number; west: number };
  resultCount: number;
  confirmedCount: number;
}

interface HistoryProps {
  history: HistoryEntry[];
  onRun: (h: HistoryEntry) => void;
  onClear: () => void;
}

export function HistoryView({ history, onRun, onClear }: HistoryProps) {
  if (history.length === 0) return <p className="pane muted">No searches yet.</p>;
  return (
    <div className="pane">
      <div className="row spread">
        <h2>Recent searches</h2>
        <button className="btn link danger" onClick={onClear}>
          Clear
        </button>
      </div>
      {history.map((h) => (
        <button key={h.id} className="history-row" onClick={() => onRun(h)}>
          <span>
            <b>{h.what || 'places'}</b>
            {h.keywords && (
              <>
                {' '}
                mentioning <b>“{h.keywords}”</b>
              </>
            )}
            {h.where && (
              <>
                {' '}
                in <b>{h.where}</b>
              </>
            )}
          </span>
          <span className="muted small">
            {new Date(h.at).toLocaleString()} · {h.resultCount} results{h.keywords ? `, ${h.confirmedCount} confirmed` : ''}
            {h.openNow && ' · open now'}
            {h.minRating > 0 && ` · ★${h.minRating}+`}
            {h.filters && h.filters.features.length > 0 && ` · ${h.filters.features.join(', ')}`}
          </span>
        </button>
      ))}
    </div>
  );
}
