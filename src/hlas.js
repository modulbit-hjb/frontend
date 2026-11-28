// Čtení nahlas přes Web Speech API v prohlížeči (issue #4).
// Čte se věta po větě: je vidět, která věta se zrovna čte, a jde kdykoli zastavit,
// začít znovu nebo zpomalit. Najednou hraje vždy jen jeden přehrávač.
// Serverový hlas (backend#15) jde později napojit tady, komponenty se měnit nemusí.
import { useSyncExternalStore } from 'react';
import { localeOf } from './i18n/index.js';
import { nastaveni } from './nastaveni.js';

/** Kolikrát pomaleji čte tlačítko „Pomaleji“. */
export const POMALEJI = 0.7;

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

/** Umí tenhle prohlížeč číst nahlas? */
export const umiCist = () => Boolean(synth && typeof window.SpeechSynthesisUtterance === 'function');

// kdo = id přehrávače, který hraje (null = ticho), polozky = [{ text, veta? }], index = čtená položka,
// chyba = id přehrávače, kterému se hlas nepodařilo pustit (ukáže hlášku)
let stav = { kdo: null, polozky: [], index: -1, pomalu: false, chyba: null };
// Každé spuštění dostane nové číslo. Konec staré promluvy (po cancel()) se tak ignoruje.
let beh = 0;
// Právě čtená promluva. Chrome ji jinak může uklidit dřív, než dočte, a pak nepřijde onend.
let aktualni = null;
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

/** Rychlost podle Nastavení (#22, výchozí 1) a tlačítka „Pomaleji“. */
const rychlost = () => (Number(nastaveni().hlas) || 1) * (stav.pomalu ? POMALEJI : 1);

/** Český hlas, když ho zařízení má (jinak rozhodne prohlížeč podle `lang`). */
function hlasPro(locale) {
  const hlasy = synth.getVoices();
  const norm = (l) => (l ?? '').replace('_', '-').toLowerCase();
  return hlasy.find((h) => norm(h.lang) === norm(locale)) ?? hlasy.find((h) => norm(h.lang).startsWith(norm(locale).slice(0, 2))) ?? null;
}

function rekni(i, cislo) {
  if (cislo !== beh) return;
  const polozka = stav.polozky[i];
  if (!polozka) {
    zmen({ kdo: null, polozky: [], index: -1 }); // dočteno
    return;
  }
  zmen({ index: i });
  const u = new SpeechSynthesisUtterance(polozka.text);
  const locale = localeOf();
  u.lang = locale;
  const hlas = hlasPro(locale);
  if (hlas) u.voice = hlas;
  u.rate = rychlost();
  u.onend = () => rekni(i + 1, cislo);
  u.onerror = (e) => {
    if (cislo !== beh || e.error === 'interrupted' || e.error === 'canceled') return;
    const kdo = stav.kdo;
    zastav();
    zmen({ chyba: kdo }); // hlas nejde (např. zařízení nemá češtinu) → říct to, ne mlčet
  };
  aktualni = u;
  synth.speak(u);
}

/** Začne číst `polozky` od začátku (nebo od `od`). Co hrálo předtím, se zastaví. */
export function prehraj(kdo, polozky, od = 0) {
  if (!umiCist()) return;
  const cislo = ++beh;
  synth.cancel();
  synth.resume(); // Chrome občas zůstane „pozastavený“
  zmen({ kdo, polozky, index: od, chyba: null });
  rekni(od, cislo);
}

/** Zastaví čtení. */
export function zastav() {
  ++beh;
  synth?.cancel();
  aktualni = null;
  zmen({ kdo: null, polozky: [], index: -1 });
}

/** Zapne / vypne pomalejší čtení. Když se zrovna čte, aktuální věta začne znovu novou rychlostí. */
export function prepniPomalu() {
  zmen({ pomalu: !stav.pomalu });
  if (stav.kdo !== null && stav.index >= 0) {
    const cislo = ++beh;
    synth.cancel();
    rekni(stav.index, cislo);
  }
}
