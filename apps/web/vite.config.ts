import { execSync } from 'node:child_process';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** The commit being built: Vercel and Cloudflare Pages provide it; locally, ask git. Rooms only mix equal builds. */
function buildId(): string {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.CF_PAGES_COMMIT_SHA;
  if (sha) return sha.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  // Relative base: the build runs unchanged from any path (Cloudflare Pages, itch.io, a subfolder).
  base: './',
  plugins: [
    react(),
    tailwind(),
    // Installable, and solo matches work offline: every shipped file is stored on the first visit. A new
    // build waits until src/net/update.ts applies it, so nothing changes under a running match.
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: [],
      manifest: {
        name: 'Meridian',
        short_name: 'Meridian',
        description: 'A property-trading board game for 2 to 8 friends, in the browser.',
        id: './',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#dfe3da',
        background_color: '#dfe3da',
        categories: ['games'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,woff2,mp3,png,svg,webp,webmanifest}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        sourcemap: false,
      },
    }),
  ],
  define: { __BUILD__: JSON.stringify(buildId()) },
  build: {
    target: 'es2022',
    sourcemap: true,
    // Read by tools/bundle-budget.mjs, to tell the first load from the lazy chunks.
    manifest: true,
    chunkSizeWarningLimit: 1500,
  },
  server: { port: 5173 },
});
