import { useEffect, useRef, useState } from 'react';
import type { Analysis } from './analysis';
import type { LatLng } from './geo';
import type { Bounds, PlaceInfo } from './types';

export interface Result {
  place: PlaceInfo;
  analysis: Analysis;
  distance?: number;
}

export interface MapViewProps {
  results: Result[];
  selectedId?: string;
  onSelect: (id: string) => void;
  userLoc?: LatLng | null;
  center: LatLng;
  onBounds: (b: Bounds) => void;
  /** Called with the new view after the map auto-frames search results. */
  onFitted: (b: Bounds) => void;
  fitKey: number;
  /** Area explicitly searched ("Where?"); framed even when results are empty. */
  area?: Bounds;
  /** Extra labelled markers (Meet Fair starting points), included when framing. */
  people?: MapPerson[];
  recenterKey: number;
}

export interface MapPerson {
  location: LatLng;
  label: string;
  title: string;
}

export function pinLabel(r: Result): string {
  if (r.analysis.status === 'confirmed') return String(r.analysis.reviewHits);
  if (r.analysis.status === 'summary') return 'S';
  if (r.analysis.status === 'likely') return '~';
  return r.place.rating ? r.place.rating.toFixed(1) : '•';
}

function pinElement(r: Result, selected: boolean): HTMLElement {
  const el = document.createElement('div');
  el.className = `pin pin-${r.analysis.status}${selected ? ' pin-selected' : ''}`;
  el.textContent = pinLabel(r);
  el.title = r.place.name;
  return el;
}

export function GoogleMapView({ results, selectedId, onSelect, userLoc, center, onBounds, onFitted, fitKey, area, people, recenterKey }: MapViewProps) {
  const divRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const peopleMarkersRef = useRef<google.maps.marker.AdvancedMarkerElement[]>([]);
  const userMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const onBoundsRef = useRef(onBounds);
  const onSelectRef = useRef(onSelect);
  const onFittedRef = useRef(onFitted);
  onBoundsRef.current = onBounds;
  onSelectRef.current = onSelect;
  onFittedRef.current = onFitted;

  useEffect(() => {
    if (!divRef.current || mapRef.current) return;
    const map = new google.maps.Map(divRef.current, {
      center,
      zoom: 14,
      mapId: 'DEMO_MAP_ID',
      disableDefaultUI: true,
      zoomControl: true,
      clickableIcons: false,
      gestureHandling: 'greedy',
    });
    map.addListener('idle', () => {
      const b = map.getBounds();
      if (b) onBoundsRef.current(b.toJSON());
    });
    mapRef.current = map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (recenterKey && mapRef.current) mapRef.current.panTo(center);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { AdvancedMarkerElement } = (await google.maps.importLibrary('marker')) as google.maps.MarkerLibrary;
      if (cancelled || !mapRef.current) return;
      markersRef.current.forEach((m) => (m.map = null));
      markersRef.current = results.map((r) => {
        const marker = new AdvancedMarkerElement({
          map: mapRef.current,
          position: r.place.location,
          content: pinElement(r, r.place.id === selectedId),
          title: r.place.name,
          zIndex: r.place.id === selectedId ? 1000 : Math.round(r.analysis.score * 10),
          gmpClickable: true,
        });
        marker.addEventListener('gmp-click', () => onSelectRef.current(r.place.id));
        return marker;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [results, selectedId]);

  // After a search, frame the results (never the user's own location, which may be far away).
  // If every result is already visible and no new area was requested, keep the current view.
  useEffect(() => {
    const map = mapRef.current;
    if (!fitKey || !map) return;
    const view = map.getBounds();
    let target: google.maps.LatLngBounds | google.maps.LatLngBoundsLiteral | undefined;
    const points = [...results.map((r) => r.place.location), ...(people ?? []).map((p) => p.location)];
    if (points.length) {
      if (!area && view && points.every((pt) => view.contains(pt))) return;
      const b = new google.maps.LatLngBounds();
      points.forEach((pt) => b.extend(pt));
      // Enforce a minimum span so a single result doesn't zoom in to street level.
      const c = b.getCenter();
      const min = 0.003;
      b.extend({ lat: c.lat() + min, lng: c.lng() + min });
      b.extend({ lat: c.lat() - min, lng: c.lng() - min });
      target = b;
    } else if (area) target = area;
    if (!target) return;
    google.maps.event.addListenerOnce(map, 'idle', () => {
      const nb = map.getBounds();
      if (nb) onFittedRef.current(nb.toJSON());
    });
    map.fitBounds(target, { top: 50, left: 30, right: 30, bottom: 150 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { AdvancedMarkerElement } = (await google.maps.importLibrary('marker')) as google.maps.MarkerLibrary;
      if (cancelled || !mapRef.current) return;
      peopleMarkersRef.current.forEach((m) => (m.map = null));
      peopleMarkersRef.current = (people ?? []).map((p) => {
        const el = document.createElement('div');
        el.className = 'pin pin-person';
        el.textContent = p.label;
        return new AdvancedMarkerElement({ map: mapRef.current, position: p.location, content: el, title: p.title, zIndex: 1500 });
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [people]);

  useEffect(() => {
    const r = results.find((x) => x.place.id === selectedId);
    if (r && mapRef.current) mapRef.current.panTo(r.place.location);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!userLoc) return;
      const { AdvancedMarkerElement } = (await google.maps.importLibrary('marker')) as google.maps.MarkerLibrary;
      if (cancelled || !mapRef.current) return;
      if (!userMarkerRef.current) {
        const dot = document.createElement('div');
        dot.className = 'user-dot';
        userMarkerRef.current = new AdvancedMarkerElement({ map: mapRef.current, content: dot, title: 'You are here', zIndex: 2000 });
      }
      userMarkerRef.current.position = userLoc;
    })();
    return () => {
      cancelled = true;
    };
  }, [userLoc]);

  return <div ref={divRef} className="map" />;
}

// Simple schematic map for demo mode (no Google tiles).
export function DemoMapView({ results, selectedId, onSelect, userLoc, center: baseCenter, onBounds, people }: MapViewProps) {
  // With starting points (Meet Fair) the schematic map frames everyone; otherwise it shows a fixed area around the center.
  const pts = people?.length ? [...people.map((p) => p.location), ...results.map((r) => r.place.location)] : [];
  const center = pts.length
    ? {
        lat: (Math.max(...pts.map((p) => p.lat)) + Math.min(...pts.map((p) => p.lat))) / 2,
        lng: (Math.max(...pts.map((p) => p.lng)) + Math.min(...pts.map((p) => p.lng))) / 2,
      }
    : baseCenter;
  const fitSpan = pts.length ? Math.max(...pts.map((p) => Math.max(Math.abs(p.lat - center.lat), Math.abs(p.lng - center.lng)))) * 1.25 : 0;
  const span = Math.max(0.012, fitSpan);
  const boxRef = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(1);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth && el.clientHeight) setAspect(el.clientHeight / el.clientWidth);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Longitude span is fixed; latitude span follows the container shape so the whole area is visible.
  const latSpan = span * aspect;
  const onBoundsRef = useRef(onBounds);
  onBoundsRef.current = onBounds;
  useEffect(() => {
    onBoundsRef.current({ north: center.lat + latSpan, south: center.lat - latSpan, east: center.lng + span, west: center.lng - span });
  }, [center.lat, center.lng, latSpan]);

  const W = 400;
  const H = 400 * aspect;
  const x = (lng: number) => ((lng - (center.lng - span)) / (2 * span)) * W;
  const y = (lat: number) => ((center.lat + latSpan - lat) / (2 * latSpan)) * H;

  return (
    <div className="map demo-map" ref={boxRef}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Demo map with result pins">
        <rect width={W} height={H} className="demo-bg" />
        <g transform={`scale(1 ${aspect})`}>
          <path d="M0 260 Q120 220 200 250 T400 230" className="demo-road" vectorEffect="non-scaling-stroke" />
          <path d="M150 0 L180 400" className="demo-road" vectorEffect="non-scaling-stroke" />
          <path d="M0 90 L400 130" className="demo-road thin" vectorEffect="non-scaling-stroke" />
          <path d="M300 0 Q280 200 320 400" className="demo-river" vectorEffect="non-scaling-stroke" />
        </g>
        {userLoc && !people?.length && <circle cx={x(userLoc.lng)} cy={y(userLoc.lat)} r={8} className="demo-user" />}
        {people?.map((p) => (
          <g key={p.title} className="demo-person">
            <title>{p.title}</title>
            <rect x={x(p.location.lng) - 13} y={y(p.location.lat) - 13} width={26} height={26} rx={6} />
            <text x={x(p.location.lng)} y={y(p.location.lat) + 4} textAnchor="middle">
              {p.label}
            </text>
          </g>
        ))}
        {results.map((r) => {
          const sel = r.place.id === selectedId;
          return (
            <g key={r.place.id} onClick={() => onSelect(r.place.id)} className={`demo-pin pin-${r.analysis.status}${sel ? ' pin-selected' : ''}`}>
              <circle cx={x(r.place.location.lng)} cy={y(r.place.location.lat)} r={sel ? 17 : 14} />
              <text x={x(r.place.location.lng)} y={y(r.place.location.lat) + 4} textAnchor="middle">
                {pinLabel(r)}
              </text>
            </g>
          );
        })}
      </svg>
      <span className="demo-tag">Demo map</span>
    </div>
  );
}
