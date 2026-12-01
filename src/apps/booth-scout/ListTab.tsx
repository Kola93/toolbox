import { useMemo, useState } from 'react';
import { BOOTH_BY_ID, EXHIBITORS, type Exhibitor } from './data';
import type { States } from './plan';
import { TopicIcons } from './PlanTab';
import type { Relevance, Topic, TopicId } from './topics';

type Sort = 'match' | 'name' | 'booth';
type Filter = 'all' | 'focus' | 'todo' | 'must' | 'visited' | 'notes';

interface Props {
  states: States;
  rel: Map<number, Relevance>;
  topics: Topic[];
  planned: Set<number>;
  onOpen: (boothId: number) => void;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function ListTab({ states, rel, topics, planned, onOpen }: Props) {
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState<TopicId | 'any'>('any');
  const [filter, setFilter] = useState<Filter>('focus');
  const [sort, setSort] = useState<Sort>('match');

  const rows = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    const seen = new Set<string>();
    const out: { e: Exhibitor; score: number }[] = [];
    for (const e of EXHIBITORS) {
      if (e.boothId == null) continue;
      // Exhibitors with several booths appear once per booth; identical rows are merged.
      const key = `${e.name}|${e.boothId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const r = rel.get(e.boothId);
      const st = states[e.boothId] ?? {};
      if (filter === 'focus' && !r?.matches.some((m) => m.level === 'strong')) continue;
      if (filter === 'todo' && (st.visited || !(planned.has(e.boothId) || st.priority === 'must'))) continue;
      if (filter === 'must' && st.priority !== 'must') continue;
      if (filter === 'visited' && !st.visited) continue;
      if (filter === 'notes' && !st.note && !st.followUp && !st.rating) continue;
      if (topic !== 'any' && !r?.matches.some((m) => m.topic === topic)) continue;
      if (words.length) {
        const hay = fold(`${e.name} ${e.booth} ${e.desc} ${e.cats.join(' ')} ${st.note ?? ''}`);
        if (!words.every((w) => hay.includes(w))) continue;
      }
      out.push({ e, score: (r?.score ?? 0) + (fold(e.name).includes(fold(q)) && q ? 10 : 0) });
    }
    const by: Record<Sort, (a: (typeof out)[number], b: (typeof out)[number]) => number> = {
      match: (a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name),
      name: (a, b) => a.e.name.localeCompare(b.e.name),
      booth: (a, b) => a.e.booth.localeCompare(b.e.booth, undefined, { numeric: true }),
    };
    return out.sort(by[sort]);
  }, [q, topic, filter, sort, rel, states, planned]);

  return (
    <div className="scout-pane">
      <input className="input" type="search" placeholder="Search exhibitors, booth #, products, notes…" aria-label="Search exhibitors" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips scroll" aria-label="Filter">
        {(
          [
            ['focus', '🎯 My topics'],
            ['all', 'All'],
            ['todo', '📅 To visit'],
            ['must', '⭐ Must see'],
            ['visited', '✅ Visited'],
            ['notes', '📝 Notes'],
          ] as [Filter, string][]
        ).map(([f, label]) => (
          <button key={f} className={`chip small${filter === f ? ' on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {label}
          </button>
        ))}
      </div>
      <div className="chips scroll" aria-label="Topic">
        <button className={`chip small${topic === 'any' ? ' on' : ''}`} onClick={() => setTopic('any')}>
          Any topic
        </button>
        {topics.map((t) => (
          <button key={t.id} className={`chip small${topic === t.id ? ' on' : ''}`} style={topic === t.id ? { borderColor: t.color } : undefined} onClick={() => setTopic(t.id)}>
            {t.icon} {t.short}
          </button>
        ))}
      </div>
      <div className="row spread small">
        <span className="muted">{rows.length} exhibitors</span>
        <label>
          Sort{' '}
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="match">Best match</option>
            <option value="booth">Booth number</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>
      <ul className="exh-list">
        {rows.map(({ e }) => {
          const st = states[e.boothId!] ?? {};
          return (
            <li key={`${e.id}-${e.boothId}`}>
              <button className={`exh-row${st.visited ? ' done' : ''}`} onClick={() => onOpen(e.boothId!)}>
                <span className="booth-no">{BOOTH_BY_ID.get(e.boothId!)?.label}</span>
                <span className="grow">
                  <b>
                    {st.priority === 'must' && '⭐ '}
                    {st.priority === 'skip' && '🚫 '}
                    {e.name}
                  </b>{' '}
                  <TopicIcons rel={rel.get(e.boothId!)} topics={topics} />
                  <span className="small muted block">{e.desc ? `${e.desc.slice(0, 110)}${e.desc.length > 110 ? '…' : ''}` : e.cats.slice(0, 3).join(' · ')}</span>
                </span>
                <span className="exh-flags" aria-label={[st.visited && 'visited', planned.has(e.boothId!) && 'planned', st.note && 'has notes'].filter(Boolean).join(', ')}>
                  {st.visited ? '✅' : planned.has(e.boothId!) ? '📅' : ''}
                  {st.note ? '📝' : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
