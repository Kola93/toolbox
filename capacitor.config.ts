import type { CapacitorConfig } from '@capacitor/cli';

// The APK is a thin shell that loads the live site, so pushing to GitHub Pages
// updates the app without rebuilding the APK. dist/offline.html is bundled as a fallback.
const config: CapacitorConfig = {
  appId: 'io.github.kola93.toolbox',
  appName: 'PocketDeck',
  webDir: 'dist',
  server: {
    url: 'https://kola93.github.io/toolbox/',
    errorPath: 'offline.html',
  },
};

export default config;
