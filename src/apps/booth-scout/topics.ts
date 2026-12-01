import type { Exhibitor } from './data';

export type TopicId = 'ai' | 'procedural' | 'openworld' | 'twins' | 'unreal' | 'custom';

export interface Topic {
  id: TopicId;
  name: string;
  short: string;
  icon: string;
  color: string;
  /** Direct mentions: count as a strong match. */
  strong: RegExp[];
  /** Adjacent technology: count as related. */
  related: RegExp[];
  /** Official exhibitor categories that count as strong / related. */
  strongCats: string[];
  relatedCats: string[];
}

const ci = (s: string) => new RegExp(s, 'gi');

export const TOPICS: Topic[] = [
  {
    id: 'ai',
    name: 'AI & machine learning',
    short: 'AI',
    icon: '🤖',
    color: '#7048e8',
    strong: [
      /\b(?:A\.I\.|AI|AI\/ML|GenAI|LLMs?)\b/g,
      ci('artificial intelligence|machine learning|deep learning|generative ai|large language models?|neural networks?|computer vision|natural language processing|reinforcement learning|agentic'),
    ],
    related: [ci('\\bautonom(?:y|ous)\\b|predictive analytics|data science|intelligent tutoring|adaptive learning')],
    strongCats: ['Artificial Intelligence'],
    relatedCats: ['Big Data'],
  },
  {
    id: 'procedural',
    name: 'Procedural generation',
    short: 'Procedural',
    icon: '🧬',
    color: '#0c8599',
    strong: [
      ci(
        'procedural(?:ly)?|\\bPCG\\b|terrain (?:generation|database generation|creation)|terrain databases?|automat\\w* (?:terrain|content|scenario|scene|world)\\w*|scenario generation|generative 3d|content generation|world[- ]building|geotypical|synthetic data|rapid(?:ly)? (?:terrain|generat\\w*)|3d (?:terrain|environment|world)s? (?:generation|creation)',
      ),
    ],
    related: [ci('geo-?specific|\\bterrain\\b|synthetic environments?')],
    strongCats: [],
    relatedCats: ['Simulation Toolkits', 'Visual Computing'],
  },
  {
    id: 'openworld',
    name: 'Open world & whole-earth',
    short: 'Open world',
    icon: '🌍',
    color: '#2b8a3e',
    strong: [
      ci(
        'open[- ]world|whole[- ]earth|one world terrain|\\bOWT\\b|global terrain|round[- ]earth|3d tiles|planet[- ]scale|planetary|world[- ]scale|entire (?:earth|globe|planet)|massively|large[- ]scale (?:terrain|environment|world|simulation)s?|seamless (?:terrain|world|database)s?',
      ),
    ],
    related: [ci('\\bgeospatial\\b|geo-?specific|\\bterrain\\b')],
    strongCats: [],
    relatedCats: ['Electronic Training/Synthetic Environments'],
  },
  {
    id: 'twins',
    name: 'Digital & world twins',
    short: 'Twins',
    icon: '🪞',
    color: '#e67700',
    strong: [ci('digital twins?|world twins?|reality (?:capture|mesh(?:es)?|model(?:ing)?)|photogrammetr\\w*|point clouds?|\\blidar\\b|gaussian splat\\w*|\\bNeRFs?\\b|3d reconstruction|digital engineering')],
    related: [ci('\\b3d (?:model|map)\\w*|\\bgeospatial\\b')],
    strongCats: ['Digital Twins/Digital Engineering'],
    relatedCats: [],
  },
  {
    id: 'unreal',
    name: 'Unreal Engine',
    short: 'Unreal',
    icon: '🎮',
    color: '#1c7ed6',
    strong: [ci('unreal(?: engine)?|\\bUE ?[45]\\b|epic games|metahumans?|pixel streaming')],
    related: [/\b(?:game engines?|real-time 3D|Unity|Omniverse|Godot)\b/g],
    strongCats: [],
    relatedCats: ['Gaming'],
  },
];

export const TOPIC_BY_ID = Object.fromEntries(TOPICS.map((t) => [t.id, t])) as Record<TopicId, Topic>;

export const CUSTOM_COLOR = '#c2255c';

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A user-defined topic from comma-separated keywords. */
export function customTopic(keywords: string): Topic | null {
  const words = keywords
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);
  if (!words.length) return null;
  return {
    id: 'custom',
    name: `My keywords: ${words.join(', ')}`,
    short: 'Mine',
    icon: '⭐',
    color: CUSTOM_COLOR,
    strong: [new RegExp(`\\b(?:${words.map(escape).join('|')})`, 'gi')],
    related: [],
    strongCats: [],
    relatedCats: [],
  };
}

export interface TopicMatch {
  topic: TopicId;
  level: 'strong' | 'related';
  terms: string[];
}

export interface Relevance {
  matches: TopicMatch[];
  /** 3 per strong topic + 1 per related topic, plus a little for each extra distinct term. */
  score: number;
}

function terms(text: string, res: RegExp[]): string[] {
  const out = new Set<string>();
  for (const re of res) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) out.add(m[0].toLowerCase());
  }
  return [...out];
}

export function relevance(e: Pick<Exhibitor, 'name' | 'desc' | 'cats'>, topics: Topic[]): Relevance {
  const text = `${e.name}\n${e.desc}`;
  const matches: TopicMatch[] = [];
  let score = 0;
  for (const t of topics) {
    const s = [...terms(text, t.strong), ...e.cats.filter((c) => t.strongCats.includes(c))];
    if (s.length) {
      matches.push({ topic: t.id, level: 'strong', terms: s });
      score += 3 + Math.min(3, s.length - 1) * 0.5;
      continue;
    }
    const r = [...terms(text, t.related), ...e.cats.filter((c) => t.relatedCats.includes(c))];
    if (r.length) {
      matches.push({ topic: t.id, level: 'related', terms: r });
      score += 1;
    }
  }
  return { matches, score };
}

/** Character ranges of topic terms in a text, for highlighting. */
export function highlightRanges(text: string, topics: Topic[]): { start: number; end: number; color: string }[] {
  const out: { start: number; end: number; color: string }[] = [];
  for (const t of topics) {
    for (const re of [...t.strong, ...t.related]) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) out.push({ start: m.index!, end: m.index! + m[0].length, color: t.color });
    }
  }
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  return out.filter((r, i) => !out.slice(0, i).some((p) => r.start < p.end && p.start < r.end));
}
