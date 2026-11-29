import { STATUS_LABEL } from './analysis';
import { praisedDishes } from './dishes';
import { formatDistance, formatMinutes } from './geo';
import { Highlight, Stars } from './Highlight';
import { openStatus } from './hours';
import type { Result } from './MapView';
import { toneIcon } from './tone';
import { PRICE_LABEL, type TravelInfo } from './types';

export function MatchBadge({ r }: { r: Result }) {
  const a = r.analysis;
  if (a.status === 'none') return null;
  const text =
    a.status === 'confirmed'
      ? `✔ ${a.reviewHits}/${a.reviewsChecked} reviews`
      : a.status === 'summary'
        ? '✔ in summary'
        : '~ likely';
  return (
    <span className={`badge badge-${a.status}`} title={STATUS_LABEL[a.status]}>
      {text}
      {a.status === 'confirmed' && (a.tone.positive > 0 || a.tone.negative > 0) && (
        <span className="tone">
          {' '}
          {toneIcon.positive}
          {a.tone.positive} {toneIcon.negative}
          {a.tone.negative}
        </span>
      )}
    </span>
  );
}

export function OpenLabel({ r }: { r: Result }) {
  const p = r.place;
  if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') {
    return <span className="closed">{p.businessStatus === 'CLOSED_PERMANENTLY' ? 'Permanently closed' : 'Temporarily closed'}</span>;
  }
  const s = openStatus(p.hours?.periods, p.utcOffsetMinutes);
  return <span className={s.isOpen ? (s.soon ? 'soon' : 'open') : s.isOpen === false ? 'closed' : 'muted'}>{s.label}</span>;
}

interface CardProps {
  r: Result;
  walk?: TravelInfo;
  selected?: boolean;
  compact?: boolean;
  inCompare?: boolean;
  onOpen: () => void;
  onSelect?: () => void;
  onToggleCompare?: () => void;
}

export function PlaceCard({ r, walk, selected, compact, inCompare, onOpen, onSelect, onToggleCompare }: CardProps) {
  const p = r.place;
  const first = r.analysis.mentions[0];
  const praised = praisedDishes(p);
  return (
    <article
      className={`place-card${selected ? ' selected' : ''}${compact ? ' compact' : ''}`}
      id={`card-${p.id}`}
      onClick={onSelect ?? onOpen}
    >
      <div className="pc-head">
        <h3>{p.name}</h3>
        {onToggleCompare && (
          <button
            className={`chip small${inCompare ? ' on' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare();
            }}
            aria-pressed={inCompare}
          >
            {inCompare ? '✓ Compare' : '+ Compare'}
          </button>
        )}
      </div>
      <div className="pc-meta">
        <Stars rating={p.rating} />
        {p.ratingCount != null && <span className="muted">({p.ratingCount.toLocaleString()})</span>}
        {p.priceLevel && <span>· {PRICE_LABEL[p.priceLevel] ?? ''}</span>}
        {p.type && <span className="muted">· {p.type}</span>}
      </div>
      <div className="pc-meta">
        <OpenLabel r={r} />
        {r.distance != null && (
          <span className="muted">
            · {formatDistance(r.distance)}
            {walk && ` · 🚶 ${walk.estimated ? '≈' : ''}${formatMinutes(walk.minutes)}`}
          </span>
        )}
      </div>
      <MatchBadge r={r} />
      {praised.length > 0 && (
        <div className="known-for small">
          🍽️ Praised:{' '}
          {praised.map((d, i) => (
            <span key={d.dish}>
              {i > 0 && ', '}
              <b>{d.dish}</b> {toneIcon.positive}
              {d.positive}
            </span>
          ))}
        </div>
      )}
      {first && (
        <p className="snippet">
          {first.source !== 'review' && <span className="muted">[{first.source === 'summary' ? 'Google summary' : 'Description'}] </span>}“
          <Highlight text={first.snippet.text} ranges={first.snippet.ranges} />”
        </p>
      )}
      {(compact || onSelect) && (
        <button
          className="btn link"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
        >
          Details →
        </button>
      )}
    </article>
  );
}
