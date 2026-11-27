import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // /api → backend běžící u sebe (viz ../backend/FRONTEND.md). 127.0.0.1, ne localhost:
  // Node by ho mohl přeložit na IPv6 a backend poslouchá jen na IPv4.
  server: { proxy: { '/api': 'http://127.0.0.1:8080' } },
  preview: { proxy: { '/api': 'http://127.0.0.1:8080' } },
  plugins: [
    react(),

    // PWA (stejně jako PillGaze): appku jde přidat na plochu tabletu a otevře se
    // i bez internetu. Service worker (Workbox) si při první návštěvě uloží celou
    // appku (HTML, JS, CSS, písma, ikony).
    VitePWA({
      // Nová verze se stáhne a stránka se sama načte znovu.
      registerType: 'autoUpdate',
      // Ikony už bere globPatterns níže → nepřidávat podruhé.
      includeManifestIcons: false,
      manifest: {
        name: 'planno – denní plán pacienta',
        short_name: 'planno',
        description: 'Co mě dnes čeká: srozumitelně, pohromadě a nahlas.',
        lang: 'cs',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        // Barvy z tokens.css (--krem = pozadí, stejné jako theme-color v index.html)
        theme_color: '#FFF7EC',
        background_color: '#FFF7EC',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // maskable = Android si ikonu ořízne do kruhu/čtverce
          { src: '/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: '/index.html',
        // Volání backendu se NIKDY neukládají – plán (hlavně lačnění) musí být vždy aktuální.
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
      },
      // Při vývoji (npm run dev) service worker nezapínáme – držel by staré soubory.
      devOptions: { enabled: false },
    }),
  ],
});
