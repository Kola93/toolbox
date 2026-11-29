export interface LatLng {
  lat: number;
  lng: number;
}

export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${Math.max(1, Math.round(min))} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

// Straight-line estimates used when the Routes API isn't available: streets add ~30-40% to distance.
export function estimateWalkMinutes(straightMeters: number): number {
  return (straightMeters * 1.3) / 80;
}

export function estimateDriveMinutes(straightMeters: number): number {
  return (straightMeters * 1.4) / 500 + 2;
}

export type TravelMode = 'WALKING' | 'BICYCLING' | 'TRANSIT' | 'DRIVING';

export const MODE_ICON: Record<TravelMode, string> = { WALKING: '🚶', BICYCLING: '🚲', TRANSIT: '🚆', DRIVING: '🚗' };

// Rough city speeds; transit includes ~8 min for walking to the stop and waiting.
export function estimateMinutes(straightMeters: number, mode: TravelMode): number {
  switch (mode) {
    case 'WALKING':
      return estimateWalkMinutes(straightMeters);
    case 'BICYCLING':
      return (straightMeters * 1.3) / 250;
    case 'TRANSIT':
      return (straightMeters * 1.3) / 330 + 8;
    case 'DRIVING':
      return estimateDriveMinutes(straightMeters);
  }
}
