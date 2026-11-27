import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Nastavení Vite.
export default defineConfig(({ mode }) => {
  // Proměnné ze souboru .env.local. API_URL nemá prefix VITE_,
  // takže se nikdy nedostane do kódu v prohlížeči.
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],
    server: {
      // PROXY: appka volá "/api/..." na své vlastní adrese a Vite to přepošle
      // na backend. Prohlížeč tak neřeší CORS, cookie pacienta je "first-party"
      // a appka funguje i na tabletu otevřeném přes Wi-Fi (http://192.168.x.x:5173).
      proxy: env.API_URL
        ? {
            '/api': {
              target: env.API_URL,
              changeOrigin: true,
              ws: true, // websocket pro sesternu (/api/sestra/ws)
            },
          }
        : undefined,
    },
  };
});
