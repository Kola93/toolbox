import { useMemo, useState } from 'react';
import { BOOTHS, CATEGORIES } from './data';
import { boothRelevance, type ScoutSettings } from './plan';
import { ALL_TOPICS, categoryTopic, customTopic, keywordList, type CustomSearch, type Topic } from './topics';

interface Props {
  draft: ScoutSettings;
  setDraft: (s: ScoutSettings) => void;
  /** Booths with a strong match per built-in topic. */
  counts: Record<string, number>;
}

export function countBooths(topic: Topic | null): number {
  if (!topic) return 0;
  return BOOTHS.filter((b) => boothRelevance(b.id, [topic]).matches.some((m) => m.level === 'strong')).length;
}

const GROUPS: [string, 'tech' | 'domain'][] = [
  ['Simulation tech', 'tech'],
  ['Domains & training', 'domain'],
];

export function TopicPicker({ draft, setDraft, counts }: Props) {
  const [catQuery, setCatQuery] = useState('');
  const [name, setName] = useState('');
  const [keywords, setKeywords] = useState('');
  const [editing, setEditing] = useState<string | null>(null);

  const toggle = (id: string) => setDraft({ ...draft, topics: draft.topics.includes(id) ? draft.topics.filter((x) => x !== id) : [...draft.topics, id] });
  const preview = useMemo(() => countBooths(customTopic({ id: 'preview', name, keywords })), [name, keywords]);
  const catCount = useMemo(() => countBooths(categoryTopic(draft.categories)), [draft.categories]);
  const customCounts = useMemo(() => Object.fromEntries(draft.customSearches.map((c) => [c.id, countBooths(customTopic(c))])), [draft.customSearches]);

  const save = () => {
    if (!keywordList(keywords).length) return;
    const entry: CustomSearch = { id: editing ?? `c${Date.now().toString(36)}`, name: name.trim(), keywords };
    const list = editing ? draft.customSearches.map((c) => (c.id === editing ? entry : c)) : [...draft.customSearches, entry];
    setDraft({ ...draft, customSearches: list, topics: draft.topics.includes(entry.id) ? draft.topics : [...draft.topics, entry.id] });
    setName('');
    setKeywords('');
    setEditing(null);
  };

  const cats = CATEGORIES.filter((c) => !catQuery || c.name.toLowerCase().includes(catQuery.toLowerCase()));

  return (
    <div className="topic-picker">
      {GROUPS.map(([label, group]) => (
        <div key={group}>
          <h3>{label}</h3>
          <div className="chips">
            {ALL_TOPICS.filter((t) => t.group === group).map((t) => {
              const on = draft.topics.includes(t.id);
              return (
                <button key={t.id} className={`chip${on ? ' on' : ''}`} style={on ? { borderColor: t.color } : undefined} aria-pressed={on} title={t.name} onClick={() => toggle(t.id)}>
                  {t.icon} {t.short} <span className="muted">· {counts[t.id] ?? 0}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <h3>Custom searches</h3>
      {draft.customSearches.length > 0 && (
        <div className="custom-list">
          {draft.customSearches.map((c, i) => {
            const on = draft.topics.includes(c.id);
            const t = customTopic(c, i);
            return (
              <div key={c.id} className="custom-row">
                <button className={`chip${on ? ' on' : ''}`} style={on && t ? { borderColor: t.color } : undefined} aria-pressed={on} onClick={() => toggle(c.id)}>
                  ⭐ {c.name || keywordList(c.keywords)[0]} <span className="muted">· {customCounts[c.id]}</span>
                </button>
                <span className="small muted ellipsis grow">{keywordList(c.keywords).join(', ')}</span>
                <button
                  className="icon-btn small"
                  aria-label={`Edit ${c.name}`}
                  onClick={() => {
                    setEditing(c.id);
                    setName(c.name);
                    setKeywords(c.keywords);
                  }}
                >
                  ✏️
                </button>
                <button
                  className="icon-btn small"
                  aria-label={`Delete ${c.name}`}
                  onClick={() => setDraft({ ...draft, customSearches: draft.customSearches.filter((x) => x.id !== c.id), topics: draft.topics.filter((x) => x !== c.id) })}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
      <div className="custom-form">
        <input className="input" placeholder="Name (e.g. Haptics)" aria-label="Custom search name" value={name} onChange={(e) => setName(e.target.value)} />
        <input
          className="input"
          placeholder="Keywords, comma separated (e.g. haptic, force feedback, glove)"
          aria-label="Custom search keywords"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <div className="row spread">
          <span className="small muted">{keywordList(keywords).length ? `${preview} booth${preview === 1 ? '' : 's'} match` : 'Matches names, descriptions and categories'}</span>
          <span className="row">
            {editing && (
              <button
                className="btn small"
                onClick={() => {
                  setEditing(null);
                  setName('');
                  setKeywords('');
                }}
              >
                Cancel
              </button>
            )}
            <button className="btn small primary" disabled={!keywordList(keywords).length} onClick={save}>
              {editing ? 'Save search' : '+ Add search'}
            </button>
          </span>
        </div>
      </div>

      <details className="cat-picker">
        <summary>
          <b>🏷️ Official I/ITSEC categories</b>{' '}
          <span className="muted small">{draft.categories.length ? `${draft.categories.length} selected · ${catCount} booths` : `${CATEGORIES.length} available`}</span>
        </summary>
        {draft.categories.length > 0 && (
          <div className="chips">
            {draft.categories.map((c) => (
              <button key={c} className="chip small on" onClick={() => setDraft({ ...draft, categories: draft.categories.filter((x) => x !== c) })} aria-label={`Remove ${c}`}>
                {c} ✕
              </button>
            ))}
            <button className="btn link small" onClick={() => setDraft({ ...draft, categories: [] })}>
              Clear
            </button>
          </div>
        )}
        <input className="input" type="search" placeholder="Filter categories…" aria-label="Filter categories" value={catQuery} onChange={(e) => setCatQuery(e.target.value)} />
        <div className="cat-list">
          {cats.map((c) => {
            const on = draft.categories.includes(c.name);
            return (
              <label key={c.name} className="cat-item">
                <input type="checkbox" checked={on} onChange={() => setDraft({ ...draft, categories: on ? draft.categories.filter((x) => x !== c.name) : [...draft.categories, c.name] })} />
                <span className="grow">{c.name}</span>
                <span className="muted small">{c.count}</span>
              </label>
            );
          })}
        </div>
      </details>
    </div>
  );
}
