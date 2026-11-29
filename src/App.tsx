import { Suspense } from 'react';
import { navigate } from './nav';
import { MINI_APPS } from './registry';
import { Settings } from './Settings';
import { useHashPath } from './useHashPath';

function Launcher() {
  return (
    <div className="launcher">
      <header className="launcher-head">
        <h1>🃏 PocketDeck</h1>
        <button className="icon-btn" aria-label="Settings" onClick={() => navigate('/settings')}>
          ⚙️
        </button>
      </header>
      <div className="tiles">
        {MINI_APPS.map((a) => (
          <button key={a.id} className="tile" onClick={() => navigate(`/app/${a.id}`)}>
            <span className="tile-icon">{a.icon}</span>
            <span className="tile-name">{a.name}</span>
            <span className="tile-desc">{a.description}</span>
          </button>
        ))}
        <div className="tile tile-soon" aria-hidden>
          <span className="tile-icon">➕</span>
          <span className="tile-name">More coming</span>
        </div>
      </div>
      <p className="version">v{__APP_VERSION__}</p>
    </div>
  );
}

export function App() {
  const path = useHashPath();
  if (path === '/settings') return <Settings />;
  const m = path.match(/^\/app\/([^/]+)/);
  const app = m && MINI_APPS.find((a) => a.id === m[1]);
  if (app) {
    const C = app.component;
    return (
      <Suspense fallback={<div className="center-msg">Loading {app.name}…</div>}>
        <C />
      </Suspense>
    );
  }
  return <Launcher />;
}
