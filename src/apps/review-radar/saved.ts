import type { LatLng } from './geo';
import type { PlaceInfo } from './types';

export interface SavedPlace {
  id: string;
  name: string;
  address?: string;
  type?: string;
  rating?: number;
  ratingCount?: number;
  location: LatLng;
  savedAt: string;
}

export interface SavedList {
  id: string;
  name: string;
  places: SavedPlace[];
}

export const DEFAULT_LISTS: SavedList[] = [{ id: 'favorites', name: '⭐ Favorites', places: [] }];

export function snapshot(p: PlaceInfo): SavedPlace {
  return {
    id: p.id,
    name: p.name,
    address: p.shortAddress ?? p.address,
    type: p.type,
    rating: p.rating,
    ratingCount: p.ratingCount,
    location: p.location,
    savedAt: new Date().toISOString(),
  };
}

export function toggleInList(lists: SavedList[], listId: string, place: PlaceInfo): SavedList[] {
  return lists.map((l) => {
    if (l.id !== listId) return l;
    const has = l.places.some((p) => p.id === place.id);
    return { ...l, places: has ? l.places.filter((p) => p.id !== place.id) : [snapshot(place), ...l.places] };
  });
}

export function newListId(): string {
  return `list-${Date.now().toString(36)}`;
}
