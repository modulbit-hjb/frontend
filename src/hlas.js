// Čtení nahlas (issue #4). Čte se věta po větě: je vidět, která věta se zrovna čte, a jde
// kdykoli zastavit, začít znovu nebo zpomalit. Najednou hraje vždy jen jeden přehrávač.
//
// Odkud je hlas (podle ../backend/API.md, GET /api/pacient/hlas):
//   1. ze serveru: český hlas Piper, `?veta={id}` a `rychlost=pomaleji`. Server čte jen schválený
//      text věty, takže nadpisy oblastí (položky bez `veta`) se v tomhle režimu přeskočí,
//   2. když server hlas nemá (503, nespárovaný tablet, offline, demo): Web Speech API
//      v prohlížeči (`speechSynthesis`, cs-CZ) a čte i nadpisy,
//   3. když nejde ani to: hláška „Hlas se nepodařilo pustit…“, nikdy ticho.
import { useSyncExternalStore } from 'react';
import { localeOf } from './i18n/index.js';
import { nastaveni } from './nastaveni.js';

/** Kolikrát pomaleji čte hlas prohlížeče po „Pomaleji“ (server má vlastní pomalou verzi). */
export const POMALEJI = 0.75;

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
const umiProhlizec = () => Boolean(synth && typeof window.SpeechSynthesisUtterance === 'function');
const umiAudio = () => typeof window !== 'undefined' && typeof window.Audio === 'function';

/** Umí tohle zařízení číst nahlas aspoň jedním způsobem? */
export const umiCist = () => umiAudio() || umiProhlizec();

// kdo = id přehrávače, který hraje (null = ticho), polozky = [{ text, veta? }], index = čtená položka,
// chyba = id přehrávače, kterému se hlas nepodařilo pustit (ukáže hlášku)
let stav = { kdo: null, polozky: [], index: -1, pomalu: false, chyba: null };
// Každé spuštění dostane nové číslo. Události ze starého čtení se tak ignorují.
let beh = 0;
// 'server' | 'prohlizec' – po první chybě serveru zůstane prohlížeč až do dalšího Přehrát.
let rezim = 'prohlizec';
let audio = null; // jeden <audio> pro celou appku (Safari pak pustí i další věty bez klepnutí)
let promluva = null; // čtená promluva prohlížeče (Chrome ji jinak uklidí před onend)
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

/** Rychlost z Nastavení (#22, výchozí 1). */
const nastavenaRychlost = () => Number(nastaveni().hlas) || 1;

function konec() {
  zmen({ kdo: null, polozky: [], index: -1 });
}

function selhalo() {
  const kdo = stav.kdo;
  zastav();
  zmen({ chyba: kdo });
}

// ---------- hlas ze serveru ----------

function zAudia(i, cislo) {
  const p = stav.polozky[i];
  if (!p.veta) return rekni(i + 1, cislo); // nadpis: server čte jen věty plánu
  const url = `/api/pacient/hlas?veta=${encodeURIComponent(p.veta)}${stav.pomalu ? '&rychlost=pomaleji' : ''}`;
  audio.onended = () => cislo === beh && rekni(i + 1, cislo);
  audio.onerror = () => {
    if (cislo !== beh) return;
    rezim = 'prohlizec'; // server hlas nemá → zbytek přečte prohlížeč
    rekni(i, cislo);
  };
  audio.src = url;
  audio.playbackRate = nastavenaRychlost();
  audio.play().catch((e) => {
    if (cislo !== beh || e?.name === 'AbortError') return; // AbortError = přepnuto na jinou větu
    if (e?.name === 'NotAllowedError') return selhalo(); // prohlížeč nepustil zvuk bez klepnutí
    audio.onerror?.();
  });
}

// ---------- hlas prohlížeče ----------

/** Český hlas, když ho zařízení má (jinak rozhodne prohlížeč podle `lang`). */
function hlasPro(locale) {
  const hlasy = synth.getVoices();
  const norm = (l) => (l ?? '').replace('_', '-').toLowerCase();
  return hlasy.find((h) => norm(h.lang) === norm(locale)) ?? hlasy.find((h) => norm(h.lang).startsWith(norm(locale).slice(0, 2))) ?? null;
}

function zProhlizece(i, cislo) {
  if (!umiProhlizec()) return selhalo();
  const u = new SpeechSynthesisUtterance(stav.polozky[i].text);
  const locale = localeOf();
  u.lang = locale;
  const hlas = hlasPro(locale);
  if (hlas) u.voice = hlas;
  u.rate = nastavenaRychlost() * (stav.pomalu ? POMALEJI : 1);
  u.onend = () => rekni(i + 1, cislo);
  u.onerror = (e) => {
    if (cislo !== beh || e.error === 'interrupted' || e.error === 'canceled') return;
    selhalo(); // např. zařízení nemá češtinu → říct to, ne mlčet
  };
  promluva = u;
  synth.speak(u);
}

// ---------- řízení ----------

function rekni(i, cislo) {
  if (cislo !== beh) return;
  if (!stav.polozky[i]) return konec(); // dočteno
  zmen({ index: i });
  if (rezim === 'server') zAudia(i, cislo);
  else zProhlizece(i, cislo);
}

function utisit() {
  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
  }
  synth?.cancel();
  promluva = null;
}

/**
 * Začne číst `polozky` od začátku. Co hrálo předtím, se zastaví.
 * `server: false` = rovnou hlas prohlížeče (demo bez backendu).
 */
export function prehraj(kdo, polozky, { server = true } = {}) {
  if (!umiCist()) return;
  const cislo = ++beh;
  utisit();
  if (umiAudio() && !audio) audio = new Audio();
  rezim = server && audio ? 'server' : 'prohlizec';
  synth?.resume(); // Chrome občas zůstane „pozastavený“
  zmen({ kdo, polozky, index: 0, chyba: null });
  rekni(0, cislo);
}

/** Zastaví čtení. */
export function zastav() {
  ++beh;
  utisit();
  konec();
}

/** Zapne / vypne pomalejší čtení. Když se zrovna čte, aktuální věta začne znovu novou rychlostí. */
export function prepniPomalu() {
  zmen({ pomalu: !stav.pomalu });
  if (stav.kdo !== null && stav.index >= 0) {
    const cislo = ++beh;
    utisit();
    rekni(stav.index, cislo);
  }
}
