import { toSegments, type Range } from './keywords';

export function Highlight({ text, ranges }: { text: string; ranges: Range[] }) {
  return (
    <>
      {toSegments(text, ranges).map((s, i) => (s.hit ? <mark key={i}>{s.text}</mark> : <span key={i}>{s.text}</span>))}
    </>
  );
}

export function Stars({ rating }: { rating?: number }) {
  if (rating == null) return <span className="muted">No rating</span>;
  return (
    <span className="stars" aria-label={`${rating} out of 5 stars`}>
      ★ {rating.toFixed(1)}
    </span>
  );
}
