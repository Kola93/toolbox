import { useState } from 'react';
import { goBack } from './nav';
import { KEYS, useStore } from './storage';

export function Settings() {
  const [apiKey, setApiKey] = useStore(KEYS.apiKey, '');
  const [demo, setDemo] = useStore(KEYS.demo, false);
  const [draft, setDraft] = useState(apiKey);
  const [saved, setSaved] = useState(false);

  const save = () => {
    const changed = draft.trim() !== apiKey;
    setApiKey(draft.trim());
    setSaved(true);
    // The Maps script is loaded once per page with the key baked in, so a changed key needs a reload.
    if (changed && (window as unknown as { google?: unknown }).google) setTimeout(() => window.location.reload(), 400);
  };

  return (
    <div className="page">
      <header className="bar">
        <button className="icon-btn" aria-label="Back" onClick={() => goBack()}>
          ←
        </button>
        <h1>Settings</h1>
      </header>
      <section className="card">
        <h2>Google Maps API key</h2>
        <p className="muted">Stored only on this device. Never included in the app code.</p>
        <input
          className="input"
          type="password"
          autoComplete="off"
          placeholder="AIza…"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setSaved(false);
          }}
        />
        <div className="row">
          <button className="btn primary" onClick={save}>
            Save
          </button>
          {saved && <span className="muted">Saved ✓</span>}
        </div>
      </section>
      <section className="card">
        <label className="switch">
          <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
          <span>
            <b>Demo mode</b> – sample places, no API key or costs
          </span>
        </label>
      </section>
      <section className="card">
        <details>
          <summary>How to get an API key</summary>
          <ol>
            <li>Open console.cloud.google.com, create a project and enable billing (the monthly free usage normally covers personal use).</li>
            <li>APIs &amp; Services → Library → enable <b>Maps JavaScript API</b>, <b>Places API (New)</b> and optionally <b>Routes API</b> (exact walking/driving times).</li>
            <li>Credentials → Create credentials → API key.</li>
            <li>
              Restrict the key: Application restriction <b>Websites</b> → add <code>https://kola93.github.io/*</code> (and{' '}
              <code>http://localhost:5173/*</code> for development). API restriction → the APIs above.
            </li>
            <li>Optional: set a budget alert under Billing → Budgets &amp; alerts.</li>
          </ol>
        </details>
      </section>
    </div>
  );
}
