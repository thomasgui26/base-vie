import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const DAY = 86_400;

/** Garde sur l'appareil les tuiles déjà affichées : la carte vue avant de partir reste visible sans réseau. */
const keepTiles = (name: string, urlPattern: RegExp, maxEntries: number) => ({
  // Une expression, pas une fonction : elle est recopiée telle quelle dans le service worker.
  urlPattern,
  handler: 'CacheFirst' as const,
  options: {
    // Préfixe : les autres sites du même compte GitHub Pages partagent cette mémoire.
    cacheName: `basevie-${name}`,
    expiration: { maxEntries, maxAgeSeconds: 60 * DAY, purgeOnQuotaError: true },
    cacheableResponse: { statuses: [200] },
  },
});

export default defineConfig({
  // Chemins relatifs : l'app marche à la racine d'un domaine comme sous /base-vie/ (GitHub Pages).
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Base Vie',
        short_name: 'Base Vie',
        description: 'Plan de course et suivi pour l’équipe d’assistance.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0a0c0c',
        theme_color: '#0a0c0c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,gpx}', 'assets/*-latin-wght-*.woff2'],
        maximumFileSizeToCacheInBytes: 3_000_000,
        runtimeCaching: [
          keepTiles('photos', /^https:\/\/(data\.geopf\.fr|tiles\.maps\.eox\.at)\//, 3000),
          keepTiles('relief', /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\//, 400),
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/planet$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'basevie-plan-index' },
          },
          keepTiles('plan', /^https:\/\/tiles\.openfreemap\.org\//, 800),
        ],
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 1100 },
  test: { environment: 'jsdom', include: ['src/**/*.test.ts'] },
});
