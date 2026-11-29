import { useEffect, useMemo, useRef, useState } from 'react';
import { analyzePlace } from './analysis';
import { praisedDishes } from './dishes';
import { applyFilters, activeFilterCount, type Filters } from './filters';
import { formatMinutes, MODE_ICON, type LatLng, type TravelMode } from './geo';
import { Stars } from './Highlight';
import { buildMatchers, parseKeywords } from './keywords';
import { DemoMapView, GoogleMapView, type MapPerson, type Result } from './MapView';
import { fairCenter, fairness, meetBounds, preselect, type Fairness, type MeetPerson } from './meet';
import { MatchBadge, OpenLabel } from './PlaceCard';
import { friendlyError } from './google';
import { toneIcon } from './tone';
import type { Area, PlaceInfo, PlaceProvider } from './types';

const MAX_PEOPLE = 5;
const CANDIDATES = 10;
const LETTERS = 'ABCDE';
const MODES: [TravelMode, string][] = [
  ['WALKING', 'Walk'],
  ['BICYCLING', 'Bike'],
  ['TRANSIT', 'Transit'],
  ['DRIVING', 'Car'],
];

export type MeetSort = 'fair' | 'quick' | 'rating' | 'match';

export interface MeetRow {
  place: PlaceInfo;
  fair: Fairness;
  estimated: boolean;
}

export interface MeetState {
  what: string;
  keywords: string;
  sort: MeetSort;
  rows: MeetRow[];
  searchedKeywords: string[];
  origins: MapPerson[];
  modes: TravelMode[];
  names: string[];
  center?: LatLng;
  fitKey: number;
}

export const EMPTY_MEET: MeetState = { what: '', keywords: '', sort: 'fair', rows: [], searchedKeywords: [], origins: [], modes: [], names: [], fitKey: 0 };

export const DEFAULT_PEOPLE: MeetPerson[] = [
  { id: 'p1', name: 'You', query: '', useMyLocation: true, mode: 'WALKING' },
  { id: 'p2', name: 'Friend', query: '', useMyLocation: false, mode: 'TRANSIT' },
];

interface Props {
  provider: PlaceProvider;
  demo: boolean;
  userLoc: LatLng | null;
  defaultWhat: string;
  defaultKeywords: string;
  filters: Filters;
  people: MeetPerson[];
  setPeople: (p: MeetPerson[]) => void;
  state: MeetState;
  setState: (s: MeetState) => void;
  onOpen: (p: PlaceInfo) => void;
  onEditFilters: () => void;
  onClose: () => void;
}

export function MeetFair(props: Props) {
  const { provider, userLoc, filters, people, setPeople, state, setState } = props;
  const [what, setWhat] = useState(state.what || props.defaultWhat);
  const [keywords, setKeywords] = useState(state.rows.length ? state.keywords : props.defaultKeywords);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const areaCache = useRef(new Map<string, Area | null>());

  const updatePerson = (id: string, patch: Partial<MeetPerson>) => setPeople(people.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const addPerson = () =>
    setPeople([...people, { id: `p${Date.now().toString(36)}`, name: `Friend ${people.length}`, query: '', useMyLocation: false, mode: 'TRANSIT' }]);

  const find = async () => {
    setError('');
    setLoading(true);
    try {
      const origins: { loc: LatLng; mode: TravelMode }[] = [];
      const markers: MapPerson[] = [];
      for (const [i, p] of people.entries()) {
        let loc: LatLng | undefined;
        if (p.useMyLocation) {
          if (!userLoc) throw new Error(`${p.name || LETTERS[i]}: your location isn't available. Allow location or type an address.`);
          loc = userLoc;
        } else {
          const q = p.query.trim();
          if (!q) throw new Error(`Enter where ${p.name || `person ${LETTERS[i]}`} is starting from.`);
          const k = q.toLowerCase();
          if (!areaCache.current.has(k)) areaCache.current.set(k, await provider.findArea(q));
          const area = areaCache.current.get(k);
          if (!area) throw new Error(`Couldn't find “${q}”. Try a street address, station or neighbourhood.`);
          loc = area.center;
        }
        origins.push({ loc, mode: p.mode });
        markers.push({ location: loc, label: LETTERS[i], title: `${p.name || LETTERS[i]} (${MODE_ICON[p.mode]})` });
      }

      const center = fairCenter(origins);
      const kw = parseKeywords(keywords);
      const found = await provider.search({
        what,
        keywords: kw,
        bounds: meetBounds(center, origins.map((o) => o.loc)),
        areaOnly: true,
        openNow: filters.openNow,
        minRating: filters.minRating,
        priceLevels: filters.prices,
        wide: false,
      });
      const matchers = buildMatchers(kw);
      // Distance-from-me doesn't apply here; every other Review Radar filter does.
      const kept = applyFilters(
        found.map((place) => ({ place, analysis: analyzePlace(place, matchers) })),
        { ...filters, maxDistance: 0 },
        matchers.length,
      ).map((r) => r.place);
      const candidates = preselect(origins, kept, CANDIDATES);
      const times = await Promise.all(origins.map((o) => provider.travel(o.loc, candidates, o.mode)));
      const rows: MeetRow[] = candidates.map((place) => ({
        place,
        fair: fairness(times.map((t) => t[place.id].minutes)),
        estimated: times.some((t) => t[place.id].estimated),
      }));
      setState({ ...state, what, keywords, rows, searchedKeywords: kw, origins: markers, modes: origins.map((o) => o.mode), names: people.map((p, i) => p.name || LETTERS[i]), center, fitKey: state.fitKey + 1 });
      if (!rows.length) setError(found.length ? 'No places match your filters here. Loosen the filters and try again.' : 'No places found between you. Try a broader “What?”.');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  };

  const matchers = useMemo(() => buildMatchers(state.searchedKeywords), [state.searchedKeywords]);
  const results: (Result & { row: MeetRow })[] = useMemo(() => {
    const rs = state.rows.map((row) => ({ place: row.place, analysis: analyzePlace(row.place, matchers), row }));
    const by: Record<MeetSort, (a: (typeof rs)[number], b: (typeof rs)[number]) => number> = {
      fair: (a, b) => a.row.fair.score - b.row.fair.score,
      quick: (a, b) => a.row.fair.total - b.row.fair.total,
      rating: (a, b) => (b.place.rating ?? 0) - (a.place.rating ?? 0),
      match: (a, b) => b.analysis.score - a.analysis.score || a.row.fair.score - b.row.fair.score,
    };
    return rs.sort(by[state.sort]);
  }, [state.rows, state.sort, matchers]);
  const maxTime = Math.max(1, ...state.rows.flatMap((r) => r.fair.times));
  const [selectedId, setSelectedId] = useState<string>();
  const resultsRef = useRef<HTMLElement>(null);
  const lastFit = useRef(state.fitKey);
  useEffect(() => {
    if (state.fitKey !== lastFit.current && state.rows.length) resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    lastFit.current = state.fitKey;
  }, [state.fitKey, state.rows.length]);
  const MapComp = props.demo ? DemoMapView : GoogleMapView;
  const nFilters = activeFilterCount({ ...filters, maxDistance: 0 });

  return (
    <div className="overlay meet" role="dialog" aria-label="Meet Fair">
      <header className="bar sticky">
        <button className="icon-btn" aria-label="Back" onClick={props.onClose}>
          ←
        </button>
        <h1>👥 Meet Fair</h1>
      </header>
      <div className="overlay-body">
        <section className="section">
          <h2>Who's coming?</h2>
          {people.map((p, i) => (
            <div key={p.id} className="person">
              <span className="person-badge" aria-hidden>
                {LETTERS[i]}
              </span>
              <div className="person-fields">
                <div className="row">
                  <input className="input name" aria-label={`Name of person ${LETTERS[i]}`} value={p.name} placeholder="Name" onChange={(e) => updatePerson(p.id, { name: e.target.value })} />
                  {people.length > 2 && (
                    <button className="icon-btn small" aria-label={`Remove ${p.name || LETTERS[i]}`} onClick={() => setPeople(people.filter((x) => x.id !== p.id))}>
                      ✕
                    </button>
                  )}
                </div>
                <div className="row">
                  {p.useMyLocation ? (
                    <button className="chip on" onClick={() => updatePerson(p.id, { useMyLocation: false })} aria-label="Using my location. Tap to type an address instead">
                      📍 My location ✕
                    </button>
                  ) : (
                    <>
                      <input
                        className="input"
                        aria-label={`Starting point of ${p.name || LETTERS[i]}`}
                        placeholder="Address, station or area"
                        value={p.query}
                        onChange={(e) => updatePerson(p.id, { query: e.target.value })}
                      />
                      {!people.some((x) => x.useMyLocation) && (
                        <button className="chip small" onClick={() => updatePerson(p.id, { useMyLocation: true })}>
                          📍 Me
                        </button>
                      )}
                    </>
                  )}
                </div>
                <div className="seg" role="radiogroup" aria-label={`How ${p.name || LETTERS[i]} travels`}>
                  {MODES.map(([m, label]) => (
                    <button key={m} role="radio" aria-checked={p.mode === m} className={p.mode === m ? 'on' : ''} onClick={() => updatePerson(p.id, { mode: m })}>
                      {MODE_ICON[m]} {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
          {people.length < MAX_PEOPLE && (
            <button className="btn" onClick={addPerson}>
              + Add person
            </button>
          )}
        </section>

        <section className="section">
          <h2>Meet at</h2>
          <form
            className="meet-what"
            onSubmit={(e) => {
              e.preventDefault();
              (document.activeElement as HTMLElement | null)?.blur();
              find();
            }}
          >
            <input className="input" aria-label="What kind of place" placeholder="café, bar, restaurant…" value={what} onChange={(e) => setWhat(e.target.value)} />
            <input className="input" aria-label="Reviews mention keywords, comma separated" placeholder="Reviews mention… (optional)" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
            <p className="muted small">
              {nFilters ? `${nFilters} Review Radar filter${nFilters === 1 ? '' : 's'} applied. ` : 'No filters. '}
              <button type="button" className="btn link small" onClick={props.onEditFilters}>
                Edit filters
              </button>
            </p>
            <button className="btn primary wide" type="submit" disabled={loading}>
              {loading ? 'Finding fair places…' : '👥 Find fair places'}
            </button>
          </form>
          {error && (
            <p className="notice" role="status">
              {error}
            </p>
          )}
          {!props.demo && <p className="muted small">Uses 1 Google place search plus travel times for up to {CANDIDATES} places per person.</p>}
        </section>

        {state.rows.length > 0 && (
          <section className="section" ref={resultsRef}>
            <div className="meet-map">
              <MapComp
                results={results}
                selectedId={selectedId}
                onSelect={setSelectedId}
                userLoc={null}
                center={state.center ?? state.origins[0].location}
                onBounds={() => {}}
                onFitted={() => {}}
                fitKey={state.fitKey}
                people={state.origins}
                recenterKey={0}
              />
            </div>
            <div className="row spread">
              <h2>Fairest places</h2>
              <label className="small">
                Sort{' '}
                <select value={state.sort} onChange={(e) => setState({ ...state, sort: e.target.value as MeetSort })}>
                  <option value="fair">Fairest</option>
                  <option value="quick">Least total travel</option>
                  <option value="rating">Rating</option>
                  {state.searchedKeywords.length > 0 && <option value="match">Best review match</option>}
                </select>
              </label>
            </div>
            {results.map(({ place, analysis, row }, idx) => {
              const praised = praisedDishes(place);
              return (
                <article key={place.id} className={`place-card meet-card${selectedId === place.id ? ' selected' : ''}`} onClick={() => setSelectedId(place.id)}>
                  <div className="pc-head">
                    <h3>
                      {idx === 0 && state.sort === 'fair' && <span title="Fairest">🏆 </span>}
                      {place.name}
                    </h3>
                  </div>
                  <div className="pc-meta">
                    <Stars rating={place.rating} />
                    {place.ratingCount != null && <span className="muted">({place.ratingCount.toLocaleString()})</span>}
                    {place.type && <span className="muted">· {place.type}</span>}
                  </div>
                  <div className="pc-meta">
                    <OpenLabel r={{ place, analysis }} />
                  </div>
                  <MatchBadge r={{ place, analysis }} />
                  {praised.length > 0 && (
                    <div className="known-for small">
                      🍽️ Praised: {praised.map((d) => `${d.dish} ${toneIcon.positive}${d.positive}`).join(', ')}
                    </div>
                  )}
                  <div className="times" role="table" aria-label={`Travel times to ${place.name}`}>
                    {row.fair.times.map((t, i) => (
                      <div key={i} className="t-row" role="row">
                        <span role="cell" className="t-name">
                          <b>{LETTERS[i]}</b> {state.names[i]} {MODE_ICON[state.modes[i]]}
                        </span>
                        <span role="cell" className="t-bar">
                          <span style={{ width: `${(t / maxTime) * 100}%` }} className={t === row.fair.max ? 'longest' : ''} />
                        </span>
                        <span role="cell" className="t-min">
                          {row.estimated ? '≈' : ''}
                          {formatMinutes(t)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="small muted">
                    Everyone within {formatMinutes(row.fair.max)} · difference {formatMinutes(row.fair.spread)}
                    {row.estimated && ' · ≈ estimated'}
                  </div>
                  <button
                    className="btn link"
                    onClick={(e) => {
                      e.stopPropagation();
                      props.onOpen(place);
                    }}
                  >
                    Details →
                  </button>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
