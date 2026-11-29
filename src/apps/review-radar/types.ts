import type { LatLng, TravelMode } from './geo';
import type { HoursPeriod } from './hours';

export interface ReviewInfo {
  author: string;
  authorUri?: string;
  authorPhoto?: string;
  rating?: number;
  text: string;
  when?: string;
  publishTime?: string;
}

export interface PhotoRef {
  url: (maxWidth: number) => string;
  attribution?: string;
}

export type AttributeGroup = 'Service' | 'Food & drink' | 'Atmosphere' | 'Accessibility' | 'Parking' | 'Payments';

export interface AttributeItem {
  label: string;
  icon: string;
  value: boolean;
  group: AttributeGroup;
}

export interface PlaceInfo {
  id: string;
  name: string;
  type?: string;
  address?: string;
  shortAddress?: string;
  location: LatLng;
  rating?: number;
  ratingCount?: number;
  priceLevel?: string;
  priceRange?: string;
  phone?: string;
  website?: string;
  mapsUrl?: string;
  businessStatus?: string;
  editorialSummary?: string;
  reviewSummary?: string;
  hours?: { periods: HoursPeriod[]; weekdayDescriptions: string[] };
  secondaryHours?: { type: string; weekdayDescriptions: string[] }[];
  utcOffsetMinutes?: number;
  reviews: ReviewInfo[];
  photos: PhotoRef[];
  attributes: AttributeItem[];
  evCharge?: string;
  fuel?: string[];
}

export interface Bounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface SearchParams {
  what: string;
  keywords: string[];
  bounds?: Bounds;
  areaOnly: boolean;
  openNow: boolean;
  minRating: number;
  priceLevels: string[];
  wide: boolean;
}

export interface TravelInfo {
  minutes: number;
  meters?: number;
  estimated: boolean;
}

export interface Area {
  name: string;
  center: LatLng;
  bounds: Bounds;
}

export interface PlaceProvider {
  readonly kind: 'google' | 'demo';
  search(params: SearchParams): Promise<PlaceInfo[]>;
  findArea(query: string): Promise<Area | null>;
  fetchPlace(id: string): Promise<PlaceInfo>;
  travel(origin: LatLng, places: PlaceInfo[], mode: TravelMode): Promise<Record<string, TravelInfo>>;
}

export const PRICE_LABEL: Record<string, string> = {
  FREE: 'Free',
  INEXPENSIVE: '€',
  MODERATE: '€€',
  EXPENSIVE: '€€€',
  VERY_EXPENSIVE: '€€€€',
};
