export interface Range {
  start: number;
  end: number;
  keyword: string;
}

export interface Matcher {
  keyword: string;
  regex: RegExp;
}

export function parseKeywords(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(',')) {
    const k = raw.trim().replace(/\s+/g, ' ').toLowerCase();
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(k);
    }
  }
  return out;
}

// Strips accents per character while keeping string length, so match indices map back to the original text.
export function fold(text: string): string {
  let out = '';
  for (const ch of text) {
    const f = ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    out += f.length === ch.length ? f : ch;
  }
  return out;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// "gluten free" also matches "Gluten-Free", "glutenfree", "gluten free options"; the last word allows plural endings.
export function buildMatcher(keyword: string): Matcher {
  const words = fold(keyword).split(/[\s\-]+/).filter(Boolean);
  const parts = words.map((w, i) => {
    const e = escapeRegex(w);
    if (i !== words.length - 1) return e;
    if (/[^aeiou]y$/.test(w)) return `${escapeRegex(w.slice(0, -1))}(?:y|ies)`;
    return `${e}(?:s|es|'s)?`;
  });
  const body = parts.join('[\\s\\-]*');
  return { keyword, regex: new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu') };
}

export function buildMatchers(keywords: string[]): Matcher[] {
  return keywords.map(buildMatcher);
}

export function findMatches(text: string, matchers: Matcher[]): Range[] {
  if (!text || matchers.length === 0) return [];
  const folded = fold(text);
  const ranges: Range[] = [];
  for (const m of matchers) {
    m.regex.lastIndex = 0;
    for (const hit of folded.matchAll(m.regex)) {
      ranges.push({ start: hit.index!, end: hit.index! + hit[0].length, keyword: m.keyword });
    }
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: Range[] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r.start < last.end) continue;
    merged.push(r);
  }
  return merged;
}

export interface Segment {
  text: string;
  hit: boolean;
}

export function toSegments(text: string, ranges: Range[]): Segment[] {
  const segs: Segment[] = [];
  let pos = 0;
  for (const r of ranges) {
    if (r.start > pos) segs.push({ text: text.slice(pos, r.start), hit: false });
    segs.push({ text: text.slice(r.start, r.end), hit: true });
    pos = r.end;
  }
  if (pos < text.length) segs.push({ text: text.slice(pos), hit: false });
  return segs;
}

export interface Snippet {
  text: string;
  ranges: Range[];
}

// Returns the sentence around a match (trimmed to maxLen), with ranges re-based to the snippet.
export function snippetAround(text: string, range: Range, allRanges: Range[], maxLen = 200): Snippet {
  let start = range.start;
  while (start > 0 && !/[.!?\n]/.test(text[start - 1])) start--;
  let end = range.end;
  while (end < text.length && !/[.!?\n]/.test(text[end])) end++;
  if (end < text.length) end++;
  while (start < range.start && /\s/.test(text[start])) start++;

  let prefix = '';
  let suffix = '';
  if (end - start > maxLen) {
    const half = Math.floor((maxLen - (range.end - range.start)) / 2);
    const ns = Math.max(start, range.start - half);
    const ne = Math.min(end, range.end + half);
    if (ns > start) prefix = '…';
    if (ne < end) suffix = '…';
    start = ns;
    end = ne;
  }
  const body = text.slice(start, end).trim();
  const lead = text.slice(start, end).length - text.slice(start, end).trimStart().length;
  const offset = start + lead - prefix.length;
  const ranges = allRanges
    .filter((r) => r.start >= start && r.end <= end)
    .map((r) => ({ ...r, start: r.start - offset, end: r.end - offset }));
  return { text: prefix + body + suffix, ranges };
}
