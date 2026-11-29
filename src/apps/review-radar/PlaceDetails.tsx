import { useEffect, useMemo, useState } from 'react';
import { STATUS_LABEL } from './analysis';
import { findDishes } from './dishes';
import { formatDistance, formatMinutes, type LatLng } from './geo';
import { Highlight, Stars } from './Highlight';
import { findMatches, type Matcher } from './keywords';
import type { Result } from './MapView';
import { MatchBadge, OpenLabel } from './PlaceCard';
import type { SavedList } from './saved';
import { toneIcon } from './tone';
import { PRICE_LABEL, type AttributeGroup, type PlaceProvider, type TravelInfo } from './types';

interface Props {
  r: Result;
  matchers: Matcher[];
  userLoc?: LatLng | null;
  provider: PlaceProvider;
  lists: SavedList[];
  onToggleSave: (listId: string) => void;
  onCreateList: (name: string) => void;
  inCompare: boolean;
  onToggleCompare: () => void;
  onClose: () => void;
}

const GROUP_ORDER: AttributeGroup[] = ['Service', 'Food & drink', 'Atmosphere', 'Accessibility', 'Parking', 'Payments'];

export function PlaceDetails({ r, matchers, userLoc, provider, lists, onToggleSave, onCreateList, inCompare, onToggleCompare, onClose }: Props) {
  const p = r.place;
  const a = r.analysis;
  const [travel, setTravel] = useState<{ walk?: TravelInfo; drive?: TravelInfo }>({});
  const [morePhotos, setMorePhotos] = useState(false);
  const [onlyMatching, setOnlyMatching] = useState(false);
  const [newList, setNewList] = useState('');
  const [shareMsg, setShareMsg] = useState('');

  useEffect(() => {
    if (!userLoc) return;
    let cancelled = false;
    Promise.all([provider.travel(userLoc, [p], 'WALKING'), provider.travel(userLoc, [p], 'DRIVING')]).then(([w, d]) => {
      if (!cancelled) setTravel({ walk: w[p.id], drive: d[p.id] });
    });
    return () => {
      cancelled = true;
    };
  }, [p, userLoc, provider]);

  const histogram = useMemo(() => {
    const h = [0, 0, 0, 0, 0];
    p.reviews.forEach((rv) => rv.rating && h[Math.round(rv.rating) - 1]++);
    return h;
  }, [p.reviews]);
  const maxH = Math.max(1, ...histogram);

  const reviewTone = useMemo(() => {
    const m = new Map<number, (typeof a.mentions)[number]['tone']>();
    a.mentions.forEach((x) => x.reviewIndex != null && !m.has(x.reviewIndex) && m.set(x.reviewIndex, x.tone));
    return m;
  }, [a.mentions]);

  const groups = GROUP_ORDER.map((g) => ({ g, items: p.attributes.filter((x) => x.group === g) })).filter((x) => x.items.length);
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${p.location.lat},${p.location.lng}&destination_place_id=${encodeURIComponent(p.id)}`;
  const mapsLink = p.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${encodeURIComponent(p.id)}`;

  const share = async () => {
    const text = `${p.name}${p.rating ? ` (★${p.rating})` : ''} – ${p.address ?? ''}`;
    try {
      if (navigator.share) await navigator.share({ title: p.name, text, url: mapsLink });
      else {
        await navigator.clipboard.writeText(`${text}\n${mapsLink}`);
        setShareMsg('Copied to clipboard');
      }
    } catch {
      /* user cancelled */
    }
  };

  const hero = p.photos[0];
  const dishes = useMemo(() => findDishes(p), [p]);
  const reviews = p.reviews.map((rv, i) => ({ rv, i, ranges: findMatches(rv.text, matchers) }));
  const shownReviews = onlyMatching ? reviews.filter((x) => x.ranges.length) : reviews;

  return (
    <div className="overlay" role="dialog" aria-label={p.name}>
      <header className="bar sticky">
        <button className="icon-btn" aria-label="Back" onClick={onClose}>
          ←
        </button>
        <h1 className="ellipsis">{p.name}</h1>
      </header>
      <div className="overlay-body">
        {hero && (
          <figure className="hero">
            <img src={hero.url(800)} alt={`Photo of ${p.name}`} loading="lazy" />
            {hero.attribution && <figcaption>📷 {hero.attribution}</figcaption>}
          </figure>
        )}
        {p.photos.length > 1 &&
          (morePhotos ? (
            <div className="photo-strip">
              {p.photos.slice(1, 8).map((ph, i) => (
                <img key={i} src={ph.url(300)} alt={`Photo ${i + 2} of ${p.name}`} loading="lazy" />
              ))}
            </div>
          ) : (
            <button className="btn link" onClick={() => setMorePhotos(true)}>
              Show {Math.min(7, p.photos.length - 1)} more photos
            </button>
          ))}

        <section className="section">
          <div className="pc-meta">
            <Stars rating={p.rating} />
            {p.ratingCount != null && <span className="muted">({p.ratingCount.toLocaleString()} ratings)</span>}
            {p.priceLevel && <span>· {PRICE_LABEL[p.priceLevel]}</span>}
            {p.priceRange && <span className="muted">· {p.priceRange} per person</span>}
          </div>
          {p.type && <div className="muted">{p.type}</div>}
          <div className="pc-meta">
            <OpenLabel r={r} />
          </div>
          {p.editorialSummary && <p>{p.editorialSummary}</p>}
          <div className="travel">
            {r.distance != null && <span>📏 {formatDistance(r.distance)}</span>}
            {travel.walk && (
              <span>
                🚶 {travel.walk.estimated ? '≈' : ''}
                {formatMinutes(travel.walk.minutes)}
              </span>
            )}
            {travel.drive && (
              <span>
                🚗 {travel.drive.estimated ? '≈' : ''}
                {formatMinutes(travel.drive.minutes)}
              </span>
            )}
            {!userLoc && <span className="muted">Enable location for travel times</span>}
            {(travel.walk?.estimated || travel.drive?.estimated) && <span className="muted small">≈ estimate</span>}
          </div>
        </section>

        <section className="actions">
          {p.phone && (
            <a className="btn" href={`tel:${p.phone.replace(/\s/g, '')}`}>
              📞 Call
            </a>
          )}
          {p.website && (
            <a className="btn" href={p.website} target="_blank" rel="noopener noreferrer">
              🌐 Website
            </a>
          )}
          <a className="btn" href={directions} target="_blank" rel="noopener noreferrer">
            🧭 Directions
          </a>
          <a className="btn" href={mapsLink} target="_blank" rel="noopener noreferrer">
            🗺️ Google Maps
          </a>
          <button className="btn" onClick={share}>
            📤 Share
          </button>
          <button className={`btn${inCompare ? ' on' : ''}`} onClick={onToggleCompare} aria-pressed={inCompare}>
            ⚖️ {inCompare ? 'In compare' : 'Compare'}
          </button>
        </section>
        {shareMsg && <p className="muted small">{shareMsg}</p>}

        <section className="section">
          <h2>Save to list</h2>
          <div className="chips">
            {lists.map((l) => {
              const on = l.places.some((x) => x.id === p.id);
              return (
                <button key={l.id} className={`chip${on ? ' on' : ''}`} onClick={() => onToggleSave(l.id)} aria-pressed={on}>
                  {on ? '✓ ' : ''}
                  {l.name}
                </button>
              );
            })}
          </div>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              if (newList.trim()) {
                onCreateList(newList.trim());
                setNewList('');
              }
            }}
          >
            <input className="input" placeholder="New list name" value={newList} onChange={(e) => setNewList(e.target.value)} />
            <button className="btn" type="submit">
              + Add list
            </button>
          </form>
        </section>

        {matchers.length > 0 && (
          <section className="section">
            <h2>Why it matched</h2>
            <MatchBadge r={r} />
            <p className="muted small">{STATUS_LABEL[a.status]}. Google shares only up to 5 reviews per place, so a “likely” place may still mention it in older reviews.</p>
            <div className="chips">
              {matchers.map((m) => (
                <span key={m.keyword} className={`chip static${a.keywordCounts[m.keyword] > 0 ? ' on' : ''}`}>
                  “{m.keyword}” · {a.keywordCounts[m.keyword] >= 1 ? `${a.keywordCounts[m.keyword]} reviews` : a.keywordCounts[m.keyword] > 0 ? 'summary' : 'not found'}
                </span>
              ))}
            </div>
            {a.mentions.map((m, i) => (
              <blockquote key={i} className={`mention tone-${m.tone}`}>
                <span aria-label={m.tone}>{toneIcon[m.tone]}</span> <Highlight text={m.snippet.text} ranges={m.snippet.ranges} />
                <cite>
                  {m.source === 'review' ? `— ${p.reviews[m.reviewIndex!]?.author}, ${p.reviews[m.reviewIndex!]?.rating ?? '?'}★` : m.source === 'summary' ? '— Google review summary' : '— Description'}
                </cite>
              </blockquote>
            ))}
          </section>
        )}

        {dishes.length > 0 && (
          <section className="section">
            <h2>🍽️ Dishes &amp; drinks in reviews</h2>
            <p className="muted small">From the {p.reviews.length} latest reviews Google shares. Tap a dish to read what people said.</p>
            {dishes.map((d) => (
              <details key={d.dish} className="dish">
                <summary>
                  <b>{d.dish}</b>
                  <span className="muted small">
                    {' '}
                    · {d.reviews} review{d.reviews === 1 ? '' : 's'} · {toneIcon.positive}
                    {d.positive} {toneIcon.negative}
                    {d.negative}
                  </span>
                </summary>
                {d.quotes.map((q, i) => (
                  <blockquote key={i} className={`mention tone-${q.tone}`}>
                    <span aria-label={q.tone}>{toneIcon[q.tone]}</span> <Highlight text={q.snippet.text} ranges={q.snippet.ranges} />
                    <cite>
                      — {p.reviews[q.reviewIndex]?.author}, {p.reviews[q.reviewIndex]?.rating ?? '?'}★
                    </cite>
                  </blockquote>
                ))}
              </details>
            ))}
          </section>
        )}

        {p.reviewSummary && (
          <section className="section">
            <h2>Review summary</h2>
            <p>{p.reviewSummary}</p>
            <p className="muted small">Summarized with Gemini by Google</p>
          </section>
        )}

        <section className="section">
          <h2>Ratings in latest reviews</h2>
          <div className="histogram" role="table" aria-label="Rating distribution of the reviews shown">
            {[5, 4, 3, 2, 1].map((s) => (
              <div key={s} className="h-row" role="row">
                <span role="cell">{s}★</span>
                <span className="h-bar" role="cell">
                  <span style={{ width: `${(histogram[s - 1] / maxH) * 100}%` }} />
                </span>
                <span role="cell" className="muted">
                  {histogram[s - 1]}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="section">
          <div className="row spread">
            <h2>Reviews ({p.reviews.length})</h2>
            {matchers.length > 0 && (
              <label className="switch small">
                <input type="checkbox" checked={onlyMatching} onChange={(e) => setOnlyMatching(e.target.checked)} />
                <span>Only matching</span>
              </label>
            )}
          </div>
          {shownReviews.length === 0 && <p className="muted">No reviews to show.</p>}
          {shownReviews.map(({ rv, i, ranges }) => (
            <article key={i} className="review">
              <header>
                {rv.authorPhoto && <img src={rv.authorPhoto} alt="" className="avatar" referrerPolicy="no-referrer" />}
                <b>{rv.author}</b>
                <span className="muted">
                  {rv.rating != null && ` · ${'★'.repeat(Math.round(rv.rating))}`} {rv.when && `· ${rv.when}`}
                </span>
                {reviewTone.has(i) && <span title={reviewTone.get(i)}>{toneIcon[reviewTone.get(i)!]}</span>}
              </header>
              <p>
                <Highlight text={rv.text} ranges={ranges} />
              </p>
            </article>
          ))}
          <a className="btn link" href={mapsLink} target="_blank" rel="noopener noreferrer">
            Read all reviews on Google Maps →
          </a>
        </section>

        {p.hours && (
          <section className="section">
            <h2>Opening hours</h2>
            <ul className="hours">
              {p.hours.weekdayDescriptions.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
            {p.secondaryHours?.map((s) => (
              <details key={s.type}>
                <summary>{s.type} hours</summary>
                <ul className="hours">
                  {s.weekdayDescriptions.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </details>
            ))}
          </section>
        )}

        {groups.length > 0 && (
          <section className="section">
            <h2>Amenities &amp; details</h2>
            {groups.map(({ g, items }) => (
              <div key={g} className="attr-group">
                <h3>{g}</h3>
                <div className="chips">
                  {items.map((x) => (
                    <span key={x.label} className={`chip static ${x.value ? 'yes' : 'no'}`}>
                      {x.icon} {x.value ? '' : 'No '}
                      {x.value ? x.label : x.label.toLowerCase()}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}

        {(p.evCharge || p.fuel) && (
          <section className="section">
            <h2>Fuel &amp; charging</h2>
            {p.evCharge && <p>🔌 {p.evCharge}</p>}
            {p.fuel && (
              <ul>
                {p.fuel.map((f) => (
                  <li key={f}>⛽ {f}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="section">
          <h2>Contact &amp; address</h2>
          {p.address && <p>📍 {p.address}</p>}
          {p.phone && <p>📞 {p.phone}</p>}
          {p.website && (
            <p className="ellipsis">
              🌐{' '}
              <a href={p.website} target="_blank" rel="noopener noreferrer">
                {p.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
              </a>
            </p>
          )}
          <p className="muted small">
            {p.location.lat.toFixed(5)}, {p.location.lng.toFixed(5)}
          </p>
        </section>
      </div>
    </div>
  );
}
