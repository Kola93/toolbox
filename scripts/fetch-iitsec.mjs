// Builds the offline I/ITSEC exhibit-hall dataset used by the Booth Scout mini app.
// Usage: node scripts/fetch-iitsec.mjs
// Sources: the public a2z floor-plan API (booth geometry, markings) and public booth profile pages.
import { writeFile } from 'node:fs/promises';

const EVENT = 807;
const MAP = 786;
const APP = 'ik9Z0BUFIsMeaJIDwQcPOEpQJCRYIeX9hacbX9%2F3PWS3gXOCutdndqx%2BfKNBsJts';
const OUT = new URL('../src/apps/booth-scout/data/iitsec2026.json', import.meta.url);
const UA = { 'User-Agent': 'PocketDeck Booth Scout (personal attendee planner)' };

async function jsonp(kind) {
  const url = `https://img14.a2zinc.net/api/${kind}?callback=cb&mapId=${MAP}&eventId=${EVENT}&appId=${APP}&floorplanViewType=VIEW3&langId=1`;
  const text = await (await fetch(url, { headers: UA })).text();
  return JSON.parse(text.slice(text.indexOf('(') + 1, text.lastIndexOf(')')));
}

const decode = (s) =>
  s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&reg;/g, '®')
    .replace(/&trade;/g, '™')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

async function profile(id) {
  const url = `https://exhibits.iitsec.org/2026/public/eBooth.aspx?BoothID=${id}&Nav=False`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const h = await (await fetch(url, { headers: UA })).text();
      const pick = (re) => {
        const m = h.match(re);
        return m?.[1] ? decode(m[1]) : '';
      };
      const ctl = h.indexOf('eBoothControls');
      const start = ctl >= 0 ? h.indexOf('</ul>', ctl) + 5 : -1;
      const end = start > 0 ? h.indexOf('<div id="Video"', start) : -1;
      const cats = [...h.matchAll(/class="ProductCategoryLi"><a[^>]*>([^<]+)<\/a>/g)].map((m) => decode(m[1]));
      return {
        city: [pick(/BoothContactCity">([^<]*)</), pick(/BoothContactState">([^<]*)</)].join(' ').replace(/\s+/g, ' ').replace(/,\s*$/, '').trim(),
        country: pick(/BoothContactCountry">([^<]*)</),
        url: pick(/class="aa-BoothContactUrl">([^<]*)</),
        desc: start > 0 && end > start ? decode(h.slice(start, end)) : '',
        cats,
      };
    } catch (e) {
      if (attempt === 2) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

const round = (v) => Math.round(v * 1000) / 1000;

const booths = await jsonp('exhibitor');
const markings = await jsonp('marking');
console.log(`${booths.length} booth records, ${markings.length} markings`);

// Placeholder rows (0×0) are co-exhibitors; attach them to the real booth with the same label.
const real = booths.filter((b) => b.geometry.w > 0 && b.geometry.h > 0);
const byLabel = new Map(real.map((b) => [b.label.text, b]));

const exhibitors = [];
let done = 0;
const queue = [...booths];
async function worker() {
  while (queue.length) {
    const b = queue.shift();
    const p = await profile(b.id);
    const booth = b.geometry.w > 0 ? b : byLabel.get(b.label.text);
    exhibitors.push({ id: b.id, name: b.name.trim(), booth: b.label.text, boothId: booth?.id ?? null, ...p });
    if (++done % 50 === 0) console.log(`${done}/${booths.length}`);
    await new Promise((r) => setTimeout(r, 120));
  }
}
await Promise.all(Array.from({ length: 4 }, worker));

exhibitors.sort((a, b) => a.name.localeCompare(b.name));
const data = {
  event: 'I/ITSEC 2026',
  fetchedAt: new Date().toISOString(),
  source: 'https://exhibits.iitsec.org/2026/public/EventMap.aspx',
  // Map units are ~0.989 per 10 ft; y grows downward (negated from the source's latitude-style values).
  booths: real.map((b) => ({ id: b.id, label: b.label.text, x: round(b.geometry.x), y: round(-b.geometry.y), w: round(b.geometry.w), h: round(b.geometry.h), size: b.dimension })),
  markings: markings.map((m) => ({ name: m.properties.name, kind: m.properties.type, x: round(m.geometry.x), y: round(-m.geometry.y), w: round(m.geometry.w), h: round(m.geometry.h) })),
  exhibitors,
};
await writeFile(OUT, JSON.stringify(data));
console.log(`Wrote ${exhibitors.length} exhibitors, ${data.booths.length} booths, ${exhibitors.filter((e) => e.desc).length} with descriptions`);
