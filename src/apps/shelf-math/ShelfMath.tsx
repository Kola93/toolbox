import { useRef, useState } from 'react';
import { navigate } from '../../nav';
import { KEYS, useStore } from '../../storage';
import { recognizeLabel, thumbnail } from './ocr';
import {
  BASE_OF,
  dealLabel,
  dealMinQty,
  parseLabel,
  rank,
  toNumber,
  unitPrice,
  type Base,
  type Deal,
  type Item,
  type LabelGuess,
  type QtyUnit,
} from './units';
import './shelf-math.css';

const MAX_ITEMS = 12;
const UNITS: QtyUnit[] = ['g', 'kg', 'ml', 'cl', 'l', 'pcs'];
const CURRENCIES = ['€', '£', '$', 'kr', ''];
const LETTERS = 'ABCDEFGHIJKL';

interface Settings {
  currency: string;
  per100: boolean;
}

interface Draft {
  id: string;
  isNew: boolean;
  name: string;
  price: string;
  count: string;
  amount: string;
  unit: QtyUnit;
  dealKind: Deal['kind'];
  dealA: string;
  dealB: string;
  thumb?: string;
  guess?: LabelGuess;
  ocr: 'none' | 'running' | 'done' | 'error';
  progress: number;
  status: string;
}

const num = (s: string): number | null => {
  const t = s.trim();
  if (!t) return null;
  const v = toNumber(t);
  return Number.isFinite(v) && v > 0 ? v : null;
};

function draftDeal(d: Draft): Deal {
  const a = num(d.dealA);
  const b = num(d.dealB);
  if (d.dealKind === 'buyPay' && a && b && b < a) return { kind: 'buyPay', buy: a, pay: b };
  if (d.dealKind === 'bundle' && a && b) return { kind: 'bundle', qty: a, price: b };
  if (d.dealKind === 'percent' && a && a < 100) return { kind: 'percent', off: a };
  return { kind: 'none' };
}

function toItem(d: Draft): Item {
  return {
    id: d.id,
    name: d.name.trim(),
    price: num(d.price),
    count: Math.max(1, Math.round(num(d.count) ?? 1)),
    amount: num(d.amount),
    unit: d.unit,
    deal: draftDeal(d),
    thumb: d.thumb,
  };
}

function fromItem(it: Item): Draft {
  const dl = it.deal;
  return {
    id: it.id,
    isNew: false,
    name: it.name,
    price: it.price != null ? String(it.price) : '',
    count: String(it.count),
    amount: it.amount != null ? String(it.amount) : '',
    unit: it.unit,
    dealKind: dl.kind,
    dealA: dl.kind === 'buyPay' ? String(dl.buy) : dl.kind === 'bundle' ? String(dl.qty) : dl.kind === 'percent' ? String(dl.off) : '',
    dealB: dl.kind === 'buyPay' ? String(dl.pay) : dl.kind === 'bundle' ? String(dl.price) : '',
    thumb: it.thumb,
    ocr: 'none',
    progress: 0,
    status: '',
  };
}

function applyDeal(d: Draft, deal: Deal): Draft {
  const x = fromItem({ id: '', name: '', price: null, count: 1, amount: null, unit: 'g', deal });
  return { ...d, dealKind: x.dealKind, dealA: x.dealA, dealB: x.dealB };
}

export default function ShelfMath() {
  const [items, setItems] = useStore<Item[]>(KEYS.shelf, []);
  const [settings, setSettings] = useStore<Settings>(KEYS.shelfSettings, { currency: '€', per100: false });
  const [draft, setDraft] = useState<Draft | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const sym = settings.currency;

  const money = (v: number) => `${sym}${v.toFixed(v < 0.1 ? 3 : 2)}`;
  const perLabel = (b: Base) => (b === 'pcs' ? 'item' : settings.per100 ? (b === 'kg' ? '100 g' : '100 ml') : b === 'kg' ? 'kg' : 'l');
  const perValue = (v: number, b: Base) => (settings.per100 && b !== 'pcs' ? v / 10 : v);
  const fmtUnit = (v: number, b: Base) => `${money(perValue(v, b))}/${perLabel(b)}`;
  const sizeText = (it: Item) => (it.amount ? `${it.count > 1 ? `${it.count} × ` : ''}${it.amount} ${it.unit === 'pcs' ? (it.amount === 1 ? 'item' : 'items') : it.unit}` : 'size?');

  const nextName = () => `Product ${LETTERS[items.length] ?? items.length + 1}`;
  const blank = (): Draft => ({
    id: Date.now().toString(36),
    isNew: true,
    name: '',
    price: '',
    count: '1',
    amount: '',
    unit: 'g',
    dealKind: 'none',
    dealA: '',
    dealB: '',
    ocr: 'none',
    progress: 0,
    status: '',
  });

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    const base = { ...blank(), ocr: 'running' as const, status: 'Preparing…' };
    setDraft(base);
    try {
      const { text, thumb } = await recognizeLabel(file, (p, status) =>
        setDraft((d) => (d && d.id === base.id ? { ...d, progress: p, status } : d)),
      );
      const guess = parseLabel(text);
      setDraft((d) => {
        if (!d || d.id !== base.id) return d;
        let next: Draft = { ...d, thumb, guess, ocr: 'done' };
        if (!d.name && guess.name) next.name = guess.name;
        if (!d.price && guess.prices[0] != null) next.price = String(guess.prices[0]);
        const q = guess.quantities[0];
        if (!d.amount && q) next = { ...next, amount: String(q.amount), count: String(q.count), unit: q.unit };
        if (d.dealKind === 'none' && guess.deals[0]) next = applyDeal(next, guess.deals[0].deal);
        return next;
      });
      if (guess.currency && items.length === 0 && guess.currency !== sym) setSettings({ ...settings, currency: guess.currency });
    } catch (e) {
      console.warn('OCR failed', e);
      const thumb = await thumbnail(file).catch(() => undefined);
      setDraft((d) =>
        d && d.id === base.id ? { ...d, thumb, ocr: 'error', status: navigator.onLine ? "Couldn't read the label." : 'Text reading needs internet the first time.' } : d,
      );
    }
  };

  const save = () => {
    if (!draft) return;
    const it = toItem(draft);
    if (!it.name) it.name = draft.isNew ? nextName() : 'Product';
    setItems((list) => (draft.isNew ? [...list, it] : list.map((x) => (x.id === it.id ? it : x))));
    setDraft(null);
  };

  const groups = rank(items);
  const main = groups.find((g) => g.base && g.rows.filter((r) => r.up).length > 1);
  const winner = main?.rows[0];
  const runnerUp = main?.rows[1];

  const preview = draft ? unitPrice(toItem(draft)) : null;
  const previewRegular = preview && preview.regular !== preview.value ? preview.regular : null;
  const labelUp = draft?.guess?.unitPrices.find((u) => u.base === BASE_OF[draft.unit]);
  const labelMismatch = preview && labelUp ? Math.abs(preview.regular / labelUp.value - 1) > 0.03 : false;

  return (
    <div className="shelf">
      <header className="bar">
        <button className="icon-btn" aria-label="Back to PocketDeck" onClick={() => navigate('/')}>
          ←
        </button>
        <h1>🛒 Shelf Math</h1>
        <button
          className="chip small"
          aria-label={`Currency ${sym || 'none'}. Tap to change`}
          onClick={() => setSettings({ ...settings, currency: CURRENCIES[(CURRENCIES.indexOf(sym) + 1) % CURRENCIES.length] })}
        >
          {sym || '¤'}
        </button>
        <button className={`chip small${settings.per100 ? ' on' : ''}`} aria-pressed={settings.per100} onClick={() => setSettings({ ...settings, per100: !settings.per100 })}>
          per 100
        </button>
      </header>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => (onPhoto(e.target.files?.[0]), (e.target.value = ''))} />
      <input ref={galleryRef} type="file" accept="image/*" hidden onChange={(e) => (onPhoto(e.target.files?.[0]), (e.target.value = ''))} />

      <main className="shelf-main">
        {items.length === 0 ? (
          <section className="card shelf-empty">
            <h2>Which one is really cheaper?</h2>
            <p>Photograph two or more shelf labels. Shelf Math reads the price, size and offers, then ranks them by price per kg, litre or item, including deals like “3 for 2”.</p>
            <ol className="small muted">
              <li>Fill the photo with one label, in good light.</li>
              <li>Check the numbers it found and fix anything it misread.</li>
              <li>Add the next product.</li>
            </ol>
            <p className="small muted">Labels are read on your phone; photos are never uploaded. The first scan downloads the text reader (~5 MB).</p>
          </section>
        ) : (
          <>
            {winner?.up && runnerUp?.up && (
              <section className="verdict" role="status">
                🏆 <b>{winner.item.name}</b> is cheapest at <b>{fmtUnit(winner.up.value, winner.up.base)}</b>
                {' — '}
                {Math.round((1 - winner.up.value / runnerUp.up.value) * 100)}% less than {runnerUp.item.name}.
                {winner.item.deal.kind !== 'none' && dealMinQty(winner.item.deal) > 1 && (
                  <div className="small">Only when you buy {dealMinQty(winner.item.deal)} ({dealLabel(winner.item.deal, sym)}).</div>
                )}
              </section>
            )}
            {groups.map((g) => (
              <section key={g.base ?? 'none'} className="shelf-group">
                <h2 className="group-title">
                  {g.base === 'kg' ? '⚖️ By weight' : g.base === 'l' ? '🧴 By volume' : g.base === 'pcs' ? '🔢 By count' : '❓ Missing price or size'}
                </h2>
                {g.rows.map(({ item, up, best, moreThanBest }) => (
                  <button key={item.id} className={`shelf-item${best ? ' best' : ''}`} onClick={() => setDraft(fromItem(item))}>
                    {item.thumb ? <img src={item.thumb} alt="" className="thumb" /> : <span className="thumb ph">🏷️</span>}
                    <span className="si-main">
                      <span className="si-name">{item.name}</span>
                      <span className="small muted">
                        {item.price != null ? money(item.price) : 'price?'} · {sizeText(item)}
                      </span>
                      {item.deal.kind !== 'none' && (
                        <span className="deal small">
                          🏷️ {dealLabel(item.deal, sym)}
                          {dealMinQty(item.deal) > 1 && ` · buy ${dealMinQty(item.deal)}`}
                        </span>
                      )}
                    </span>
                    <span className="si-up">
                      {up ? (
                        <>
                          <b>{fmtUnit(up.value, up.base)}</b>
                          {up.regular !== up.value && <s className="small muted">{fmtUnit(up.regular, up.base)}</s>}
                          {best ? <span className="tag best">🏆 Cheapest</span> : moreThanBest != null && <span className="tag">+{Math.round(moreThanBest * 100)}%</span>}
                        </>
                      ) : (
                        <span className="small muted">Tap to complete</span>
                      )}
                    </span>
                  </button>
                ))}
              </section>
            ))}
            {groups.filter((g) => g.base).length > 1 && <p className="small muted">Products sold by weight, volume and count can't be compared with each other.</p>}
          </>
        )}
      </main>

      <footer className="shelf-actions">
        {items.length > 0 && (
          <button className="btn" onClick={() => confirm('Start a new comparison? This removes all products.') && setItems([])}>
            🗑️ New
          </button>
        )}
        <button className="btn" disabled={items.length >= MAX_ITEMS} onClick={() => setDraft(blank())}>
          ✍️ Manual
        </button>
        <button className="btn" disabled={items.length >= MAX_ITEMS} onClick={() => galleryRef.current?.click()}>
          🖼️ Gallery
        </button>
        <button className="btn primary" disabled={items.length >= MAX_ITEMS} onClick={() => cameraRef.current?.click()}>
          📷 Scan label
        </button>
      </footer>

      {draft && (
        <div className="sheet-backdrop" onClick={() => setDraft(null)}>
          <section className="sheet" role="dialog" aria-label={draft.isNew ? 'Add product' : 'Edit product'} onClick={(e) => e.stopPropagation()}>
            <header className="row spread sheet-head">
              <h2>{draft.isNew ? 'Add product' : 'Edit product'}</h2>
              <button className="icon-btn small" aria-label="Close" onClick={() => setDraft(null)}>
                ✕
              </button>
            </header>
            <div className="sheet-body">
              {(draft.thumb || draft.ocr !== 'none') && (
                <div className="ocr-row">
                  {draft.thumb ? <img src={draft.thumb} alt="Label photo" className="thumb big" /> : <span className="thumb big ph">📷</span>}
                  <div className="small">
                    {draft.ocr === 'running' && (
                      <>
                        <div>Reading label… {Math.round(draft.progress * 100)}%</div>
                        <div className="muted">{draft.status}</div>
                        <progress value={draft.progress} max={1} />
                      </>
                    )}
                    {draft.ocr === 'done' && <div>✔ Label read. Check the values below; tap a suggestion to use it.</div>}
                    {draft.ocr === 'error' && <div className="warn-text">{draft.status} Enter the details below.</div>}
                  </div>
                </div>
              )}

              <label className="field">
                <span>Name</span>
                <input className="input" placeholder={draft.isNew ? nextName() : 'Product'} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </label>

              <label className="field">
                <span>Shelf price ({sym || 'price'})</span>
                <input className="input" inputMode="decimal" placeholder="2.49" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
              </label>
              {draft.guess && draft.guess.prices.length > 0 && (
                <div className="chips suggestions" aria-label="Prices found on the label">
                  {draft.guess.prices.slice(0, 6).map((p) => (
                    <button key={p} className={`chip small${num(draft.price) === p ? ' on' : ''}`} onClick={() => setDraft({ ...draft, price: String(p) })}>
                      {money(p)}
                    </button>
                  ))}
                </div>
              )}

              <div className="field">
                <span>Size</span>
                <div className="size-row">
                  <input className="input count" inputMode="numeric" aria-label="Number of packs" value={draft.count} onChange={(e) => setDraft({ ...draft, count: e.target.value })} />
                  <span aria-hidden>×</span>
                  <input className="input" inputMode="decimal" aria-label="Amount per pack" placeholder="500" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
                  <select className="input unit" aria-label="Unit" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as QtyUnit })}>
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u === 'pcs' ? 'items' : u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {draft.guess && draft.guess.quantities.length > 0 && (
                <div className="chips suggestions" aria-label="Sizes found on the label">
                  {draft.guess.quantities.slice(0, 6).map((q) => (
                    <button key={q.text} className="chip small" onClick={() => setDraft({ ...draft, amount: String(q.amount), count: String(q.count), unit: q.unit })}>
                      {q.text}
                    </button>
                  ))}
                </div>
              )}

              <div className="field">
                <span>Offer</span>
                <div className="seg" role="radiogroup" aria-label="Offer type">
                  {(
                    [
                      ['none', 'None'],
                      ['buyPay', '3 for 2'],
                      ['bundle', `2 for ${sym}5`],
                      ['percent', '% off'],
                    ] as [Deal['kind'], string][]
                  ).map(([k, label]) => (
                    <button key={k} role="radio" aria-checked={draft.dealKind === k} className={draft.dealKind === k ? 'on' : ''} onClick={() => setDraft({ ...draft, dealKind: k })}>
                      {label}
                    </button>
                  ))}
                </div>
                {draft.dealKind === 'buyPay' && (
                  <div className="size-row">
                    <span>Take</span>
                    <input className="input count" inputMode="decimal" aria-label="Take" value={draft.dealA} placeholder="3" onChange={(e) => setDraft({ ...draft, dealA: e.target.value })} />
                    <span>pay for</span>
                    <input className="input count" inputMode="decimal" aria-label="Pay for" value={draft.dealB} placeholder="2" onChange={(e) => setDraft({ ...draft, dealB: e.target.value })} />
                  </div>
                )}
                {draft.dealKind === 'bundle' && (
                  <div className="size-row">
                    <input className="input count" inputMode="numeric" aria-label="Number of products" value={draft.dealA} placeholder="2" onChange={(e) => setDraft({ ...draft, dealA: e.target.value })} />
                    <span>for {sym}</span>
                    <input className="input" inputMode="decimal" aria-label="Offer price" value={draft.dealB} placeholder="5.00" onChange={(e) => setDraft({ ...draft, dealB: e.target.value })} />
                  </div>
                )}
                {draft.dealKind === 'percent' && (
                  <div className="size-row">
                    <input className="input count" inputMode="decimal" aria-label="Percent off" value={draft.dealA} placeholder="25" onChange={(e) => setDraft({ ...draft, dealA: e.target.value })} />
                    <span>% off</span>
                  </div>
                )}
                {draft.guess && draft.guess.deals.length > 0 && (
                  <div className="chips suggestions" aria-label="Offers found on the label">
                    {draft.guess.deals.map((d) => (
                      <button key={d.text} className="chip small" onClick={() => setDraft(applyDeal(draft, d.deal))}>
                        “{d.text}”
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="preview" role="status">
                {preview ? (
                  <>
                    <b>{fmtUnit(preview.value, preview.base)}</b>
                    {previewRegular != null && <span className="muted small"> (without offer {fmtUnit(previewRegular, preview.base)})</span>}
                  </>
                ) : (
                  <span className="muted">Enter price and size to see the unit price.</span>
                )}
                {labelUp && (
                  <div className={`small ${labelMismatch ? 'warn-text' : 'muted'}`}>
                    Label says {fmtUnit(labelUp.value, labelUp.base)}
                    {preview && (labelMismatch ? ' ⚠ differs. Check price and size.' : ' ✔ matches')}
                  </div>
                )}
              </div>
            </div>
            <footer className="sheet-foot">
              {!draft.isNew && (
                <button
                  className="btn"
                  onClick={() => {
                    setItems((list) => list.filter((x) => x.id !== draft.id));
                    setDraft(null);
                  }}
                >
                  🗑️ Delete
                </button>
              )}
              <button className="btn primary" onClick={save} disabled={draft.ocr === 'running'}>
                {draft.isNew ? 'Add' : 'Save'}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
