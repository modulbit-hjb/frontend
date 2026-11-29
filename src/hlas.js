// Čtení nahlas (issue #4). Najednou hraje vždy jen jeden přehrávač.
//
// 1. Serverový hlas: WAV z GET /api/pacient/hlas (Piper, česky, backend ../backend/API.md).
//    Funguje na každém zařízení, prohlížeč nepotřebuje žádný hlas. Hlavička X-Vety říká, kde
//    ve WAV začíná která věta, podle ní se ukazuje čtená věta. <audio> hlavičky nevidí,
//    proto se zvuk stahuje přes fetch a hraje z blobu.
// 2. Když server hlas nemá (503, offline, demo bez backendu): Web Speech API v prohlížeči,
//    věta po větě, se zvýrazněním čtené věty. Chrome na Linuxu ale často nemá žádný hlas.
// 3. Když selže i to: `chyba` = id přehrávače, ten ukáže „Tento tablet neumí číst nahlas“.
import { useSyncExternalStore } from 'react';
import { HLAS_VOLBY, nastav, nastaveni } from './nastaveni.js';
import { rucne } from './automatika.js';

/** Kolikrát pomaleji čte prohlížeč při „Pomaleji“ (server má vlastní `rychlost=pomaleji`). */
export const POMALEJI = 0.7;

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

/** Má tenhle prohlížeč Web Speech API? (Neznamená, že má i hlas.) */
export const umiCist = () => Boolean(synth && typeof window.SpeechSynthesisUtterance === 'function');

// kdo = id přehrávače, který hraje (null = ticho), polozky = [{ text, veta? }], index = čtená položka
// (-1 = žádná: u serverového hlasu název oblasti nebo věta bez id), nacita = čeká se na zvuk ze serveru,
// chyba = id přehrávače, kterému nešel ani jeden hlas.
// Rychlost se bere z nastavení (nastaveni.js, `hlas`), ne ze stavu přehrávače.
let stav = { kdo: null, polozky: [], index: -1, nacita: false, chyba: null };
// Každé spuštění dostane nové číslo. Události staré promluvy / starého audia se tak ignorují.
let beh = 0;
let url = null; // adresa serverového hlasu bez rychlosti, null = čte prohlížeč
let audio = null; // právě hrající serverový zvuk
let zdroj = null; // jeho blob URL
let stahovani = null; // AbortController stahování zvuku
let casy = []; // [{ veta, od }] z X-Vety: kde ve zvuku začíná která část (veta '' = název oblasti)
const posluchaci = new Set();

function zmen(zmena) {
  stav = { ...stav, ...zmena };
  posluchaci.forEach((f) => f());
}

/** Aktuální stav čtení mimo React (např. v cleanupu efektu). */
export const stavHlasu = () => stav;

/** Stav čtení v komponentě, překreslí se po změně. */
export function useHlas() {
  return useSyncExternalStore(
    (f) => {
      posluchaci.add(f);
      return () => posluchaci.delete(f);
    },
    () => stav,
  );
}

const TICHO = { kdo: null, polozky: [], index: -1, nacita: false };
/** Čte se pomaleji? Podle nastavení (Nastavení → Rychlost čtení nahlas, nebo výchozí z karty). */
export const pomalu = () => nastaveni().hlas < 1;

function nejde(cislo) {
  if (cislo !== beh) return;
  const kdo = stav.kdo;
  zastav();
  zmen({ chyba: kdo });
}

// --- 1. serverový hlas ---

/** X-Vety („=0.000&z1=1.520&l1=4.200“) → [{ veta, od }] seřazené podle času. */
export const casyVet = (hlavicka) =>
  [...new URLSearchParams(hlavicka ?? '')]
    .map(([veta, od]) => ({ veta, od: Number(od) }))
    .filter((c) => Number.isFinite(c.od))
    .sort((a, b) => a.od - b.od);

/** Která položka se čte v čase t (s): poslední část, která už začala. -1 = název oblasti / nic. */
function indexVCase(t) {
  let veta = '';
  for (const c of casy) {
    if (c.od > t + 0.05) break;
    veta = c.veta;
  }
  return veta ? stav.polozky.findIndex((p) => p.veta === veta) : -1;
}

function uvolniZvuk() {
  stahovani?.abort();
  stahovani = null;
  if (audio) {
    audio.pause();
    audio.removeAttribute('src');
    audio = null;
  }
  if (zdroj) URL.revokeObjectURL(zdroj);
  zdroj = null;
  casy = [];
}

/** Stáhne a pustí serverový hlas. odVety = id věty, od které začít (po přepnutí rychlosti). */
async function hrajServer(cislo, odVety = null) {
  // Pomalá verze je namluvená zvlášť na backendu, zní líp než zpomalené přehrávání.
  const adresa = pomalu() ? `${url}${url.includes('?') ? '&' : '?'}rychlost=pomaleji` : url;
  const ctrl = (stahovani = new AbortController());
  let blob, nove;
  try {
    const r = await fetch(adresa, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`hlas ${r.status}`);
    nove = casyVet(r.headers.get('X-Vety'));
    blob = await r.blob();
  } catch (e) {
    // 503 / offline / nespárováno → hlas prohlížeče
    if (cislo === beh && e.name !== 'AbortError') hrajProhlizec(cislo, Math.max(stav.polozky.findIndex((p) => p.veta === odVety), 0));
    return;
  }
  if (cislo !== beh) return;
  stahovani = null;
  casy = nove;
  zdroj = URL.createObjectURL(blob);
  const a = new Audio(zdroj);
  audio = a;
  const selhal = () => {
    if (cislo !== beh || audio !== a) return;
    const od = Math.max(stav.index, 0);
    uvolniZvuk();
    hrajProhlizec(cislo, od);
  };
  a.onplaying = () => cislo === beh && zmen({ nacita: false });
  a.ontimeupdate = () => {
    if (cislo !== beh) return;
    const i = indexVCase(a.currentTime);
    if (i !== stav.index) zmen({ index: i });
  };
  a.onended = () => cislo === beh && zastav();
  a.onerror = selhal;
  const od = casy.find((c) => c.veta && c.veta === odVety)?.od;
  if (od) a.addEventListener('loadedmetadata', () => (a.currentTime = od), { once: true });
  a.play().catch((e) => e.name !== 'AbortError' && selhal());
}

// --- 2. hlas prohlížeče ---

/** Český hlas, když ho zařízení má (jinak rozhodne prohlížeč podle `lang`). */
function hlasPro(locale) {
  const hlasy = synth.getVoices();
  const norm = (l) => (l ?? '').replace('_', '-').toLowerCase();
  return hlasy.find((h) => norm(h.lang) === norm(locale)) ?? hlasy.find((h) => norm(h.lang).startsWith(norm(locale).slice(0, 2))) ?? null;
}

function hrajProhlizec(cislo, od = 0) {
  url = null;
  if (!umiCist()) return nejde(cislo);
  synth.cancel();
  synth.resume(); // Chrome občas zůstane „pozastavený“
  zmen({ nacita: false });
  rekni(od, cislo);
}

function rekni(i, cislo) {
  if (cislo !== beh) return;
  const polozka = stav.polozky[i];
  if (!polozka) return zastav(); // dočteno
  zmen({ index: i });
  const u = new SpeechSynthesisUtterance(polozka.text);
  // Čtou se jen věty plánu z backendu a ty jsou vždy česky – i když je appka v jiném jazyce.
  const locale = 'cs-CZ';
  u.lang = locale;
  const hlas = hlasPro(locale);
  if (hlas) u.voice = hlas;
  u.rate = pomalu() ? POMALEJI : 1;
  u.onend = () => rekni(i + 1, cislo);
  u.onerror = () => nejde(cislo); // např. synthesis-failed, když zařízení nemá žádný hlas
  synth.speak(u);
}

// --- ovládání ---

/**
 * Začne číst od začátku. Co hrálo předtím, se zastaví.
 * zvuk: adresa serverového hlasu (/api/pacient/hlas…), null = rovnou hlas prohlížeče (demo).
 */
export function prehraj(kdo, polozky, zvuk = null) {
  zastav();
  const cislo = beh;
  url = zvuk;
  zmen({ kdo, polozky, index: -1, nacita: Boolean(zvuk), chyba: null });
  if (zvuk) hrajServer(cislo);
  else hrajProhlizec(cislo);
}

/** Zastaví čtení. */
export function zastav() {
  ++beh;
  uvolniZvuk();
  synth?.cancel();
  zmen(TICHO);
}

/**
 * Přepne nastavení rychlosti (tlačítko „Pomaleji“ na Domů, stejné jako v Nastavení).
 * Když se zrovna čte, pokračuje od stejného místa novou rychlostí.
 */
export function prepniPomalu() {
  nastav({ hlas: pomalu() ? HLAS_VOLBY[0] : HLAS_VOLBY[1] });
  rucne('hlas');
  zmen({}); // překreslit přehrávač (tlačítko .on)
  if (stav.kdo === null) return;
  const cislo = ++beh;
  if (url) {
    // Nová rychlost je jiný soubor s jinými časy: pokračovat od začátku čtené věty.
    const veta = stav.polozky[stav.index]?.veta ?? null;
    uvolniZvuk();
    zmen({ nacita: true });
    hrajServer(cislo, veta);
  } else {
    synth.cancel();
    rekni(Math.max(stav.index, 0), cislo);
  }
}
