// Falešný backend jen na vyzkoušení passkey (#46), dokud ho neumí skutečný backend.
// Umí párování kódem 123456 a navržený kontrakt (viz PR), plán je ukázkový ze src/demo.js.
//
//   node scripts/passkey-mock.mjs     # poslouchá na 127.0.0.1:8080 (tam míří proxy z vite.config.js)
//   npm run dev                       # pak otevřít http://localhost:5173/pacient
//
// Režimy: STARSI=1 → backend bez pole `passkey` (jako dnes), ULOZ=fail → první uložení klíče selže,
// BEZ_PINU=1 → backend PIN neumí (404).
// Bez Touch ID / Windows Hello jde klíč vytvořit přes Chrome DevTools → ⋮ → More tools → WebAuthn.
import http from 'node:http';
import crypto from 'node:crypto';
import { demoJa, demoPlan } from '../src/demo.js';

const PORT = Number(process.env.PORT || 8080);
const STARSI = process.env.STARSI === '1';
let ulozSelze = process.env.ULOZ === 'fail';
const BEZ_PINU = process.env.BEZ_PINU === '1';
const sessions = new Map(); // token → { passkey, challenge, uzivatel, klice }
const b64u = (b) => Buffer.from(b).toString('base64url');

const json = (res, code, data, hlavicky = {}) => {
  res.writeHead(code, { 'Content-Type': 'application/json', ...hlavicky });
  res.end(JSON.stringify(data));
};
const telo = (req) => new Promise((ok) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => ok(s ? JSON.parse(s) : {})); });
const session = (req) => sessions.get(/hjb_session=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1]);
const ja = (s) => ({ ...demoJa, ...(STARSI ? {} : { passkey: s.passkey, pin: Boolean(s.pin) }) });

http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  console.log(req.method, p);

  if (p === '/api/pacient/parovani' && req.method === 'POST') {
    if ((await telo(req)).kod !== '123456') return json(res, 400, { error: 'invalid code' });
    const token = crypto.randomBytes(16).toString('hex');
    const s = { passkey: false, challenge: null, uzivatel: b64u(crypto.randomBytes(16)), klice: [] };
    sessions.set(token, s);
    return json(res, 200, ja(s), { 'Set-Cookie': `hjb_session=${token}; HttpOnly; Path=/; SameSite=Lax` });
  }

  const s = session(req);
  if (!s) return json(res, 401, { error: 'not paired' });
  if (p === '/api/pacient') return json(res, 200, ja(s));

  if (p === '/api/pacient/passkey/volby' && req.method === 'POST') {
    s.challenge = b64u(crypto.randomBytes(32));
    return json(res, 200, {
      publicKey: {
        challenge: s.challenge,
        rp: { name: 'planno', id: req.headers.host.split(':')[0] },
        user: { id: s.uzivatel, name: 'pacient', displayName: demoJa.jmeno ?? 'Pacient' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
        timeout: 60000,
        attestation: 'none',
        excludeCredentials: s.klice.map((id) => ({ type: 'public-key', id })),
      },
    });
  }

  if (p === '/api/pacient/passkey' && req.method === 'POST') {
    const k = await telo(req);
    if (ulozSelze) { ulozSelze = false; return json(res, 400, { error: 'verification failed' }); }
    // Jen základní kontrola (skutečný backend ověří i podpis attestace, třeba přes go-webauthn).
    const cd = JSON.parse(Buffer.from(k.response.clientDataJSON, 'base64url'));
    if (cd.type !== 'webauthn.create' || cd.challenge !== s.challenge) return json(res, 400, { error: 'verification failed' });
    Object.assign(s, { passkey: true, challenge: null });
    s.klice.push(k.id);
    return json(res, 200, { passkey: true });
  }

  // PIN místo klíče: jen 4 číslice, uložit jen hash (scrypt se solí).
  if (p === '/api/pacient/pin' && req.method === 'POST' && !BEZ_PINU) {
    const { pin } = await telo(req);
    if (!/^\d{4}$/.test(String(pin))) return json(res, 400, { error: 'invalid pin' });
    const sul = crypto.randomBytes(16);
    s.pin = { sul: b64u(sul), hash: b64u(crypto.scryptSync(String(pin), sul, 32)) };
    return json(res, 200, { pin: true });
  }

  if (!STARSI && !s.passkey && !s.pin) return json(res, 403, { error: 'passkey required' });
  if (p === '/api/pacient/plan') return json(res, 200, demoPlan);
  if (p === '/api/pacient/upozorneni') return json(res, 200, { upozorneni: [] });
  if (p === '/api/pacient/udalosti') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    return res.write('event: pripojeno\ndata: {}\n\n');
  }
  return json(res, 404, { error: 'not found' });
}).listen(PORT, '127.0.0.1', () => console.log(`passkey mock na http://127.0.0.1:${PORT} (kód 123456)`));
