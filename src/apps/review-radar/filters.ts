import { openStatus } from './hours';
import type { Result } from './MapView';

export const PRICE_LEVELS = ['INEXPENSIVE', 'MODERATE', 'EXPENSIVE', 'VERY_EXPENSIVE'];
export const RATING_OPTIONS = [0, 3.5, 4, 4.5];
export const REVIEW_COUNT_OPTIONS = [0, 20, 100, 500];
export const DISTANCE_OPTIONS = [0, 500, 1000, 2000, 5000];

// Labels must match AttributeItem labels produced by the providers.
export const FEATURE_OPTIONS: { label: string; icon: string }[] = [
  { label: 'Vegetarian', icon: '🌿' },
  { label: 'Outdoor seating', icon: '🪑' },
  { label: 'Dogs allowed', icon: '🐕' },
  { label: 'Good for kids', icon: '🧒' },
  { label: 'Good for groups', icon: '👥' },
  { label: 'Reservations', icon: '📅' },
  { label: 'Takeout', icon: '🥡' },
  { label: 'Delivery', icon: '🛵' },
  { label: 'Live music', icon: '🎵' },
  { label: 'Accessible entrance', icon: '♿' },
  { label: 'Restroom', icon: '🚻' },
  { label: 'Contactless / NFC', icon: '📱' },
];

export interface Filters {
  openNow: boolean;
  minRating: number;
  prices: string[];
  minReviews: number;
  maxDistance: number;
  features: string[];
  hideClosed: boolean;
  confirmedOnly: boolean;
  matchAll: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  openNow: false,
  minRating: 0,
  prices: [],
  minReviews: 0,
  maxDistance: 0,
  features: [],
  hideClosed: true,
  confirmedOnly: false,
  matchAll: false,
};

export function applyFilters(results: Result[], f: Filters, keywordCount: number, now = new Date()): Result[] {
  return results.filter(({ place: p, analysis: a, distance }) => {
    if (f.hideClosed && p.businessStatus && p.businessStatus !== 'OPERATIONAL') return false;
    if (f.openNow && openStatus(p.hours?.periods, p.utcOffsetMinutes, now).isOpen !== true) return false;
    if (f.minRating && (p.rating ?? 0) < f.minRating) return false;
    if (f.prices.length && !(p.priceLevel && f.prices.includes(p.priceLevel))) return false;
    if (f.minReviews && (p.ratingCount ?? 0) < f.minReviews) return false;
    if (f.maxDistance && distance != null && distance > f.maxDistance) return false;
    if (f.features.length && !f.features.every((label) => p.attributes.some((x) => x.label === label && x.value))) return false;
    if (keywordCount && f.confirmedOnly && a.status !== 'confirmed' && a.status !== 'summary') return false;
    if (keywordCount > 1 && f.matchAll && !a.coversAll) return false;
    return true;
  });
}

// hideClosed is on by default, so it only counts as "active" when the user turns it off.
export function activeFilterCount(f: Filters): number {
  return (
    Number(f.openNow) +
    Number(f.minRating > 0) +
    Number(f.prices.length > 0) +
    Number(f.minReviews > 0) +
    Number(f.maxDistance > 0) +
    f.features.length +
    Number(!f.hideClosed) +
    Number(f.confirmedOnly) +
    Number(f.matchAll)
  );
}

// Google applies these server-side, so loosening them after a search requires a new search to find more places.
export function serverFiltersLoosened(current: Filters, searched: Filters): boolean {
  return (
    (searched.openNow && !current.openNow) ||
    current.minRating < searched.minRating ||
    (searched.prices.length > 0 && (current.prices.length === 0 || current.prices.some((x) => !searched.prices.includes(x))))
  );
}

export function priceSymbols(level: string): string {
  return '€'.repeat(PRICE_LEVELS.indexOf(level) + 1);
}
