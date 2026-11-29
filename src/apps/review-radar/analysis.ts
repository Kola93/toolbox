import { findMatches, snippetAround, type Matcher, type Snippet } from './keywords';
import { toneOf, type Tone } from './tone';
import type { PlaceInfo } from './types';

export type MatchStatus = 'confirmed' | 'summary' | 'likely' | 'none';

export interface Mention {
  source: 'review' | 'summary' | 'editorial';
  reviewIndex?: number;
  keyword: string;
  snippet: Snippet;
  tone: Tone;
}

export interface Analysis {
  mentions: Mention[];
  reviewHits: number;
  reviewsChecked: number;
  keywordCounts: Record<string, number>;
  coversAll: boolean;
  status: MatchStatus;
  tone: Record<Tone, number>;
  score: number;
}

const MAX_MENTIONS_PER_TEXT = 3;

function mentionsIn(text: string, matchers: Matcher[], rating?: number) {
  const ranges = findMatches(text, matchers);
  const mentions: { keyword: string; snippet: Snippet; tone: Tone }[] = [];
  const seen = new Set<string>();
  for (const r of ranges) {
    const snippet = snippetAround(text, r, ranges);
    if (seen.has(snippet.text)) continue;
    seen.add(snippet.text);
    mentions.push({ keyword: r.keyword, snippet, tone: toneOf(snippet.text, rating) });
    if (mentions.length >= MAX_MENTIONS_PER_TEXT) break;
  }
  return { mentions, keywords: new Set(ranges.map((r) => r.keyword)) };
}

export function analyzePlace(place: PlaceInfo, matchers: Matcher[]): Analysis {
  const mentions: Mention[] = [];
  const keywordCounts: Record<string, number> = Object.fromEntries(matchers.map((m) => [m.keyword, 0]));
  const tone: Record<Tone, number> = { positive: 0, negative: 0, neutral: 0 };
  let reviewHits = 0;

  place.reviews.forEach((rev, i) => {
    const found = mentionsIn(rev.text, matchers, rev.rating);
    if (found.mentions.length === 0) return;
    reviewHits++;
    found.keywords.forEach((k) => keywordCounts[k]++);
    found.mentions.forEach((f) => mentions.push({ source: 'review', reviewIndex: i, ...f }));
    // Count each review once for the tone summary, using its first mention.
    tone[found.mentions[0].tone]++;
  });

  let summaryHits = 0;
  for (const [source, text] of [
    ['summary', place.reviewSummary],
    ['editorial', place.editorialSummary],
  ] as const) {
    if (!text) continue;
    const found = mentionsIn(text, matchers);
    if (found.mentions.length) {
      summaryHits++;
      found.keywords.forEach((k) => {
        if (keywordCounts[k] === 0) keywordCounts[k] = 0.5;
      });
      found.mentions.forEach((f) => mentions.push({ source, ...f }));
    }
  }

  const coversAll = matchers.length > 0 && matchers.every((m) => keywordCounts[m.keyword] > 0);
  const status: MatchStatus =
    matchers.length === 0 ? 'none' : reviewHits > 0 ? 'confirmed' : summaryHits > 0 ? 'summary' : 'likely';

  const rating = place.rating ?? 3;
  const popularity = Math.log10((place.ratingCount ?? 0) + 1);
  const score =
    reviewHits * 3 +
    summaryHits * 2 +
    (coversAll && matchers.length > 1 ? 2 : 0) +
    (tone.positive - tone.negative) * 0.5 +
    (rating - 3) +
    popularity * 0.5;

  return { mentions, reviewHits, reviewsChecked: place.reviews.length, keywordCounts, coversAll, status, tone, score };
}

export const STATUS_LABEL: Record<MatchStatus, string> = {
  confirmed: 'Confirmed in reviews',
  summary: 'Mentioned in summary',
  likely: 'Likely (Google match)',
  none: '',
};
