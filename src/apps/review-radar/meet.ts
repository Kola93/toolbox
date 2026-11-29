import { distanceMeters, estimateMinutes, type LatLng, type TravelMode } from './geo';
import type { Bounds, PlaceInfo } from './types';

export interface MeetPerson {
  id: string;
  name: string;
  /** Free-text address/area; ignored when useMyLocation is set. */
  query: string;
  useMyLocation: boolean;
  mode: TravelMode;
}

export interface Fairness {
  times: number[];
  max: number;
  min: number;
  spread: number;
  total: number;
  /** Lower is better: the longest trip, plus a penalty for unequal trips. */
  score: number;
}

const SPEED: Record<TravelMode, number> = { WALKING: 1, BICYCLING: 3, TRANSIT: 4, DRIVING: 6 };

// Pull the search center towards slower travellers, so a walker isn't asked to cross town to meet a driver.
export function fairCenter(origins: { loc: LatLng; mode: TravelMode }[]): LatLng {
  let w = 0;
  let lat = 0;
  let lng = 0;
  for (const o of origins) {
    const k = 1 / SPEED[o.mode];
    w += k;
    lat += o.loc.lat * k;
    lng += o.loc.lng * k;
  }
  return { lat: lat / w, lng: lng / w };
}

// Search box around the center: a quarter of the group's spread, at least ~700 m and at most ~15 km each way.
export function meetBounds(center: LatLng, origins: LatLng[]): Bounds {
  const spread = Math.max(0, ...origins.map((o) => distanceMeters(center, o)));
  const half = Math.min(15000, Math.max(700, spread * 0.35));
  const dLat = half / 111320;
  const dLng = half / (111320 * Math.max(0.2, Math.cos((center.lat * Math.PI) / 180)));
  return { north: center.lat + dLat, south: center.lat - dLat, east: center.lng + dLng, west: center.lng - dLng };
}

export function fairness(times: number[]): Fairness {
  const max = Math.max(...times);
  const min = Math.min(...times);
  const spread = max - min;
  const total = times.reduce((a, b) => a + b, 0);
  return { times, max, min, spread, total, score: max + 0.5 * spread };
}

export function estimateTimes(origins: { loc: LatLng; mode: TravelMode }[], place: PlaceInfo): number[] {
  return origins.map((o) => estimateMinutes(distanceMeters(o.loc, place.location), o.mode));
}

// Cheap pre-ranking with straight-line estimates, so real travel times are only requested for the best few.
export function preselect(origins: { loc: LatLng; mode: TravelMode }[], places: PlaceInfo[], n: number): PlaceInfo[] {
  return places
    .map((p) => ({ p, s: fairness(estimateTimes(origins, p)).score }))
    .sort((a, b) => a.s - b.s)
    .slice(0, n)
    .map((x) => x.p);
}
