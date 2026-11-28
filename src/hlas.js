// Čtení nahlas (issue #4). Najednou hraje vždy jen jeden přehrávač.
//
// 1. Serverový hlas: WAV z GET /api/pacient/hlas (Piper, česky, backend ../backend/API.md).
//    Funguje na každém zařízení, prohlížeč nepotřebuje žádný hlas.
// 2. Když server hlas nemá (503, offline, demo bez backendu): Web Speech API v prohlížeči,
//    věta po větě, se zvýrazněním čtené věty. Chrome na Linuxu ale často nemá žádný hlas.
// 3. Když selže i to: `chyba` = id přehrávače, ten ukáže „Tento tablet neumí číst nahlas“.
import { useSyncExternalStore } from 'react';
import { localeOf } from './i18n/index.js';
import { HLAS_VOLBY, nastav, nastaveni } from './nastaveni.js';
import { rucne } from './automatika.js';

/** Kolikrát pomaleji čte prohlížeč při „Pomaleji“ (server má vlastní `rychlost=pomaleji`). */
export const POMALEJI = 0.7;

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

/** Má tenhle prohlížeč Web Speech API? (Neznamená, že má i hlas.) */
export const umiCist = () => Boolean(synth && typeof window.SpeechSynthesisUtterance === 'function');

// kdo = id přehrávače, který hraje (null = ticho), polozky = [{ text, veta? }], index = čtená položka
// (-1 u serverového hlasu, ten je jeden soubor), nacita = čeká se na zvuk ze serveru,
// chyba = id přehrávače, kterému nešel ani jeden hlas.
// Rychlost se bere z nastavení (nastaveni.js, `hlas`), ne ze stavu přehrávače.
let stav = { kdo: null, polozky: [], index: -1, nacita: false, chyba: null };
// Každé spuštění dostane nové číslo. Události staré promluvy / starého audia se tak ignorují.
let beh = 0;
let audio = null; // právě hrající serverový zvuk
let url = null; // jeho adresa bez rychlosti (pro „Pomaleji“ uprostřed čtení)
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

function hrajServer(cislo, pozice = 0) {
  // Pomalá verze je namluvená zvlášť na backendu, zní líp než zpomalené přehrávání.
  const a = new Audio(pomalu() ? `${url}${url.includes('?') ? '&' : '?'}rychlost=pomaleji` : url);
  audio = a;
  const selhal = () => {
    if (cislo !== beh || audio !== a) return;
    audio = null;
    hrajProhlizec(cislo); // 503 / offline / nespárováno → hlas prohlížeče
  };
  a.onplaying = () => cislo === beh && zmen({ nacita: false });
  a.onended = () => cislo === beh && zastav();
  a.onerror = selhal;
  if (pozice > 0) a.addEventListener('loadedmetadata', () => (a.currentTime = pozice * a.duration), { once: true });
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
  const locale = localeOf();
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
  if (audio) {
    audio.pause();
    audio.removeAttribute('src');
    audio = null;
  }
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
  if (audio) {
    const pozice = audio.duration ? audio.currentTime / audio.duration : 0;
    audio.pause();
    audio = null;
    zmen({ nacita: true });
    hrajServer(cislo, pozice);
  } else {
    synth.cancel();
    rekni(Math.max(stav.index, 0), cislo);
  }
}
