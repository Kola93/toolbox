import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import BoothScout from './apps/booth-scout/BoothScout';
import { HALL } from './apps/booth-scout/data';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BoothScout standalone />
  </StrictMode>,
);

// Keeps the page usable on the show floor without signal after the first visit.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Files loaded before the worker started aren't cached yet; store them now so the first visit is enough.
  window.addEventListener('load', () => {
    const urls = [location.pathname, HALL.url, 'icon.svg', 'manifest.webmanifest', ...performance.getEntriesByType('resource').map((e) => e.name)].filter((u) => new URL(u, location.href).origin === location.origin);
    caches
      .open('booth-scout-v1')
      .then((c) => c.addAll([...new Set(urls)]))
      .catch(() => {});
  });
}
