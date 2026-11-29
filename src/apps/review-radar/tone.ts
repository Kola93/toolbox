export type Tone = 'positive' | 'negative' | 'neutral';

const POSITIVE = [
  'good', 'great', 'excellent', 'amazing', 'awesome', 'love', 'loved', 'lovely', 'delicious', 'tasty', 'fantastic',
  'perfect', 'best', 'friendly', 'nice', 'wonderful', 'recommend', 'recommended', 'fresh', 'clean', 'helpful',
  'attentive', 'cozy', 'cosy', 'beautiful', 'superb', 'outstanding', 'enjoyed', 'happy', 'impressed',
  'accommodating', 'safe', 'careful', 'knowledgeable', 'quick', 'fast', 'reasonable',
  'affordable', 'worth', 'gem', 'favourite', 'favorite', 'brilliant', 'top', 'quiet', 'spacious',
];
const NEGATIVE = [
  'bad', 'terrible', 'awful', 'horrible', 'poor', 'worst', 'disappointing', 'disappointed', 'rude', 'dirty',
  'cold', 'slow', 'bland', 'overpriced', 'expensive', 'avoid', 'sick', 'ill', 'dry', 'stale', 'noisy',
  'loud', 'mediocre', 'meh', 'lacking', 'limited', 'unfortunately', 'sadly', 'problem', 'issue', 'wrong',
  'contaminated', 'cross-contamination', 'crowded', 'waited', 'wait', 'unfriendly', 'gross', 'tiny', 'small',
];
const NEGATORS = new Set(['not', 'no', "n't", 'never', 'hardly', 'barely', 'without']);

const pos = new Set(POSITIVE);
const neg = new Set(NEGATIVE);

export function lexiconScore(sentence: string): number {
  const tokens = sentence.toLowerCase().replace(/n't\b/g, " n't").match(/[a-z'\-]+/g) ?? [];
  let score = 0;
  tokens.forEach((t, i) => {
    const window = tokens.slice(Math.max(0, i - 3), i);
    const negated = window.some((w) => NEGATORS.has(w));
    if (pos.has(t)) score += negated ? -1 : 1;
    else if (neg.has(t)) score += negated ? 0.5 : -1;
  });
  return score;
}

// The review's star rating is a strong prior; the sentence wording around the keyword can override it.
export function toneOf(sentence: string, reviewRating?: number): Tone {
  let score = lexiconScore(sentence);
  if (reviewRating != null) score += (reviewRating - 3) * 0.75;
  if (score >= 1) return 'positive';
  if (score <= -1) return 'negative';
  return 'neutral';
}

export const toneIcon: Record<Tone, string> = { positive: '👍', negative: '👎', neutral: '😐' };
