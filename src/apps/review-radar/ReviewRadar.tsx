import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { goBack, navigate } from '../../nav';
import { KEYS, useStore } from '../../storage';
import { useHashPath } from '../../useHashPath';
import { analyzePlace } from './analysis';
import { Compare } from './Compare';
import { DemoPlaceProvider } from './demo';
import { distanceMeters, estimateWalkMinutes, type LatLng } from './geo';
import { friendlyError, GooglePlaceProvider, loadGoogleMaps, onMapsAuthFailure } from './google';
import { buildMatchers, parseKeywords } from './keywords';
import { DemoMapView, GoogleMapView, type Result } from './MapView';
import { PlaceCard } from './PlaceCard';
import { PlaceDetails } from './PlaceDetails';
import { DEFAULT_LISTS, newListId, toggleInList, type SavedList } from './saved';
import { HistoryView, SavedView, type HistoryEntry } from './SavedHistory';
import type { Bounds, PlaceInfo, PlaceProvider } from './types';
import './review-radar.css';

const BASE = '/app/review-radar';
const FALLBACK_CENTER: LatLng = { lat: 51.5072, lng: -0.1276 };
const PRICE_LEVELS = ['INEXPENSIVE', 'MODERATE', 'EXPENSIVE', 'VERY_EXPENSIVE'];
const RATING_STEPS = [0, 3.5, 4, 4.5];
const KEYWORD_SUGGESTIONS = ['gluten free', 'vegan', 'quiet', 'wifi', 'dog friendly', 'kids', 'parking', 'live music', 'view', 'cheap'];
const MAX_COMPARE = 3;
const MAX_HISTORY = 30;

type Tab = 'map' | 'list' | 'saved' | 'history';
type Sort = 'match' | 'mentions' | 'rating' | 'count' | 'distance';

interface Form {
  what: string;
  keywords: string;
  openNow: boolean;
  minRating: number;
  maxPrice: number;
  areaOnly: boolean;
  wide: boolean;
}

const DEFAULT_FORM: Form = { what: 'restaurant', keywords: '', openNow: false, minRating: 0, maxPrice: 0, areaOnly: true, wide: false };

export default function ReviewRadar() {
  const [apiKey] = useStore(KEYS.apiKey, '');
  const [demo, setDemo] = useStore(KEYS.demo, false);
  const [lists, setLists] = useStore<SavedList[]>(KEYS.saved, DEFAULT_LISTS);
  const [history, setHistory] = useStore<HistoryEntry[]>(KEYS.history, []);
  const path = useHashPath();
  const sub = path.startsWith(BASE) ? path.slice(BASE.length) : '';

  const [mapsState, setMapsState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [mapsError, setMapsError] = useState('');
  useEffect(() => {
    if (demo || !apiKey) return;
    setMapsState('loading');
    loadGoogleMaps(apiKey)
      .then(() => setMapsState('ready'))
      .catch((e: Error) => {
        setMapsState('error');
        setMapsError(e.message);
      });
    return onMapsAuthFailure(() => {
      setMapsState('error');
      setMapsError('Google rejected the API key. Check the key, its website restrictions, and that Maps JavaScript API is enabled.');
    });
  }, [apiKey, demo]);

  const [userLoc, setUserLoc] = useState<LatLng | null>(null);
  const [locError, setLocError] = useState('');
  const [center, setCenter] = useState<LatLng>(FALLBACK_CENTER);
  const [recenterKey, setRecenterKey] = useState(0);
  const centerRef = useRef(center);
  centerRef.current = center;
  const hasSearched = useRef(false);

  const locate = useCallback((recenter: boolean) => {
    const fail = (msg: string) => {
      if (demo) {
        // Demo mode: pretend the user stands just south-west of the map center so distances can be previewed.
        setUserLoc({ lat: centerRef.current.lat - 0.004, lng: centerRef.current.lng - 0.005 });
        setLocError('');
      } else setLocError(msg);
    };
    if (!navigator.geolocation) {
      fail('Location not available on this device');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLoc(loc);
        setLocError('');
        if (recenter || !hasSearched.current) {
          setCenter(loc);
          setRecenterKey((k) => k + 1);
        }
      },
      (err) => fail(err.code === err.PERMISSION_DENIED ? 'Location permission denied' : 'Could not get your location'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }, [demo]);
  useEffect(() => locate(false), [locate]);

  const provider: PlaceProvider | null = useMemo(() => {
    if (demo) return new DemoPlaceProvider(() => centerRef.current);
    if (mapsState === 'ready') return new GooglePlaceProvider();
    return null;
  }, [demo, mapsState]);

  const [form, setForm] = useState<Form>(DEFAULT_FORM);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const [matchAll, setMatchAll] = useState(false);
  const [confirmedOnly, setConfirmedOnly] = useState(false);
  const boundsRef = useRef<Bounds | undefined>(undefined);
  const searchedBoundsRef = useRef<Bounds | undefined>(undefined);
  const [moved, setMoved] = useState(false);

  const [places, setPlaces] = useState<PlaceInfo[]>([]);
  const [searchedKeywords, setSearchedKeywords] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fitKey, setFitKey] = useState(0);
  const [tab, setTab] = useState<Tab>('map');
  const [sort, setSort] = useState<Sort>('match');
  const [selectedId, setSelectedId] = useState<string>();
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [extraPlaces, setExtraPlaces] = useState<Record<string, PlaceInfo>>({});

  const matchers = useMemo(() => buildMatchers(searchedKeywords), [searchedKeywords]);
  const toResult = useCallback(
    (p: PlaceInfo): Result => ({
      place: p,
      analysis: analyzePlace(p, matchers),
      distance: userLoc ? distanceMeters(userLoc, p.location) : undefined,
    }),
    [matchers, userLoc],
  );
  const results = useMemo(() => places.map(toResult), [places, toResult]);

  const shown = useMemo(() => {
    let r = results;
    if (matchers.length > 1 && matchAll) r = r.filter((x) => x.analysis.coversAll);
    if (matchers.length && confirmedOnly) r = r.filter((x) => x.analysis.status === 'confirmed' || x.analysis.status === 'summary');
    const by: Record<Sort, (a: Result, b: Result) => number> = {
      match: (a, b) => b.analysis.score - a.analysis.score,
      mentions: (a, b) => b.analysis.reviewHits - a.analysis.reviewHits || b.analysis.score - a.analysis.score,
      rating: (a, b) => (b.place.rating ?? 0) - (a.place.rating ?? 0),
      count: (a, b) => (b.place.ratingCount ?? 0) - (a.place.ratingCount ?? 0),
      distance: (a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity),
    };
    return [...r].sort(by[sort]);
  }, [results, matchers, matchAll, confirmedOnly, sort]);

  const onBounds = useCallback((b: Bounds) => {
    boundsRef.current = b;
    const s = searchedBoundsRef.current;
    if (s) {
      const dx = Math.abs((b.east + b.west) / 2 - (s.east + s.west) / 2) / Math.max(1e-6, s.east - s.west);
      const dy = Math.abs((b.north + b.south) / 2 - (s.north + s.south) / 2) / Math.max(1e-6, s.north - s.south);
      const zoom = Math.abs((b.north - b.south) / Math.max(1e-6, s.north - s.south) - 1);
      setMoved(dx > 0.25 || dy > 0.25 || zoom > 0.4);
    }
  }, []);

  const runSearch = async (f: Form, bounds = boundsRef.current) => {
    if (!provider) return;
    const keywords = parseKeywords(f.keywords);
    setLoading(true);
    setError('');
    hasSearched.current = true;
    try {
      const found = await provider.search({
        what: f.what,
        keywords,
        bounds,
        areaOnly: f.areaOnly,
        openNow: f.openNow,
        minRating: f.minRating,
        priceLevels: f.maxPrice ? PRICE_LEVELS.slice(0, f.maxPrice) : [],
        wide: f.wide,
      });
      setPlaces(found);
      setSearchedKeywords(keywords);
      setSelectedId(undefined);
      setFitKey((k) => k + 1);
      searchedBoundsRef.current = bounds;
      setMoved(false);
      if (found.length === 0) setError(f.areaOnly ? 'No places found in this map area. Zoom out or turn off “This area only”.' : 'No places found.');
      const m = buildMatchers(keywords);
      const confirmedCount = found.filter((p) => analyzePlace(p, m).status === 'confirmed').length;
      setHistory((h) =>
        [
          { id: Date.now().toString(36), at: new Date().toISOString(), ...f, bounds, resultCount: found.length, confirmedCount },
          ...h.filter((x) => !(x.what === f.what && x.keywords === f.keywords)),
        ].slice(0, MAX_HISTORY),
      );
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  };

  const selectOnMap = (id: string) => {
    setSelectedId(id);
    requestAnimationFrame(() => document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }));
  };
  const openPlace = (id: string) => navigate(`${BASE}/place/${encodeURIComponent(id)}`);
  const toggleCompare = (id: string) =>
    setCompareIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= MAX_COMPARE ? [...ids.slice(1), id] : [...ids, id]));

  const findPlace = (id: string) => places.find((p) => p.id === id) ?? extraPlaces[id];
  const detailId = sub.startsWith('/place/') ? decodeURIComponent(sub.slice('/place/'.length)) : undefined;
  const [detailError, setDetailError] = useState('');
  useEffect(() => {
    if (!detailId || !provider || findPlace(detailId)) return;
    setDetailError('');
    provider
      .fetchPlace(detailId)
      .then((p) => setExtraPlaces((x) => ({ ...x, [p.id]: p })))
      .catch((e) => setDetailError(friendlyError(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailId, provider]);

  const detailPlace = detailId ? findPlace(detailId) : undefined;
  const compareResults = compareIds.map(findPlace).filter((p): p is PlaceInfo => !!p).map(toResult);

  if (!demo && !apiKey) {
    return (
      <div className="page">
        <header className="bar">
          <button className="icon-btn" aria-label="Back" onClick={() => navigate('/')}>
            ←
          </button>
          <h1>🗺️ Review Radar</h1>
        </header>
        <section className="card">
          <h2>Setup needed</h2>
          <p>Review Radar uses Google Places to read reviews. Add your Google Maps API key in Settings, or try it with sample data first.</p>
          <div className="row">
            <button className="btn primary" onClick={() => navigate('/settings')}>
              Open Settings
            </button>
            <button className="btn" onClick={() => setDemo(true)}>
              Try demo mode
            </button>
          </div>
        </section>
      </div>
    );
  }

  const ratingLabel = form.minRating ? `★ ${form.minRating}+` : '★ Any';
  const priceLabel = form.maxPrice ? `≤ ${'€'.repeat(form.maxPrice)}` : '€ Any';
  const confirmed = results.filter((r) => r.analysis.status === 'confirmed').length;
  const MapComp = demo ? DemoMapView : GoogleMapView;

  return (
    <div className="rr">
      <header className="bar">
        <button className="icon-btn" aria-label="Back to PocketDeck" onClick={() => navigate('/')}>
          ←
        </button>
        <h1>🗺️ Review Radar</h1>
        {demo && (
          <button className="chip small" onClick={() => setDemo(false)} title="Turn off demo mode">
            Demo ✕
          </button>
        )}
        <button className="icon-btn" aria-label="Use my location" onClick={() => locate(true)}>
          📍
        </button>
      </header>

      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
          runSearch(form);
        }}
      >
        <input
          className="input"
          aria-label="What are you looking for"
          placeholder="What? restaurant, café, hotel…"
          value={form.what}
          onChange={(e) => set('what', e.target.value)}
          enterKeyHint="search"
        />
        <input
          className="input"
          aria-label="Reviews mention keywords, comma separated"
          placeholder="Reviews mention… (comma separated)"
          value={form.keywords}
          onChange={(e) => set('keywords', e.target.value)}
          enterKeyHint="search"
        />
        <button className="btn primary" type="submit" disabled={!provider || loading}>
          {loading ? '…' : '🔎'}
        </button>
      </form>
      {!form.keywords && (
        <div className="chips scroll suggestions" aria-label="Keyword suggestions">
          {KEYWORD_SUGGESTIONS.map((k) => (
            <button
              key={k}
              className="chip small ghost"
              disabled={!provider || loading}
              onClick={() => {
                const f = { ...form, keywords: k };
                setForm(f);
                runSearch(f);
              }}
            >
              {k}
            </button>
          ))}
        </div>
      )}
      <div className="chips scroll filters">
        <button className={`chip${form.openNow ? ' on' : ''}`} aria-pressed={form.openNow} onClick={() => set('openNow', !form.openNow)}>
          🕒 Open now
        </button>
        <button
          className={`chip${form.minRating ? ' on' : ''}`}
          onClick={() => set('minRating', RATING_STEPS[(RATING_STEPS.indexOf(form.minRating) + 1) % RATING_STEPS.length])}
        >
          {ratingLabel}
        </button>
        <button className={`chip${form.maxPrice ? ' on' : ''}`} onClick={() => set('maxPrice', (form.maxPrice + 1) % 5)}>
          {priceLabel}
        </button>
        <button className={`chip${form.areaOnly ? ' on' : ''}`} aria-pressed={form.areaOnly} onClick={() => set('areaOnly', !form.areaOnly)}>
          🔲 This area only
        </button>
        {matchers.length > 0 && (
          <button className={`chip${confirmedOnly ? ' on' : ''}`} aria-pressed={confirmedOnly} onClick={() => setConfirmedOnly(!confirmedOnly)}>
            ✔ Confirmed only
          </button>
        )}
        {matchers.length > 1 && (
          <button className={`chip${matchAll ? ' on' : ''}`} aria-pressed={matchAll} onClick={() => setMatchAll(!matchAll)}>
            All keywords
          </button>
        )}
        <button
          className={`chip${form.wide ? ' on' : ''}`}
          aria-pressed={form.wide}
          onClick={() => set('wide', !form.wide)}
          title="Also searches without the keyword and checks reviews of those places (2 API calls)"
        >
          🔭 Wide scan
        </button>
      </div>

      <nav className="tabs" role="tablist">
        {(
          [
            ['map', '🗺️ Map'],
            ['list', `📋 List${places.length ? ` (${shown.length})` : ''}`],
            ['saved', '⭐ Saved'],
            ['history', '🕘 History'],
          ] as [Tab, string][]
        ).map(([t, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </nav>

      {(error || mapsError || locError) && (
        <div className="notice" role="status">
          {mapsError || error}
          {!mapsError && !error && locError && <span className="muted">{locError}. Distances are hidden.</span>}
        </div>
      )}

      <main className="rr-main">
        <div className="map-layer" hidden={tab !== 'map'}>
          {provider || demo ? (
            <MapComp
              results={shown}
              selectedId={selectedId}
              onSelect={selectOnMap}
              userLoc={userLoc}
              center={center}
              onBounds={onBounds}
              fitKey={fitKey}
              recenterKey={recenterKey}
            />
          ) : (
            <div className="center-msg">{mapsState === 'error' ? '⚠️ Map unavailable' : 'Loading map…'}</div>
          )}
          {moved && provider && (
            <button className="btn floating top" onClick={() => runSearch(form)} disabled={loading}>
              🔄 Search this area
            </button>
          )}
          {loading && <div className="loading-bar" aria-label="Searching" />}
          {shown.length > 0 && (
            <div className="carousel">
              {shown.map((r) => (
                <PlaceCard
                  key={r.place.id}
                  r={r}
                  compact
                  selected={r.place.id === selectedId}
                  walk={r.distance != null ? { minutes: estimateWalkMinutes(r.distance), estimated: true } : undefined}
                  onSelect={() => selectOnMap(r.place.id)}
                  onOpen={() => openPlace(r.place.id)}
                />
              ))}
            </div>
          )}
        </div>

        {tab === 'list' && (
          <div className="pane">
            {places.length === 0 ? (
              <p className="muted">Search to see results here.</p>
            ) : (
              <>
                <div className="row spread">
                  <span className="muted small">
                    {shown.length} places{matchers.length ? ` · ${confirmed} confirmed in reviews` : ''}
                  </span>
                  <label className="small">
                    Sort{' '}
                    <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                      <option value="match">Best match</option>
                      <option value="mentions">Most mentions</option>
                      <option value="rating">Rating</option>
                      <option value="count">Most reviewed</option>
                      <option value="distance" disabled={!userLoc}>
                        Distance
                      </option>
                    </select>
                  </label>
                </div>
                {shown.map((r) => (
                  <PlaceCard
                    key={r.place.id}
                    r={r}
                    walk={r.distance != null ? { minutes: estimateWalkMinutes(r.distance), estimated: true } : undefined}
                    inCompare={compareIds.includes(r.place.id)}
                    onToggleCompare={() => toggleCompare(r.place.id)}
                    onOpen={() => openPlace(r.place.id)}
                  />
                ))}
              </>
            )}
          </div>
        )}
        {tab === 'saved' && <SavedView lists={lists} setLists={setLists} userLoc={userLoc} onOpen={openPlace} />}
        {tab === 'history' && (
          <HistoryView
            history={history}
            onClear={() => setHistory([])}
            onRun={(h) => {
              const f: Form = { what: h.what, keywords: h.keywords, openNow: h.openNow, minRating: h.minRating, maxPrice: h.maxPrice, areaOnly: h.areaOnly, wide: false };
              setForm(f);
              setTab('map');
              runSearch(f, h.bounds);
            }}
          />
        )}
      </main>

      {compareIds.length > 0 && !detailId && sub !== '/compare' && (
        <div className="compare-tray">
          <button className="btn primary" onClick={() => navigate(`${BASE}/compare`)}>
            ⚖️ Compare ({compareIds.length}/{MAX_COMPARE})
          </button>
          <button className="icon-btn" aria-label="Clear compare" onClick={() => setCompareIds([])}>
            ✕
          </button>
        </div>
      )}

      {detailId &&
        provider &&
        (detailPlace ? (
          <PlaceDetails
            r={toResult(detailPlace)}
            matchers={matchers}
            userLoc={userLoc}
            provider={provider}
            lists={lists}
            onToggleSave={(listId) => setLists((ls) => toggleInList(ls, listId, detailPlace))}
            onCreateList={(name) => {
              const id = newListId();
              setLists((ls) => toggleInList([...ls, { id, name, places: [] }], id, detailPlace));
            }}
            inCompare={compareIds.includes(detailPlace.id)}
            onToggleCompare={() => toggleCompare(detailPlace.id)}
            onClose={() => goBack(BASE)}
          />
        ) : (
          <div className="overlay">
            <header className="bar">
              <button className="icon-btn" aria-label="Back" onClick={() => goBack(BASE)}>
                ←
              </button>
              <h1>Place</h1>
            </header>
            <div className="center-msg">{detailError || 'Loading…'}</div>
          </div>
        ))}

      {sub === '/compare' && provider && (
        <Compare
          results={compareResults}
          userLoc={userLoc}
          provider={provider}
          hasKeywords={matchers.length > 0}
          onOpen={openPlace}
          onRemove={toggleCompare}
          onClose={() => goBack(BASE)}
        />
      )}
    </div>
  );
}
