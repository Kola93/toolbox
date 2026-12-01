import type { Exhibitor } from './data';

export type TopicId = string;
export type TopicGroup = 'tech' | 'domain' | 'custom' | 'category';

export interface Topic {
  id: TopicId;
  name: string;
  short: string;
  icon: string;
  color: string;
  group?: TopicGroup;
  /** Direct mentions: count as a strong match. */
  strong: RegExp[];
  /** Adjacent technology: count as related. */
  related: RegExp[];
  /** Official exhibitor categories that count as strong / related. */
  strongCats: string[];
  relatedCats: string[];
  /** Custom searches also look inside category names. */
  catText?: RegExp;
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

const T = (
  group: TopicGroup,
  id: string,
  name: string,
  short: string,
  icon: string,
  color: string,
  strong: string,
  strongCats: string[],
  extra: Partial<Topic> = {},
): Topic => ({ id, name, short, icon, color, group, strong: [ci(strong)], related: [], strongCats, relatedCats: [], ...extra });

// More choices for other attendees; matched on descriptions plus the official I/ITSEC categories.
export const MORE_TOPICS: Topic[] = [
  T('tech', 'xr', 'AR / VR / XR', 'XR', '🥽', '#ae3ec9', 'augmented reality|virtual reality|mixed reality|extended reality|head[- ]mounted displays?|\\bHMDs?\\b|headsets?|\\bimmersive', ['AR/VR'], {
    strong: [/\b(?:AR|VR|XR|MR)\b/g, ci('augmented reality|virtual reality|mixed reality|extended reality|head[- ]mounted displays?|\\bHMDs?\\b|headsets?|\\bimmersive')],
  }),
  T('tech', 'lvc', 'LVC & distributed sim', 'LVC', '🔗', '#5c7cfa', '\\bLVC\\b|live,? virtual,? (?:and )?constructive|distributed simulation|\\bHLA\\b|\\bDIS\\b|interoperab\\w*|synthetic training environment|\\bSTE\\b|federat\\w*', [
    'LVC (Live, Virtual, Constructive)',
    'Distributed Simulation and Learning',
    'DIS IEEE 1278.1x or HLA 1516 Capable',
  ]),
  T('tech', 'displays', 'Displays & projection', 'Displays', '🖥️', '#15aabf', 'projectors?|projection|LED (?:walls?|displays?)|\\bdomes?\\b|collimated|image generators?|\\bIGs?\\b|visual systems?', ['Visual Display Products', 'Visual Computing']),
  T('tech', 'computing', 'Computing, cloud & data', 'Computing', '💽', '#495057', '\\bGPUs?\\b|workstations?|servers?|\\bcloud\\b|edge computing|high[- ]performance computing|\\bHPC\\b|big data|data (?:platform|analytics|fabric)', ['Computer Hardware', 'Cloud Computing', 'Big Data']),
  T('tech', 'motion', 'Motion & haptics', 'Motion', '🕹️', '#d6336c', 'haptics?|force feedback|motion (?:platforms?|bases?|seats?|systems?|cueing)|6[- ]?DOF|treadmills?', ['Physical Training Equipment']),
  T('tech', 'aar', 'After-action & analytics', 'AAR', '📈', '#2f9e44', 'after[- ]action|debrief\\w*|performance (?:analytics|data|measurement|assessment)|assessments?|dashboards?|learning analytics', ['Pre-Brief/After Action Review Technologies', 'Exercise Management']),
  T('domain', 'flight', 'Flight & aircrew training', 'Flight', '✈️', '#1971c2', 'flight simulat\\w*|full[- ]flight|cockpits?|pilot training|aircrew|rotary[- ]wing|helicopter', ['Flight Simulation & Training', 'Aircrew Trainers', 'Aerospace Simulation & Training']),
  T('domain', 'vehicles', 'Vehicle & driver trainers', 'Vehicles', '🚚', '#a61e4d', 'driv(?:er|ing) (?:training|simulat\\w*)|vehicle (?:trainers?|simulat\\w*)|\\btanks?\\b|armou?red vehicles?|convoy', ['Vehicle Trainers', 'Operator/Driver Trainers']),
  T('domain', 'maritime', 'Maritime & naval', 'Maritime', '⚓', '#0b7285', 'maritime|naval|ship(?:handling|board)?s?|submarines?|vessels?|\\bnavy\\b|bridge simulat\\w*', ['Shiphandling Trainers']),
  T('domain', 'weapons', 'Weapons & small arms', 'Weapons', '🎯', '#c92a2a', 'small arms|marksmanship|weapons? (?:trainers?|simulat\\w*|systems?)|firearms?|shooting|use of force|gunnery', ['Small Arms Training', 'Weapon Systems Trainers & Equipment', 'Tactics Trainers']),
  T('domain', 'medical', 'Medical & healthcare', 'Medical', '🩺', '#e8590c', 'medical|healthcare|casualty|trauma|patients?|surgical|combat medic\\w*|manikins?|tccc', ['Healthcare Simulation & Training']),
  T('domain', 'unmanned', 'Drones & unmanned', 'Drones', '🛸', '#5f3dc4', 'drones?|\\bUAS\\b|\\bUAVs?\\b|unmanned|counter-UAS|\\bC-UAS\\b|robot\\w*|swarm\\w*', ['Drone/Unmanned']),
  T('domain', 'space', 'Space', 'Space', '🚀', '#364fc7', 'satellites?|orbital|spacecraft|space (?:domain|force|operations|systems|situational)|launch vehicles?', ['Space Simulation']),
  T('domain', 'cyber', 'Cyber', 'Cyber', '🛡️', '#087f5b', 'cyber\\w*|zero trust|penetration test\\w*|network defen[cs]e', ['Cyber', 'Simulation Security']),
  T('domain', 'learning', 'Training design & e-learning', 'Learning', '🎓', '#f08c00', 'e-?learning|learning management|\\bLMS\\b|instructional (?:design|systems)|courseware|micro-?learning|\\bSCORM\\b|\\bxAPI\\b|curriculum', [
    'Instructional Systems Design',
    'Distance Learning',
    'Classroom Training Products & Services',
    'Educational Products & Services',
    'Training Services',
  ]),
  T('domain', 'smallbiz', 'Small business & SBIR', 'Small biz', '🌱', '#66a80f', '\\bSBIR\\b|\\bSTTR\\b|small business|veteran-owned|woman-owned|\\bHUBZone\\b', ['Small Business', 'SBIR Phase III Eligible']),
];

for (const t of TOPICS) t.group = 'tech';
/** Every built-in topic people can choose from. */
export const ALL_TOPICS: Topic[] = [...TOPICS, ...MORE_TOPICS];

export const CUSTOM_COLOR = '#c2255c';
const CUSTOM_COLORS = ['#c2255c', '#e67700', '#2b8a3e', '#1864ab', '#862e9c', '#0c8599'];

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface CustomSearch {
  id: string;
  name: string;
  /** Comma-separated words or phrases. */
  keywords: string;
}

export function keywordList(keywords: string): string[] {
  return keywords
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);
}

/** A user-defined topic: any of the keywords (word starts, case-insensitive) in the name, description or categories. */
export function customTopic(c: CustomSearch, index = 0): Topic | null {
  const words = keywordList(c.keywords);
  if (!words.length) return null;
  const re = new RegExp(`\\b(?:${words.map(escape).join('|')})`, 'gi');
  return {
    id: c.id,
    name: c.name || words.join(', '),
    short: c.name || words[0],
    icon: '⭐',
    color: CUSTOM_COLORS[index % CUSTOM_COLORS.length],
    group: 'custom',
    strong: [re],
    related: [],
    strongCats: [],
    relatedCats: [],
    catText: re,
  };
}

/** Selected official exhibitor categories, as one topic. */
export function categoryTopic(categories: string[]): Topic | null {
  if (!categories.length) return null;
  return {
    id: 'cats',
    name: `Categories: ${categories.join(', ')}`,
    short: categories.length === 1 ? categories[0] : `${categories.length} categories`,
    icon: '🏷️',
    color: '#495057',
    group: 'category',
    strong: [],
    related: [],
    strongCats: categories,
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
    const s = [
      ...terms(text, t.strong),
      ...e.cats.filter((c) => {
        if (t.strongCats.includes(c)) return true;
        if (!t.catText) return false;
        t.catText.lastIndex = 0;
        return t.catText.test(c);
      }),
    ];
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
