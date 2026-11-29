import { distanceMeters, estimateDriveMinutes, estimateWalkMinutes, type LatLng } from './geo';
import type { HoursPeriod } from './hours';
import { openStatus } from './hours';
import type { Area, AttributeItem, PlaceInfo, PlaceProvider, SearchParams, TravelInfo } from './types';

const daily = (oh: number, ch: number, closedDays: number[] = []): HoursPeriod[] =>
  [0, 1, 2, 3, 4, 5, 6]
    .filter((d) => !closedDays.includes(d))
    .map((d) => ({
      open: { day: d, hour: oh, minute: 0 },
      close: ch >= 24 ? { day: (d + 1) % 7, hour: ch - 24, minute: 0 } : { day: d, hour: ch, minute: 0 },
    }));

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const describe = (periods: HoursPeriod[]) =>
  [1, 2, 3, 4, 5, 6, 0].map((d) => {
    const p = periods.find((x) => x.open.day === d);
    const f = (h: number) => `${String(h).padStart(2, '0')}:00`;
    return `${DAY_NAMES[d]}: ${p ? `${f(p.open.hour)} – ${f(p.close!.hour)}` : 'Closed'}`;
  });

const attrs = (list: [string, string, AttributeItem['group'], boolean][]): AttributeItem[] =>
  list.map(([icon, label, group, value]) => ({ icon, label, group, value }));

interface Seed extends Omit<PlaceInfo, 'location' | 'photos' | 'hours' | 'utcOffsetMinutes'> {
  dx: number;
  dy: number;
  periods: HoursPeriod[];
}

const SEEDS: Seed[] = [
  {
    id: 'demo-sole', name: 'Trattoria Sole', type: 'Italian restaurant', dx: -0.004, dy: 0.003,
    shortAddress: '12 Market Street', rating: 4.6, ratingCount: 812, priceLevel: 'MODERATE', priceRange: '€20 – €30',
    phone: '+44 20 7946 0101', website: 'https://example.com/sole',
    editorialSummary: 'Family-run trattoria with handmade pasta and a sunny terrace.',
    reviewSummary: 'People say this restaurant offers handmade pasta, a dedicated gluten-free menu and friendly staff.',
    periods: daily(12, 23, [1]),
    reviews: [
      { author: 'Maya R.', rating: 5, when: '2 weeks ago', text: 'Best carbonara in town. They have a fully gluten free pasta menu and the staff explained how they avoid cross-contamination. Will be back!' },
      { author: 'Tom B.', rating: 5, when: 'a month ago', text: 'Lovely terrace, great wine list. My partner is coeliac and the gluten-free tiramisu was amazing.' },
      { author: 'Jana K.', rating: 4, when: '3 months ago', text: 'Food is excellent but it gets noisy on weekends. Book ahead.' },
      { author: 'Luis P.', rating: 3, when: '4 months ago', text: 'Good pizza, but the gluten free dessert was dry and a bit disappointing.' },
      { author: 'Emma S.', rating: 5, when: '5 months ago', text: 'Gluten free bread on request, vegan options too. Friendly and fast.' },
    ],
    attributes: attrs([
      ['🍽️', 'Dine-in', 'Service', true], ['🥡', 'Takeout', 'Service', true], ['🛵', 'Delivery', 'Service', false],
      ['📅', 'Reservations', 'Service', true], ['🌿', 'Vegetarian', 'Food & drink', true], ['🍷', 'Wine', 'Food & drink', true],
      ['🪑', 'Outdoor seating', 'Atmosphere', true], ['🐕', 'Dogs allowed', 'Atmosphere', true], ['🧒', 'Good for kids', 'Atmosphere', true],
      ['♿', 'Accessible entrance', 'Accessibility', true], ['♿', 'Accessible restroom', 'Accessibility', false],
      ['🅿️', 'Paid street parking', 'Parking', true], ['💳', 'Credit cards', 'Payments', true], ['📱', 'Contactless / NFC', 'Payments', true],
    ]),
    secondaryHours: [{ type: 'Kitchen', weekdayDescriptions: ['Daily: 12:00 – 22:00'] }],
  },
  {
    id: 'demo-green', name: 'Green Bowl', type: 'Vegan restaurant', dx: 0.003, dy: 0.005,
    shortAddress: '4 Linden Lane', rating: 4.4, ratingCount: 233, priceLevel: 'INEXPENSIVE', priceRange: '€10 – €20',
    website: 'https://example.com/greenbowl',
    editorialSummary: 'Plant-based bowls, smoothies and a quiet upstairs room with Wi-Fi.',
    periods: daily(8, 21),
    reviews: [
      { author: 'Kai W.', rating: 5, when: 'a week ago', text: 'Great gluten free options, everything is labelled. The quiet upstairs room is perfect for working, wifi is fast.' },
      { author: 'Ola N.', rating: 4, when: '2 months ago', text: 'Huge vegan bowls, reasonable prices. Gluten-free bread was fresh.' },
      { author: 'Sam T.', rating: 5, when: '2 months ago', text: 'My go-to for lunch. Dog friendly and super clean.' },
      { author: 'Rita M.', rating: 3, when: '6 months ago', text: 'Tasty but small portions, and the gluten free wraps were not available that day.' },
      { author: 'Ben H.', rating: 4, when: 'a year ago', text: 'Nice smoothies, friendly people.' },
    ],
    attributes: attrs([
      ['🍽️', 'Dine-in', 'Service', true], ['🥡', 'Takeout', 'Service', true], ['🛵', 'Delivery', 'Service', true],
      ['📅', 'Reservations', 'Service', false], ['🌿', 'Vegetarian', 'Food & drink', true], ['☕', 'Coffee', 'Food & drink', true],
      ['🪑', 'Outdoor seating', 'Atmosphere', false], ['🐕', 'Dogs allowed', 'Atmosphere', true],
      ['♿', 'Accessible entrance', 'Accessibility', true], ['💳', 'Credit cards', 'Payments', true], ['📱', 'Contactless / NFC', 'Payments', true],
    ]),
  },
  {
    id: 'demo-bakery', name: 'Crumb & Co. Bakery', type: 'Bakery', dx: 0.006, dy: -0.002,
    shortAddress: '88 Station Road', rating: 4.7, ratingCount: 1540, priceLevel: 'INEXPENSIVE',
    periods: daily(7, 18, [0]),
    reviews: [
      { author: 'Ivy L.', rating: 5, when: '3 days ago', text: 'Incredible sourdough and cinnamon buns. Queue on Saturday mornings is long but worth it.' },
      { author: 'Max D.', rating: 4, when: 'a month ago', text: 'They have one gluten free brownie, but the kitchen handles flour everywhere so not safe for coeliacs.' },
      { author: 'Nora F.', rating: 5, when: '2 months ago', text: 'Friendly staff, great coffee, cosy seating by the window.' },
      { author: 'Raj P.', rating: 5, when: '3 months ago', text: 'Best croissants I have had outside Paris.' },
      { author: 'Zoe A.', rating: 4, when: '5 months ago', text: 'Lovely bakery, card only.' },
    ],
    attributes: attrs([
      ['🥡', 'Takeout', 'Service', true], ['🍳', 'Breakfast', 'Food & drink', true], ['☕', 'Coffee', 'Food & drink', true],
      ['🍰', 'Dessert', 'Food & drink', true], ['🐕', 'Dogs allowed', 'Atmosphere', false],
      ['💳', 'Credit cards', 'Payments', true], ['💵', 'Cash only', 'Payments', false],
    ]),
  },
  {
    id: 'demo-noodle', name: 'Noodle Republic', type: 'Asian restaurant', dx: -0.007, dy: -0.004,
    shortAddress: '21 Canal Walk', rating: 4.1, ratingCount: 640, priceLevel: 'MODERATE',
    periods: daily(11, 26),
    reviews: [
      { author: 'Leo G.', rating: 4, when: '2 weeks ago', text: 'Fast service and generous portions. Open late which is great after a show.' },
      { author: 'Mia C.', rating: 2, when: 'a month ago', text: 'Asked for gluten free and they said they could not guarantee it. Rude waiter.' },
      { author: 'Hugo V.', rating: 5, when: '2 months ago', text: 'Spicy ramen is fantastic. Good for groups.' },
      { author: 'Ana J.', rating: 4, when: '3 months ago', text: 'Reasonable prices and a nice buzz.' },
      { author: 'Olu A.', rating: 4, when: '4 months ago', text: 'Tasty dumplings, a bit loud.' },
    ],
    attributes: attrs([
      ['🍽️', 'Dine-in', 'Service', true], ['🛵', 'Delivery', 'Service', true], ['🍺', 'Beer', 'Food & drink', true],
      ['👥', 'Good for groups', 'Atmosphere', true], ['📺', 'Sports on TV', 'Atmosphere', false],
      ['💳', 'Credit cards', 'Payments', true],
    ]),
  },
  {
    id: 'demo-burger', name: 'Harbour Burgers', type: 'Hamburger restaurant', dx: 0.008, dy: 0.007,
    shortAddress: '3 Pier Parade', rating: 4.3, ratingCount: 2210, priceLevel: 'MODERATE', priceRange: '€15 – €25',
    reviewSummary: 'Customers mention juicy burgers, gluten-free buns on request and a busy, lively atmosphere.',
    periods: daily(12, 22),
    reviews: [
      { author: 'Finn O.', rating: 5, when: 'a week ago', text: 'Juicy smash burgers and proper fries. Craft beer selection is great.' },
      { author: 'Ella R.', rating: 4, when: '3 weeks ago', text: 'Busy on Fridays, expect a wait. Staff were attentive.' },
      { author: 'Noah K.', rating: 4, when: 'a month ago', text: 'Kids loved it, there is a kids menu and high chairs.' },
      { author: 'Lily T.', rating: 3, when: '2 months ago', text: 'Burgers good, sides overpriced.' },
      { author: 'Omar S.', rating: 5, when: '3 months ago', text: 'View over the harbour is beautiful at sunset.' },
    ],
    attributes: attrs([
      ['🍽️', 'Dine-in', 'Service', true], ['🥡', 'Takeout', 'Service', true], ['🍺', 'Beer', 'Food & drink', true],
      ['🪑', 'Outdoor seating', 'Atmosphere', true], ['🧸', "Kids' menu", 'Atmosphere', true], ['🎵', 'Live music', 'Atmosphere', false],
      ['🅿️', 'Free parking lot', 'Parking', true], ['💳', 'Credit cards', 'Payments', true],
    ]),
  },
  {
    id: 'demo-cafe', name: 'Quiet Corner Café', type: 'Coffee shop', dx: -0.002, dy: -0.007,
    shortAddress: '7 Library Square', rating: 4.8, ratingCount: 389, priceLevel: 'INEXPENSIVE',
    periods: daily(8, 19),
    reviews: [
      { author: 'Iris H.', rating: 5, when: '5 days ago', text: 'Quiet, lots of sockets and reliable wifi. Ideal for remote work.' },
      { author: 'Paul E.', rating: 5, when: '2 weeks ago', text: 'Excellent flat white and oat milk at no extra charge.' },
      { author: 'Kim Y.', rating: 4, when: 'a month ago', text: 'Cosy and calm. Cakes are small but delicious.' },
      { author: 'Dan W.', rating: 5, when: '2 months ago', text: 'Dog friendly, they even have water bowls.' },
      { author: 'Sara L.', rating: 4, when: '4 months ago', text: 'Limited food, but the gluten-free banana bread is a gem.' },
    ],
    attributes: attrs([
      ['🍽️', 'Dine-in', 'Service', true], ['☕', 'Coffee', 'Food & drink', true], ['🍳', 'Breakfast', 'Food & drink', true],
      ['🐕', 'Dogs allowed', 'Atmosphere', true], ['♿', 'Accessible entrance', 'Accessibility', false],
      ['💳', 'Credit cards', 'Payments', true], ['📱', 'Contactless / NFC', 'Payments', true],
    ]),
  },
];

export class DemoPlaceProvider implements PlaceProvider {
  readonly kind = 'demo' as const;
  constructor(private getCenter: () => LatLng) {}

  private build(center: LatLng): PlaceInfo[] {
    const utcOffsetMinutes = -new Date().getTimezoneOffset();
    return SEEDS.map(({ dx, dy, periods, ...s }) => ({
      ...s,
      location: { lat: center.lat + dy, lng: center.lng + dx },
      hours: { periods, weekdayDescriptions: describe(periods) },
      utcOffsetMinutes,
      photos: [],
      address: `${s.shortAddress}, Demo City`,
      mapsUrl: 'https://maps.google.com',
    }));
  }

  async search(params: SearchParams): Promise<PlaceInfo[]> {
    await new Promise((r) => setTimeout(r, 300));
    const center = params.bounds
      ? { lat: (params.bounds.north + params.bounds.south) / 2, lng: (params.bounds.east + params.bounds.west) / 2 }
      : this.getCenter();
    return this.build(center).filter(
      (p) =>
        (!params.minRating || (p.rating ?? 0) >= params.minRating) &&
        (!params.priceLevels.length || (p.priceLevel && params.priceLevels.includes(p.priceLevel))) &&
        (!params.openNow || openStatus(p.hours?.periods, p.utcOffsetMinutes).isOpen),
    );
  }

  // Demo: any place name resolves to a pseudo-random area a few km from the current center.
  async findArea(query: string): Promise<Area | null> {
    const h = [...query.toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const c = this.getCenter();
    const center = { lat: c.lat + ((h % 200) - 100) / 2000, lng: c.lng + (((h >> 8) % 200) - 100) / 2000 };
    const d = 0.012;
    return { name: query, center, bounds: { north: center.lat + d, south: center.lat - d, east: center.lng + d, west: center.lng - d } };
  }

  async fetchPlace(id: string): Promise<PlaceInfo> {
    const p = this.build(this.getCenter()).find((x) => x.id === id);
    if (!p) throw new Error('Place not found');
    return p;
  }

  async travel(origin: LatLng, places: PlaceInfo[], mode: 'WALKING' | 'DRIVING'): Promise<Record<string, TravelInfo>> {
    const out: Record<string, TravelInfo> = {};
    for (const p of places) {
      const d = distanceMeters(origin, p.location);
      out[p.id] = { minutes: mode === 'WALKING' ? estimateWalkMinutes(d) : estimateDriveMinutes(d), estimated: true };
    }
    return out;
  }
}
