import type { LatLng, TravelMode } from './geo';
import { distanceMeters, estimateMinutes } from './geo';
import type { Area, AttributeGroup, AttributeItem, PlaceInfo, PlaceProvider, SearchParams, TravelInfo } from './types';

let loading: Promise<void> | null = null;
let authFailed = false;
const authListeners = new Set<() => void>();

export function onMapsAuthFailure(cb: () => void): () => void {
  if (authFailed) cb();
  authListeners.add(cb);
  return () => authListeners.delete(cb);
}

export function loadGoogleMaps(apiKey: string): Promise<void> {
  if (loading) return loading;
  const w = window as unknown as Record<string, unknown>;
  w.gm_authFailure = () => {
    authFailed = true;
    authListeners.forEach((cb) => cb());
  };
  loading = new Promise<void>((resolve, reject) => {
    w.__toolboxMapsReady = () => resolve();
    const s = document.createElement('script');
    s.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
      `&v=weekly&loading=async&libraries=places,marker,routes&callback=__toolboxMapsReady`;
    s.async = true;
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('Could not load Google Maps. Check your internet connection.'));
    };
    document.head.append(s);
  });
  return loading;
}

const CORE_FIELDS = [
  'id', 'displayName', 'primaryTypeDisplayName', 'formattedAddress', 'shortFormattedAddress', 'location',
  'rating', 'userRatingCount', 'priceLevel', 'nationalPhoneNumber', 'websiteURI', 'googleMapsURI',
  'businessStatus', 'editorialSummary', 'regularOpeningHours', 'regularSecondaryOpeningHours', 'utcOffsetMinutes',
  'reviews', 'photos', 'accessibilityOptions', 'parkingOptions', 'paymentOptions', 'allowsDogs',
  'hasOutdoorSeating', 'hasLiveMusic', 'hasMenuForChildren', 'isGoodForChildren', 'isGoodForGroups',
  'isGoodForWatchingSports', 'hasRestroom', 'isReservable', 'hasTakeout', 'hasDelivery', 'hasDineIn',
  'hasCurbsidePickup', 'servesVegetarianFood', 'servesBreakfast', 'servesBrunch', 'servesLunch', 'servesDinner',
  'servesBeer', 'servesWine', 'servesCocktails', 'servesCoffee', 'servesDessert',
];
// Newer fields; if Google rejects them in some region/version we retry with CORE_FIELDS only.
const EXTRA_FIELDS = ['priceRange', 'reviewSummary', 'evChargeOptions', 'fuelOptions'];
let useExtraFields = true;
const fields = () => (useExtraFields ? [...CORE_FIELDS, ...EXTRA_FIELDS] : CORE_FIELDS);

type Flag = [key: string, label: string, icon: string, group: AttributeGroup];
const FLAGS: Flag[] = [
  ['hasDineIn', 'Dine-in', '🍽️', 'Service'],
  ['hasTakeout', 'Takeout', '🥡', 'Service'],
  ['hasDelivery', 'Delivery', '🛵', 'Service'],
  ['hasCurbsidePickup', 'Curbside pickup', '🚗', 'Service'],
  ['isReservable', 'Reservations', '📅', 'Service'],
  ['hasRestroom', 'Restroom', '🚻', 'Service'],
  ['servesBreakfast', 'Breakfast', '🍳', 'Food & drink'],
  ['servesBrunch', 'Brunch', '🥞', 'Food & drink'],
  ['servesLunch', 'Lunch', '🥪', 'Food & drink'],
  ['servesDinner', 'Dinner', '🍝', 'Food & drink'],
  ['servesVegetarianFood', 'Vegetarian', '🌿', 'Food & drink'],
  ['servesDessert', 'Dessert', '🍰', 'Food & drink'],
  ['servesCoffee', 'Coffee', '☕', 'Food & drink'],
  ['servesBeer', 'Beer', '🍺', 'Food & drink'],
  ['servesWine', 'Wine', '🍷', 'Food & drink'],
  ['servesCocktails', 'Cocktails', '🍸', 'Food & drink'],
  ['hasOutdoorSeating', 'Outdoor seating', '🪑', 'Atmosphere'],
  ['allowsDogs', 'Dogs allowed', '🐕', 'Atmosphere'],
  ['isGoodForChildren', 'Good for kids', '🧒', 'Atmosphere'],
  ['hasMenuForChildren', "Kids' menu", '🧸', 'Atmosphere'],
  ['isGoodForGroups', 'Good for groups', '👥', 'Atmosphere'],
  ['isGoodForWatchingSports', 'Sports on TV', '📺', 'Atmosphere'],
  ['hasLiveMusic', 'Live music', '🎵', 'Atmosphere'],
];
const SUB_FLAGS: [obj: string, key: string, label: string, icon: string, group: AttributeGroup][] = [
  ['accessibilityOptions', 'hasWheelchairAccessibleEntrance', 'Accessible entrance', '♿', 'Accessibility'],
  ['accessibilityOptions', 'hasWheelchairAccessibleRestroom', 'Accessible restroom', '♿', 'Accessibility'],
  ['accessibilityOptions', 'hasWheelchairAccessibleSeating', 'Accessible seating', '♿', 'Accessibility'],
  ['accessibilityOptions', 'hasWheelchairAccessibleParking', 'Accessible parking', '♿', 'Accessibility'],
  ['parkingOptions', 'hasFreeParkingLot', 'Free parking lot', '🅿️', 'Parking'],
  ['parkingOptions', 'hasPaidParkingLot', 'Paid parking lot', '🅿️', 'Parking'],
  ['parkingOptions', 'hasFreeStreetParking', 'Free street parking', '🅿️', 'Parking'],
  ['parkingOptions', 'hasPaidStreetParking', 'Paid street parking', '🅿️', 'Parking'],
  ['parkingOptions', 'hasFreeGarageParking', 'Free garage', '🅿️', 'Parking'],
  ['parkingOptions', 'hasPaidGarageParking', 'Paid garage', '🅿️', 'Parking'],
  ['parkingOptions', 'hasValetParking', 'Valet', '🅿️', 'Parking'],
  ['paymentOptions', 'acceptsCreditCards', 'Credit cards', '💳', 'Payments'],
  ['paymentOptions', 'acceptsDebitCards', 'Debit cards', '💳', 'Payments'],
  ['paymentOptions', 'acceptsNFC', 'Contactless / NFC', '📱', 'Payments'],
  ['paymentOptions', 'acceptsCashOnly', 'Cash only', '💵', 'Payments'],
];

const SECONDARY_HOURS_LABEL: Record<string, string> = {
  DRIVE_THROUGH: 'Drive-through', HAPPY_HOUR: 'Happy hour', DELIVERY: 'Delivery', TAKEOUT: 'Takeout',
  KITCHEN: 'Kitchen', BREAKFAST: 'Breakfast', LUNCH: 'Lunch', DINNER: 'Dinner', BRUNCH: 'Brunch',
  PICKUP: 'Pickup', ACCESS: 'Access', SENIOR_HOURS: 'Senior hours', ONLINE_SERVICE_HOURS: 'Online service',
};

function money(m: google.maps.places.Money | null | undefined): string | undefined {
  if (!m) return undefined;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: m.currencyCode, maximumFractionDigits: 0 }).format(
      m.units + m.nanos / 1e9,
    );
  } catch {
    return m.toString();
  }
}

function toPlaceInfo(p: google.maps.places.Place): PlaceInfo {
  const any = p as unknown as Record<string, unknown>;
  const attributes: AttributeItem[] = [];
  for (const [key, label, icon, group] of FLAGS) {
    const v = any[key];
    if (typeof v === 'boolean') attributes.push({ label, icon, group, value: v });
  }
  for (const [obj, key, label, icon, group] of SUB_FLAGS) {
    const v = (any[obj] as Record<string, unknown> | null | undefined)?.[key];
    if (typeof v === 'boolean') attributes.push({ label, icon, group, value: v });
  }

  const pr = p.priceRange;
  const priceRange = pr ? [money(pr.startPrice), money(pr.endPrice) ?? '+'].filter(Boolean).join(' – ') : undefined;

  const ev = p.evChargeOptions;
  const evCharge = ev?.connectorCount
    ? `${ev.connectorCount} connectors` +
      (ev.connectorAggregations?.length
        ? ': ' + ev.connectorAggregations.map((c) => `${c.count}× ${String(c.type ?? '').replace('EV_CONNECTOR_TYPE_', '')} ${c.maxChargeRateKw} kW${c.availableCount != null ? ` (${c.availableCount} free)` : ''}`).join(', ')
        : '')
    : undefined;
  const fuel = p.fuelOptions?.fuelPrices?.map((f) => `${String(f.type ?? '').replace(/_/g, ' ').toLowerCase()}: ${money(f.price) ?? '?'}`);

  return {
    id: p.id,
    name: p.displayName ?? 'Unnamed place',
    type: p.primaryTypeDisplayName ?? undefined,
    address: p.formattedAddress ?? undefined,
    shortAddress: p.shortFormattedAddress ?? undefined,
    location: p.location ? { lat: p.location.lat(), lng: p.location.lng() } : { lat: 0, lng: 0 },
    rating: p.rating ?? undefined,
    ratingCount: p.userRatingCount ?? undefined,
    priceLevel: p.priceLevel ? String(p.priceLevel) : undefined,
    priceRange,
    phone: p.nationalPhoneNumber ?? undefined,
    website: p.websiteURI ?? undefined,
    mapsUrl: p.googleMapsURI ?? undefined,
    businessStatus: p.businessStatus ? String(p.businessStatus) : undefined,
    editorialSummary: p.editorialSummary ?? undefined,
    reviewSummary: p.reviewSummary?.text ?? undefined,
    hours: p.regularOpeningHours
      ? {
          periods: p.regularOpeningHours.periods.map((x) => ({
            open: { day: x.open.day, hour: x.open.hour, minute: x.open.minute },
            close: x.close ? { day: x.close.day, hour: x.close.hour, minute: x.close.minute } : null,
          })),
          weekdayDescriptions: p.regularOpeningHours.weekdayDescriptions,
        }
      : undefined,
    secondaryHours: p.regularSecondaryOpeningHours?.map((h) => ({
      type: SECONDARY_HOURS_LABEL[String(h.type)] ?? String(h.type ?? 'Other'),
      weekdayDescriptions: h.weekdayDescriptions,
    })),
    utcOffsetMinutes: p.utcOffsetMinutes ?? undefined,
    reviews: (p.reviews ?? [])
      .filter((r) => r.text)
      .map((r) => ({
        author: r.authorAttribution?.displayName ?? 'Google user',
        authorUri: r.authorAttribution?.uri ?? undefined,
        authorPhoto: r.authorAttribution?.photoURI ?? undefined,
        rating: r.rating ?? undefined,
        text: r.text ?? '',
        when: r.relativePublishTimeDescription ?? undefined,
        publishTime: r.publishTime?.toISOString(),
      })),
    photos: (p.photos ?? []).map((ph) => ({
      url: (maxWidth: number) => ph.getURI({ maxWidth }),
      attribution: ph.authorAttributions?.[0]?.displayName,
    })),
    attributes,
    evCharge,
    fuel: fuel?.length ? fuel : undefined,
  };
}

function isFieldError(e: unknown): boolean {
  return /field|INVALID_ARGUMENT|invalid/i.test(String((e as Error)?.message ?? e));
}

async function withFieldFallback<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (useExtraFields && isFieldError(e)) {
      useExtraFields = false;
      return fn();
    }
    throw e;
  }
}

export function friendlyError(e: unknown): string {
  const msg = String((e as Error)?.message ?? e);
  if (/REQUEST_DENIED|API_KEY|ApiNotActivated|not authorized|PERMISSION_DENIED/i.test(msg)) {
    return 'Google rejected the request. Check that Places API (New) is enabled for your API key and that billing is on.';
  }
  if (/OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|quota/i.test(msg)) return 'Google quota exceeded. Try again later.';
  return msg;
}

export class GooglePlaceProvider implements PlaceProvider {
  readonly kind = 'google' as const;
  private routesAvailable = true;

  async search(params: SearchParams): Promise<PlaceInfo[]> {
    const { Place } = (await google.maps.importLibrary('places')) as google.maps.PlacesLibrary;
    const base = (textQuery: string) => {
      const req: google.maps.places.SearchByTextRequest = { textQuery, fields: fields(), maxResultCount: 20 };
      if (params.bounds) {
        if (params.areaOnly) req.locationRestriction = params.bounds;
        else req.locationBias = params.bounds;
      }
      if (params.openNow) req.isOpenNow = true;
      if (params.minRating > 0) req.minRating = params.minRating;
      if (params.priceLevels.length) req.priceLevels = params.priceLevels as google.maps.places.PriceLevel[];
      return req;
    };
    const what = params.what.trim() || 'places';
    const queries = params.keywords.length ? [`${what} ${params.keywords.join(' ')}`] : [what];
    if (params.wide && params.keywords.length) queries.push(what);

    const results = await withFieldFallback(() => Promise.all(queries.map((q) => Place.searchByText(base(q)))));
    const byId = new Map<string, PlaceInfo>();
    for (const r of results) for (const p of r.places) if (!byId.has(p.id)) byId.set(p.id, toPlaceInfo(p));
    return [...byId.values()];
  }

  async findArea(query: string): Promise<Area | null> {
    const { Place } = (await google.maps.importLibrary('places')) as google.maps.PlacesLibrary;
    const { places } = await Place.searchByText({ textQuery: query, fields: ['displayName', 'location', 'viewport'], maxResultCount: 1 });
    const p = places[0];
    if (!p?.location) return null;
    const center = { lat: p.location.lat(), lng: p.location.lng() };
    // Small places (a street or venue) get a ~1.5 km box so the search still covers the surroundings.
    const d = 0.007;
    const v = p.viewport?.toJSON();
    const bounds =
      v && v.north - v.south > 2 * d
        ? v
        : { north: center.lat + d, south: center.lat - d, east: center.lng + d * 1.5, west: center.lng - d * 1.5 };
    return { name: p.displayName ?? query, center, bounds };
  }

  async fetchPlace(id: string): Promise<PlaceInfo> {
    const { Place } = (await google.maps.importLibrary('places')) as google.maps.PlacesLibrary;
    const place = new Place({ id });
    await withFieldFallback(() => place.fetchFields({ fields: fields() }));
    return toPlaceInfo(place);
  }

  async travel(origin: LatLng, places: PlaceInfo[], mode: TravelMode): Promise<Record<string, TravelInfo>> {
    const out: Record<string, TravelInfo> = {};
    if (this.routesAvailable && places.length) {
      try {
        const { RouteMatrix } = (await google.maps.importLibrary('routes')) as google.maps.RoutesLibrary;
        const { matrix } = await RouteMatrix.computeRouteMatrix({
          origins: [origin],
          destinations: places.map((p) => p.location),
          travelMode: mode as google.maps.TravelMode,
          fields: ['durationMillis', 'distanceMeters', 'condition'],
        });
        matrix.rows[0]?.items.forEach((item, i) => {
          if (item.durationMillis != null) {
            out[places[i].id] = { minutes: item.durationMillis / 60000, meters: item.distanceMeters ?? undefined, estimated: false };
          }
        });
      } catch (e) {
        console.warn('Routes API failed, using estimates', e);
        // Only give up for the session when the key isn't allowed to use Routes; other errors (e.g. no transit here) are per request.
        if (/REQUEST_DENIED|PERMISSION_DENIED|not authorized|ApiNotActivated|API_KEY/i.test(String((e as Error)?.message ?? e))) this.routesAvailable = false;
      }
    }
    for (const p of places) {
      if (out[p.id]) continue;
      out[p.id] = { minutes: estimateMinutes(distanceMeters(origin, p.location), mode), estimated: true };
    }
    return out;
  }
}
