import { useEffect, useState } from 'react';
import { formatDistance, formatMinutes, type LatLng } from './geo';
import { openStatus } from './hours';
import type { Result } from './MapView';
import { PRICE_LABEL, type PlaceProvider, type TravelInfo } from './types';

interface Props {
  results: Result[];
  userLoc?: LatLng | null;
  provider: PlaceProvider;
  hasKeywords: boolean;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

type Cell = string | { text: string; best?: boolean };

export function Compare({ results, userLoc, provider, hasKeywords, onOpen, onRemove, onClose }: Props) {
  const [walk, setWalk] = useState<Record<string, TravelInfo>>({});
  const [drive, setDrive] = useState<Record<string, TravelInfo>>({});

  const idsKey = results.map((r) => r.place.id).join(',');
  useEffect(() => {
    if (!userLoc || results.length === 0) return;
    let cancelled = false;
    const places = results.map((r) => r.place);
    Promise.all([provider.travel(userLoc, places, 'WALKING'), provider.travel(userLoc, places, 'DRIVING')]).then(([w, d]) => {
      if (cancelled) return;
      setWalk(w);
      setDrive(d);
    });
    return () => {
      cancelled = true;
    };
    // results is rebuilt on every parent render; the id list is the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, userLoc, provider]);

  const best = (vals: (number | undefined)[], higher: boolean) => {
    const nums = vals.filter((v): v is number => v != null);
    if (nums.length < 2) return undefined;
    return higher ? Math.max(...nums) : Math.min(...nums);
  };
  const numRow = (label: string, vals: (number | undefined)[], fmt: (v: number) => string, higher: boolean): [string, Cell[]] => {
    const b = best(vals, higher);
    return [label, vals.map((v) => (v == null ? '–' : { text: fmt(v), best: v === b }))];
  };

  const rows: [string, Cell[]][] = [
    numRow('Rating', results.map((r) => r.place.rating), (v) => `★ ${v.toFixed(1)}`, true),
    numRow('Ratings count', results.map((r) => r.place.ratingCount), (v) => v.toLocaleString(), true),
    ...(hasKeywords
      ? [
          numRow('Keyword in reviews', results.map((r) => r.analysis.reviewHits), (v) => `${v} / 5`, true),
          ['Tone of mentions', results.map((r) => `👍 ${r.analysis.tone.positive}  👎 ${r.analysis.tone.negative}`)] as [string, Cell[]],
        ]
      : []),
    ['Price', results.map((r) => (r.place.priceLevel ? PRICE_LABEL[r.place.priceLevel] : '–') + (r.place.priceRange ? ` (${r.place.priceRange})` : ''))],
    ['Now', results.map((r) => openStatus(r.place.hours?.periods, r.place.utcOffsetMinutes).label)],
    numRow('Distance', results.map((r) => r.distance), formatDistance, false),
    numRow('Walk', results.map((r) => walk[r.place.id]?.minutes), (v) => formatMinutes(v), false),
    numRow('Drive', results.map((r) => drive[r.place.id]?.minutes), (v) => formatMinutes(v), false),
  ];

  const attrLabels = [...new Set(results.flatMap((r) => r.place.attributes.map((a) => a.label)))].sort();
  for (const label of attrLabels) {
    rows.push([
      label,
      results.map((r) => {
        const a = r.place.attributes.find((x) => x.label === label);
        return a ? (a.value ? '✓ Yes' : '✗ No') : '–';
      }),
    ]);
  }

  return (
    <div className="overlay" role="dialog" aria-label="Compare places">
      <header className="bar sticky">
        <button className="icon-btn" aria-label="Back" onClick={onClose}>
          ←
        </button>
        <h1>Compare</h1>
      </header>
      <div className="overlay-body">
        {results.length === 0 ? (
          <p className="muted">Add places with “+ Compare” to see them side by side.</p>
        ) : (
          <div className="table-wrap">
            <table className="compare">
              <thead>
                <tr>
                  <th />
                  {results.map((r) => (
                    <th key={r.place.id}>
                      <button className="btn link" onClick={() => onOpen(r.place.id)}>
                        {r.place.name}
                      </button>
                      <button className="icon-btn small" aria-label={`Remove ${r.place.name}`} onClick={() => onRemove(r.place.id)}>
                        ✕
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, cells]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {cells.map((c, i) =>
                      typeof c === 'string' ? (
                        <td key={i}>{c}</td>
                      ) : (
                        <td key={i} className={c.best ? 'best' : undefined}>
                          {c.text}
                          {c.best && ' 🏆'}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {Object.values(walk).some((t) => t.estimated) && (
          <p className="muted small">Walk and drive times are straight-line estimates. Enable the Routes API for exact times.</p>
        )}
      </div>
    </div>
  );
}
