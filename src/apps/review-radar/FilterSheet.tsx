import {
  DISTANCE_OPTIONS,
  FEATURE_OPTIONS,
  PRICE_LEVELS,
  priceSymbols,
  RATING_OPTIONS,
  REVIEW_COUNT_OPTIONS,
  type Filters,
} from './filters';
import { formatDistance } from './geo';

export type Sort = 'match' | 'mentions' | 'rating' | 'count' | 'distance';

export const SORT_OPTIONS: [Sort, string][] = [
  ['match', 'Best match'],
  ['mentions', 'Most mentions'],
  ['rating', 'Rating'],
  ['count', 'Most reviewed'],
  ['distance', 'Nearest'],
];

interface Props {
  filters: Filters;
  setFilters: (f: Filters) => void;
  sort: Sort;
  setSort: (s: Sort) => void;
  areaOnly: boolean;
  setAreaOnly: (v: boolean) => void;
  wide: boolean;
  setWide: (v: boolean) => void;
  keywordCount: number;
  hasUserLoc: boolean;
  hasResults: boolean;
  matchCount: number;
  needsSearch: boolean;
  onApply: (search: boolean) => void;
  onReset: () => void;
}

function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={String(v)} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function FilterSheet(p: Props) {
  const f = p.filters;
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => p.setFilters({ ...f, [k]: v });
  const toggleIn = (k: 'prices' | 'features', v: string) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]);

  return (
    <div className="sheet-backdrop" onClick={() => p.onApply(false)}>
      <section className="sheet" role="dialog" aria-label="Filters" onClick={(e) => e.stopPropagation()}>
        <header className="row spread sheet-head">
          <h2>Filters</h2>
          <button className="btn link" onClick={p.onReset}>
            Reset
          </button>
        </header>

        <div className="sheet-body">
          <h3>Sort by</h3>
          <Seg label="Sort by" value={p.sort} onChange={p.setSort} options={SORT_OPTIONS.filter(([s]) => (s === 'distance' ? p.hasUserLoc : s === 'mentions' ? p.keywordCount > 0 : true))} />

          <h3>Rating</h3>
          <Seg label="Minimum rating" value={f.minRating} onChange={(v) => set('minRating', v)} options={RATING_OPTIONS.map((r) => [r, r ? `★ ${r}+` : 'Any'])} />

          <h3>Price</h3>
          <div className="chips">
            {PRICE_LEVELS.map((lvl) => (
              <button key={lvl} className={`chip${f.prices.includes(lvl) ? ' on' : ''}`} aria-pressed={f.prices.includes(lvl)} onClick={() => toggleIn('prices', lvl)}>
                {priceSymbols(lvl)}
              </button>
            ))}
            <span className="muted small">{f.prices.length ? 'Places without a price are hidden' : 'Any price'}</span>
          </div>

          <h3>Number of reviews</h3>
          <Seg label="Minimum reviews" value={f.minReviews} onChange={(v) => set('minReviews', v)} options={REVIEW_COUNT_OPTIONS.map((n) => [n, n ? `${n}+` : 'Any'])} />

          <h3>Distance from me</h3>
          {p.hasUserLoc ? (
            <Seg label="Maximum distance" value={f.maxDistance} onChange={(v) => set('maxDistance', v)} options={DISTANCE_OPTIONS.map((m) => [m, m ? `≤ ${formatDistance(m)}` : 'Any'])} />
          ) : (
            <p className="muted small">Turn on location (📍) to filter by distance.</p>
          )}

          <h3>Open & status</h3>
          <label className="switch">
            <input type="checkbox" checked={f.openNow} onChange={(e) => set('openNow', e.target.checked)} /> 🕒 Open now
          </label>
          <label className="switch">
            <input type="checkbox" checked={f.hideClosed} onChange={(e) => set('hideClosed', e.target.checked)} /> Hide temporarily / permanently closed
          </label>

          <h3>Must have</h3>
          <div className="chips">
            {FEATURE_OPTIONS.map((x) => (
              <button key={x.label} className={`chip${f.features.includes(x.label) ? ' on' : ''}`} aria-pressed={f.features.includes(x.label)} onClick={() => toggleIn('features', x.label)}>
                {x.icon} {x.label}
              </button>
            ))}
          </div>
          {f.features.length > 0 && <p className="muted small">Only places where Google lists every selected feature are shown.</p>}

          {p.keywordCount > 0 && (
            <>
              <h3>Keyword matches</h3>
              <label className="switch">
                <input type="checkbox" checked={f.confirmedOnly} onChange={(e) => set('confirmedOnly', e.target.checked)} /> ✔ Only confirmed in reviews or summary
              </label>
              {p.keywordCount > 1 && (
                <label className="switch">
                  <input type="checkbox" checked={f.matchAll} onChange={(e) => set('matchAll', e.target.checked)} /> Must mention all keywords
                </label>
              )}
            </>
          )}

          <h3>Search scope</h3>
          <label className="switch">
            <input type="checkbox" checked={p.areaOnly} onChange={(e) => p.setAreaOnly(e.target.checked)} /> 🔲 Only inside the visible map area
          </label>
          <label className="switch">
            <input type="checkbox" checked={p.wide} onChange={(e) => p.setWide(e.target.checked)} /> 🔭 Wide scan (also checks places not tagged with the keyword; 2 requests)
          </label>
        </div>

        <footer className="sheet-foot">
          {p.hasResults && !p.needsSearch ? (
            <button className="btn primary" onClick={() => p.onApply(false)}>
              Show {p.matchCount} place{p.matchCount === 1 ? '' : 's'}
            </button>
          ) : (
            <button className="btn primary" onClick={() => p.onApply(true)}>
              🔎 Search with these filters
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
