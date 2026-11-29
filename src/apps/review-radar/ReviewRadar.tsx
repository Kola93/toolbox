import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { goBack, navigate } from '../../nav';
import { KEYS, useStore } from '../../storage';
import { useHashPath } from '../../useHashPath';
import { analyzePlace } from './analysis';
import { Compare } from './Compare';
import { DemoPlaceProvider } from './demo';
import { distanceMeters, estimateWalkMinutes, formatDistance, type LatLng } from './geo';
import { friendlyError, GooglePlaceProvider, loadGoogleMaps, onMapsAuthFailure } from './google';
import { buildMatchers, parseKeywords } from './keywords';
import { DemoMapView, GoogleMapView, type Result } from './MapView';
import { activeFilterCount, applyFilters, DEFAULT_FILTERS, FEATURE_OPTIONS, priceSymbols, serverFiltersLoosened, type Filters } from './filters';
import { areaDishes } from './dishes';
import { MeetFair, DEFAULT_PEOPLE, EMPTY_MEET, type MeetState } from './MeetFair';
import type { MeetPerson } from './meet';
import { toneIcon } from './tone';
import { FilterSheet, type Sort, SORT_OPTIONS } from './FilterSheet';
import { PlaceCard } from './PlaceCard';
import { PlaceDetails } from './PlaceDetails';
import { DEFAULT_LISTS, newListId, toggleInList, type SavedList } from './saved';
import { HistoryView, SavedView, type HistoryEntry } from './SavedHistory';
import type { Area, Bounds, PlaceInfo, PlaceProvider } from './types';
import './review-radar.css';

const BASE = '/app/review-radar';
const FALLBACK_CENTER: LatLng = { lat: 51.5072, lng: -0.1276 };
const KEYWORD_SUGGESTIONS = ['gluten free', 'vegan', 'quiet', 'wifi', 'dog friendly', 'kids', 'parking', 'live music', 'view', 'cheap'];
const MAX_COMPARE = 3;
const MAX_HISTORY = 30;

type Tab = 'map' | 'list' | 'saved' | 'history';

interface Form {
  what: string;
  keywords: string;
  where: string;
  areaOnly: boolean;
  wide: boolean;
}

const DEFAULT_FORM: Form = { what: 'restaurant', keywords: '', where: '', areaOnly: true, wide: false };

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
  const [storedFilters, setFilters] = useStore<Filters>(KEYS.filters, DEFAULT_FILTERS);
  const filters = useMemo(() => ({ ...DEFAULT_FILTERS, ...storedFilters }), [storedFilters]);
  const [searchedFilters, setSearchedFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [searchedScope, setSearchedScope] = useState({ areaOnly: DEFAULT_FORM.areaOnly, wide: DEFAULT_FORM.wide });
  const [showFilters, setShowFilters] = useState(false);
  const [area, setArea] = useState<Bounds>();
  const areaCache = useRef(new Map<string, Area | null>());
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
  const [meetPeople, setMeetPeople] = useStore<MeetPerson[]>(KEYS.meetPeople, DEFAULT_PEOPLE);
  const [meet, setMeet] = useState<MeetState>(EMPTY_MEET);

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
    const r = applyFilters(results, filters, matchers.length);
    const by: Record<Sort, (a: Result, b: Result) => number> = {
      match: (a, b) => b.analysis.score - a.analysis.score,
      mentions: (a, b) => b.analysis.reviewHits - a.analysis.reviewHits || b.analysis.score - a.analysis.score,
      rating: (a, b) => (b.place.rating ?? 0) - (a.place.rating ?? 0) || (b.place.ratingCount ?? 0) - (a.place.ratingCount ?? 0),
      count: (a, b) => (b.place.ratingCount ?? 0) - (a.place.ratingCount ?? 0),
      distance: (a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity),
    };
    return [...r].sort(by[sort]);
  }, [results, matchers, filters, sort]);
  const topDishes = useMemo(() => areaDishes(shown.map((r) => r.place)), [shown]);

  const movedFrom = (b: Bounds, s: Bounds) => {
    const dx = Math.abs((b.east + b.west) / 2 - (s.east + s.west) / 2) / Math.max(1e-6, s.east - s.west);
    const dy = Math.abs((b.north + b.south) / 2 - (s.north + s.south) / 2) / Math.max(1e-6, s.north - s.south);
    const zoom = Math.abs((b.north - b.south) / Math.max(1e-6, s.north - s.south) - 1);
    return dx > 0.25 || dy > 0.25 || zoom > 0.4;
  };
  const onBounds = useCallback((b: Bounds) => {
    boundsRef.current = b;
    const s = searchedBoundsRef.current;
    if (s) setMoved(movedFrom(b, s));
  }, []);
  // The map re-framed itself around the results; treat that view as the searched one.
  const onFitted = useCallback((b: Bounds) => {
    boundsRef.current = b;
    searchedBoundsRef.current = b;
    setMoved(false);
  }, []);

  const resolveArea = async (query: string): Promise<Area | null> => {
    const k = query.trim().toLowerCase();
    if (!areaCache.current.has(k)) areaCache.current.set(k, await provider!.findArea(query.trim()));
    return areaCache.current.get(k) ?? null;
  };

  const runSearch = async (f: Form, bounds = boundsRef.current, flt: Filters = filters) => {
    if (!provider) return;
    const keywords = parseKeywords(f.keywords);
    setLoading(true);
    setError('');
    hasSearched.current = true;
    try {
      let target: Area | null = null;
      if (f.where.trim()) {
        target = await resolveArea(f.where);
        if (!target) {
          setError(`Couldn't find “${f.where.trim()}”. Try a city, neighbourhood or address.`);
          return;
        }
        bounds = target.bounds;
        setCenter(target.center);
      }
      const found = await provider.search({
        what: f.what,
        keywords,
        bounds,
        areaOnly: f.areaOnly,
        openNow: flt.openNow,
        minRating: flt.minRating,
        priceLevels: flt.prices,
        wide: f.wide,
      });
      setPlaces(found);
      setSearchedKeywords(keywords);
      setSearchedFilters(flt);
      setSearchedScope({ areaOnly: f.areaOnly, wide: f.wide });
      setSelectedId(undefined);
      // Frame the searched area when it isn't the current view (a "Where?" place or a history entry).
      setArea(target?.bounds ?? (bounds !== boundsRef.current ? bounds : undefined));
      setFitKey((k) => k + 1);
      searchedBoundsRef.current = bounds;
      setMoved(false);
      if (found.length === 0)
        setError(f.areaOnly ? 'No places found in this area. Zoom out, try another “Where?”, or turn off “Only inside the visible map area” in Filters.' : 'No places found.');
      const m = buildMatchers(keywords);
      const confirmedCount = found.filter((p) => analyzePlace(p, m).status === 'confirmed').length;
      setHistory((h) =>
        [
          {
            id: Date.now().toString(36),
            at: new Date().toISOString(),
            what: f.what,
            keywords: f.keywords,
            where: target?.name,
            areaOnly: f.areaOnly,
            openNow: flt.openNow,
            minRating: flt.minRating,
            filters: flt,
            bounds,
            resultCount: found.length,
            confirmedCount,
          },
          ...h.filter((x) => !(x.what === f.what && x.keywords === f.keywords && (x.where ?? '') === (target?.name ?? ''))),
        ].slice(0, MAX_HISTORY),
      );
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  };

  const searchHere = () => {
    const f = { ...form, where: '' };
    setForm(f);
    runSearch(f);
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

  const confirmed = results.filter((r) => r.analysis.status === 'confirmed').length;
  const MapComp = demo ? DemoMapView : GoogleMapView;
  const filterCount = activeFilterCount(filters);
  const needsSearch =
    places.length > 0 &&
    (serverFiltersLoosened(filters, searchedFilters) || searchedScope.areaOnly !== form.areaOnly || searchedScope.wide !== form.wide);
  const hiddenByFilters = results.length - shown.length;
  const featureIcon = (label: string) => FEATURE_OPTIONS.find((x) => x.label === label)?.icon ?? '';
  const activeChips: { key: string; label: string; clear: Partial<Filters> }[] = [
    ...(filters.minReviews ? [{ key: 'rev', label: `${filters.minReviews}+ reviews`, clear: { minReviews: 0 } }] : []),
    ...(filters.maxDistance ? [{ key: 'dist', label: `≤ ${formatDistance(filters.maxDistance)}`, clear: { maxDistance: 0 } }] : []),
    ...filters.features.map((x) => ({ key: x, label: `${featureIcon(x)} ${x}`, clear: { features: filters.features.filter((y) => y !== x) } })),
    ...(!filters.hideClosed ? [{ key: 'closed', label: 'Incl. closed', clear: { hideClosed: true } }] : []),
    ...(filters.confirmedOnly && matchers.length ? [{ key: 'conf', label: '✔ Confirmed', clear: { confirmedOnly: false } }] : []),
    ...(filters.matchAll && matchers.length > 1 ? [{ key: 'all', label: 'All keywords', clear: { matchAll: false } }] : []),
  ];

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
        <button className="chip small" onClick={() => navigate(`${BASE}/meet`)} aria-label="Meet Fair: find a fair meeting place for a group">
          👥 Meet
        </button>
        <button
          className="icon-btn"
          aria-label="Use my location"
          onClick={() => {
            set('where', '');
            locate(true);
          }}
        >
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
        <div className="where">
          <input
            className="input"
            aria-label="Where? City, neighbourhood or address. Leave empty to search the visible map"
            placeholder="📍 Where? (empty = visible map)"
            value={form.where}
            onChange={(e) => set('where', e.target.value)}
            enterKeyHint="search"
          />
          {form.where && (
            <button type="button" className="icon-btn small clear" aria-label="Clear where" onClick={() => set('where', '')}>
              ✕
            </button>
          )}
        </div>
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
        <button className={`chip filter-btn${filterCount ? ' on' : ''}`} onClick={() => setShowFilters(true)} aria-label={`Filters, ${filterCount} active`}>
          ⚙️ Filters{filterCount ? ` · ${filterCount}` : ''}
        </button>
        <button className={`chip${filters.openNow ? ' on' : ''}`} aria-pressed={filters.openNow} onClick={() => setFilters({ ...filters, openNow: !filters.openNow })}>
          🕒 Open now
        </button>
        <button className={`chip${filters.minRating ? ' on' : ''}`} aria-pressed={filters.minRating >= 4} onClick={() => setFilters({ ...filters, minRating: filters.minRating ? 0 : 4 })}>
          ★ {filters.minRating || 4}+
        </button>
        {filters.prices.length > 0 && (
          <button className="chip on" onClick={() => setFilters({ ...filters, prices: [] })} aria-label="Clear price filter">
            {filters.prices.map(priceSymbols).join(' / ')} ✕
          </button>
        )}
        {activeChips.map((c) => (
          <button key={c.key} className="chip on" onClick={() => setFilters({ ...filters, ...c.clear })} aria-label={`Remove filter ${c.label}`}>
            {c.label} ✕
          </button>
        ))}
        {filterCount === 0 && (
          <button className="chip ghost" onClick={() => setShowFilters(true)}>
            € Price · 💬 Reviews · 🌿 Features…
          </button>
        )}
      </div>
      {(hiddenByFilters > 0 || needsSearch) && (
        <div className="filter-note small">
          {hiddenByFilters > 0 && (
            <span>
              {hiddenByFilters} of {results.length} hidden by filters{' '}
              <button className="btn link" onClick={() => setFilters(DEFAULT_FILTERS)}>
                Clear
              </button>
            </span>
          )}
          {needsSearch && (
            <button className="btn link" onClick={() => runSearch(form)} disabled={loading}>
              🔄 Search again for more matches
            </button>
          )}
        </div>
      )}
      {showFilters && (
        <FilterSheet
          filters={filters}
          setFilters={setFilters}
          sort={sort}
          setSort={setSort}
          areaOnly={form.areaOnly}
          setAreaOnly={(v) => set('areaOnly', v)}
          wide={form.wide}
          setWide={(v) => set('wide', v)}
          keywordCount={matchers.length || parseKeywords(form.keywords).length}
          hasUserLoc={!!userLoc}
          hasResults={places.length > 0}
          matchCount={shown.length}
          needsSearch={needsSearch}
          onApply={(search) => {
            setShowFilters(false);
            if (search && sub !== '/meet') runSearch(form);
          }}
          onReset={() => {
            setFilters(DEFAULT_FILTERS);
            setSort('match');
          }}
        />
      )}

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
              onFitted={onFitted}
              fitKey={fitKey}
              area={area}
              recenterKey={recenterKey}
            />
          ) : (
            <div className="center-msg">{mapsState === 'error' ? '⚠️ Map unavailable' : 'Loading map…'}</div>
          )}
          {moved && provider && (
            <button className="btn floating top" onClick={searchHere} disabled={loading}>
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
                      {SORT_OPTIONS.map(([s, label]) => (
                        <option key={s} value={s} disabled={s === 'distance' && !userLoc}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {topDishes.length > 0 && (
                  <details className="area-dishes">
                    <summary>
                      🍽️ <b>Top dishes in these results</b>{' '}
                      <span className="muted small">
                        {topDishes
                          .slice(0, 3)
                          .map((d) => d.dish)
                          .join(', ')}
                        …
                      </span>
                    </summary>
                    <ul>
                      {topDishes.map((d) => (
                        <li key={d.dish}>
                          <div className="row spread">
                            <span>
                              <b>{d.dish}</b>{' '}
                              <span className="muted small">
                                {d.places.length} place{d.places.length === 1 ? '' : 's'} · {toneIcon.positive}
                                {d.positive} {toneIcon.negative}
                                {d.negative}
                              </span>
                            </span>
                            <button
                              className="btn link small"
                              disabled={!provider || loading}
                              onClick={() => {
                                const f = { ...form, keywords: d.dish };
                                setForm(f);
                                runSearch(f);
                              }}
                            >
                              🔎 Search “{d.dish}”
                            </button>
                          </div>
                          <div className="chips">
                            {d.places.slice(0, 4).map(({ place, stat }) => (
                              <button key={place.id} className="chip small" onClick={() => openPlace(place.id)}>
                                {place.name}
                                {stat.positive > 0 && ` ${toneIcon.positive}${stat.positive}`}
                                {stat.negative > 0 && ` ${toneIcon.negative}${stat.negative}`}
                                {stat.positive + stat.negative === 0 && ` ${toneIcon.neutral}`}
                              </button>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ul>
                    <p className="muted small">Based on up to 5 recent reviews per place.</p>
                  </details>
                )}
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
              const f: Form = { what: h.what, keywords: h.keywords, where: '', areaOnly: h.areaOnly, wide: false };
              const flt: Filters = h.filters ? { ...DEFAULT_FILTERS, ...h.filters } : { ...filters, openNow: h.openNow, minRating: h.minRating };
              setForm(f);
              setFilters(flt);
              setTab('map');
              setCenter(h.bounds ? { lat: (h.bounds.north + h.bounds.south) / 2, lng: (h.bounds.east + h.bounds.west) / 2 } : centerRef.current);
              runSearch(f, h.bounds, flt);
            }}
          />
        )}
      </main>

      {compareIds.length > 0 && !detailId && sub !== '/compare' && sub !== '/meet' && (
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

      {sub === '/meet' && provider && (
        <MeetFair
          provider={provider}
          demo={demo}
          userLoc={userLoc}
          defaultWhat={form.what || 'café'}
          defaultKeywords={form.keywords}
          filters={filters}
          people={meetPeople}
          setPeople={setMeetPeople}
          state={meet}
          setState={setMeet}
          onOpen={(p) => {
            setExtraPlaces((x) => ({ ...x, [p.id]: p }));
            openPlace(p.id);
          }}
          onEditFilters={() => setShowFilters(true)}
          onClose={() => goBack(BASE)}
        />
      )}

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
