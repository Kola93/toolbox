import { buildMatchers, findMatches, fold, snippetAround, type Range, type Snippet } from './keywords';
import { toneOf, type Tone } from './tone';
import type { PlaceInfo } from './types';

// Singular forms; matchers also accept plurals ("taco" matches "tacos").
const LEXICON = [
  // Italian
  'pizza', 'margherita', 'pasta', 'carbonara', 'lasagna', 'lasagne', 'risotto', 'gnocchi', 'ravioli', 'tortellini', 'spaghetti',
  'tagliatelle', 'pappardelle', 'penne', 'linguine', 'bolognese', 'arrabbiata', 'pesto', 'cacio e pepe', 'amatriciana', 'focaccia',
  'bruschetta', 'burrata', 'mozzarella', 'antipasti', 'arancini', 'ossobuco', 'saltimbocca', 'tiramisu', 'panna cotta', 'cannoli',
  'gelato', 'affogato', 'calzone', 'prosciutto', 'carpaccio', 'vitello tonnato', 'polenta', 'minestrone',
  // French
  'croissant', 'pain au chocolat', 'baguette', 'quiche', 'crepe', 'galette', 'croque monsieur', 'steak frites', 'steak tartare',
  'tartare', 'foie gras', 'escargot', 'bouillabaisse', 'ratatouille', 'coq au vin', 'boeuf bourguignon', 'duck confit', 'creme brulee',
  'macaron', 'eclair', 'souffle', 'tarte tatin', 'onion soup',
  // Spanish & Latin American
  'paella', 'tapas', 'patatas bravas', 'croqueta', 'churro', 'tortilla', 'gazpacho', 'jamon', 'pulpo', 'pintxo', 'sangria',
  'taco', 'burrito', 'quesadilla', 'nachos', 'guacamole', 'enchilada', 'fajita', 'tamale', 'ceviche', 'empanada', 'arepa',
  // Asian
  'sushi', 'sashimi', 'nigiri', 'maki', 'ramen', 'udon', 'soba', 'tempura', 'gyoza', 'dumpling', 'dim sum', 'bao', 'pho',
  'banh mi', 'pad thai', 'green curry', 'red curry', 'massaman', 'curry', 'tom yum', 'satay', 'spring roll', 'fried rice',
  'noodle', 'kimchi', 'bibimbap', 'bulgogi', 'katsu', 'teriyaki', 'poke', 'donburi', 'miso soup', 'laksa', 'rendang',
  'nasi goreng', 'peking duck', 'hot pot', 'xiao long bao', 'wonton', 'char siu', 'butter chicken', 'tikka masala', 'biryani',
  'naan', 'samosa', 'dal', 'dosa', 'tandoori', 'korma', 'vindaloo', 'paneer', 'thali', 'pakora',
  // Middle Eastern & Greek
  'falafel', 'hummus', 'shawarma', 'kebab', 'doner', 'gyro', 'souvlaki', 'moussaka', 'tzatziki', 'baklava', 'pita', 'halloumi',
  'shakshuka', 'tabbouleh', 'kofta', 'mezze',
  // American, British & brunch
  'burger', 'cheeseburger', 'smash burger', 'fries', 'chips', 'hot dog', 'steak', 'ribeye', 'ribs', 'brisket', 'pulled pork',
  'wings', 'chicken wings', 'fried chicken', 'mac and cheese', 'sandwich', 'club sandwich', 'bagel', 'pancake', 'waffle',
  'french toast', 'eggs benedict', 'omelette', 'scrambled eggs', 'avocado toast', 'full english', 'fish and chips', 'pie',
  'sunday roast', 'mussels', 'oyster', 'lobster', 'crab', 'shrimp', 'prawn', 'calamari', 'salmon', 'tuna', 'scallop',
  'salad', 'caesar salad', 'soup', 'chowder', 'wrap', 'toastie', 'cheesecake', 'brownie', 'cookie', 'muffin', 'cinnamon bun',
  'cinnamon roll', 'sourdough', 'bread', 'scone', 'cake', 'carrot cake', 'chocolate cake', 'apple pie', 'donut', 'doughnut',
  'ice cream', 'pastry', 'sausage roll',
  // Dutch & German
  'bitterballen', 'stroopwafel', 'poffertjes', 'herring', 'kroket', 'frikandel', 'schnitzel', 'bratwurst', 'currywurst',
  'pretzel', 'strudel', 'spaetzle',
  // Drinks
  'coffee', 'espresso', 'cappuccino', 'latte', 'flat white', 'cortado', 'americano', 'matcha', 'chai', 'tea', 'hot chocolate',
  'smoothie', 'milkshake', 'juice', 'lemonade', 'wine', 'beer', 'cocktail', 'margarita', 'mojito', 'negroni', 'spritz',
  'gin and tonic', 'sake', 'cider', 'kombucha',
];
const MATCHERS = buildMatchers([...new Set(LEXICON)]);

// "try the duck confit", "ordered their lamb shank": the phrase after the verb is very often a dish.
const PATTERN =
  /\b(?:try|tried|recommend|recommended|order|ordered|had|get|got|loved|love)\s+(?:the|their)\s+([a-z][a-z'\-]*(?:\s+[a-z][a-z'\-]*){0,2}?)(?=\s*(?:[,.!?;:)]|$)|\s+(?:and|with|was|were|is|are|which|that|but|here|too|as|for|at)\b)/g;
const LEADING_ADJ = /^(?:best|great|amazing|famous|delicious|signature|homemade|home made|fresh|special|daily|house|lovely|excellent|perfect|tasty)\s+/;
const NOT_DISH = new Set([
  'experience', 'time', 'service', 'staff', 'place', 'food', 'meal', 'menu', 'view', 'views', 'atmosphere', 'vibe', 'vibes',
  'location', 'table', 'room', 'bill', 'price', 'prices', 'owner', 'owners', 'waiter', 'waitress', 'chef', 'team', 'music',
  'wait', 'queue', 'line', 'terrace', 'decor', 'interior', 'pleasure', 'chance', 'opportunity', 'rest', 'lot', 'same', 'specials',
  'special', 'dish', 'dishes', 'drinks', 'drink', 'portion', 'portions', 'deal', 'offer', 'option', 'options', 'selection',
  'quality', 'other', 'one', 'ones', 'whole', 'most', 'restaurant', 'bar', 'cafe', 'shop', 'store', 'hotel', 'host', 'hosts',
  'manager', 'people', 'guy', 'lady', 'girl', 'boy', 'kids', 'kitchen', 'outside', 'inside', 'garden', 'seating', 'spot',
]);

export interface DishQuote {
  snippet: Snippet;
  tone: Tone;
  reviewIndex: number;
}

export interface DishStat {
  dish: string;
  reviews: number;
  positive: number;
  negative: number;
  neutral: number;
  quotes: DishQuote[];
}

function patternRanges(text: string, taken: Range[]): Range[] {
  const folded = fold(text);
  const out: Range[] = [];
  PATTERN.lastIndex = 0;
  for (const m of folded.matchAll(PATTERN)) {
    let phrase = m[1];
    let start = m.index! + m[0].length - phrase.length;
    const adj = phrase.match(LEADING_ADJ);
    if (adj) {
      phrase = phrase.slice(adj[0].length);
      start += adj[0].length;
    }
    const words = phrase.split(/\s+/);
    if (phrase.length < 3 || words.some((w) => NOT_DISH.has(w))) continue;
    const end = start + phrase.length;
    if (taken.some((r) => r.start < end && start < r.end)) continue;
    out.push({ start, end, keyword: phrase });
  }
  return out;
}

// Tone is judged on the clause around the dish, so "Good pizza, but the dessert was dry" stays positive for pizza.
const CONTRAST = /;|\b(?:but|however|although|though|whereas|except)\b/gi;
function clauseAround(text: string, r: Range): string {
  let start = 0;
  let end = text.length;
  for (const m of text.matchAll(CONTRAST)) {
    if (m.index! + m[0].length <= r.start) start = m.index! + m[0].length;
    else if (m.index! >= r.end) {
      end = m.index!;
      break;
    }
  }
  return text.slice(start, end);
}

const cache = new WeakMap<PlaceInfo, DishStat[]>();

// Dishes and drinks mentioned in a place's reviews, with one tone per review per dish.
export function findDishes(place: PlaceInfo): DishStat[] {
  const hit = cache.get(place);
  if (hit) return hit;
  const stats = new Map<string, DishStat>();
  place.reviews.forEach((rv, reviewIndex) => {
    const lex = findMatches(rv.text, MATCHERS);
    const all = [...lex, ...patternRanges(rv.text, lex)].sort((a, b) => a.start - b.start);
    const seen = new Set<string>();
    for (const r of all) {
      if (seen.has(r.keyword)) continue;
      seen.add(r.keyword);
      const same = all.filter((x) => x.keyword === r.keyword);
      const snippet = snippetAround(rv.text, r, same, 160);
      const sentence = snippetAround(rv.text, r, [r], 1000);
      const tone = toneOf(clauseAround(sentence.text, sentence.ranges[0] ?? { start: 0, end: 0, keyword: '' }), rv.rating);
      let s = stats.get(r.keyword);
      if (!s) stats.set(r.keyword, (s = { dish: r.keyword, reviews: 0, positive: 0, negative: 0, neutral: 0, quotes: [] }));
      s.reviews++;
      s[tone]++;
      s.quotes.push({ snippet, tone, reviewIndex });
    }
  });
  const out = [...stats.values()].sort((a, b) => b.reviews - a.reviews || b.positive - b.negative - (a.positive - a.negative));
  cache.set(place, out);
  return out;
}

// Dishes reviewers praise more than they criticise, for "known for" highlights.
export function praisedDishes(place: PlaceInfo, n = 2): DishStat[] {
  return findDishes(place)
    .filter((d) => d.positive > d.negative)
    .sort((a, b) => b.positive - a.positive || b.reviews - a.reviews)
    .slice(0, n);
}

export interface AreaDish {
  dish: string;
  positive: number;
  negative: number;
  mentions: number;
  places: { place: PlaceInfo; stat: DishStat }[];
}

export function areaDishes(places: PlaceInfo[], n = 8): AreaDish[] {
  const map = new Map<string, AreaDish>();
  for (const place of places) {
    for (const stat of findDishes(place)) {
      let d = map.get(stat.dish);
      if (!d) map.set(stat.dish, (d = { dish: stat.dish, positive: 0, negative: 0, mentions: 0, places: [] }));
      d.positive += stat.positive;
      d.negative += stat.negative;
      d.mentions += stat.reviews;
      d.places.push({ place, stat });
    }
  }
  for (const d of map.values()) d.places.sort((a, b) => b.stat.positive - b.stat.negative - (a.stat.positive - a.stat.negative));
  return [...map.values()]
    .sort((a, b) => b.places.length - a.places.length || b.positive - b.negative - (a.positive - a.negative) || b.mentions - a.mentions)
    .slice(0, n);
}
