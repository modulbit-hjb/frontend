// Nastavení tabletu pacienta (kromě písma a jazyka, ty mají pismo.js a i18n/), uložená v tabletu.
// Vzhledová nastavení se zapisují na <html data-…>, CSS podle nich přepne vzhled celé appky.
import { useSyncExternalStore } from 'react';

const KEY = 'planno-nastaveni';
export const DRZET_VOLBY = [1, 2, 3]; // vteřiny podržení „Je mi špatně“
export const HLAS_VOLBY = [1, 0.85]; // rychlost čtení nahlas: normálně / pomaleji
const VYCHOZI = {
  karty: 'zavrene', // Celý plán: karty oblastí 'zavrene' / 'otevrene'
  drzet: 2,
  kontrast: false, // vysoký kontrast: tmavší text a rámečky
  klid: false, // méně pohybu: bez animací (jako prefers-reduced-motion)
  hlas: 1, // rychlost čtení nahlas, jedna z HLAS_VOLBY; výchozí může přijít z karty (automatika.js)
};

function nacti() {
  try {
    const ulozene = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const s = { ...VYCHOZI, ...ulozene };
    if (!DRZET_VOLBY.includes(s.drzet)) s.drzet = VYCHOZI.drzet;
    if (!HLAS_VOLBY.includes(s.hlas)) s.hlas = VYCHOZI.hlas;
    return s;
  } catch {
    return { ...VYCHOZI };
  }
}

let stav = nacti();
const posluchaci = new Set();

/** Aktuální nastavení mimo React (např. výchozí stav komponenty). */
export const nastaveni = () => stav;

/** Nastavení v komponentě, překreslí se po změně. */
export function useNastaveni() {
  return useSyncExternalStore(
    (f) => {
      posluchaci.add(f);
      return () => posluchaci.delete(f);
    },
    () => stav,
  );
}

/** Zapíše na <html> to, co mění vzhled (volá se i při startu v main.jsx). */
export function aplikujNastaveni() {
  const html = document.documentElement;
  if (stav.kontrast) html.dataset.kontrast = 'vysoky';
  else delete html.dataset.kontrast;
  if (stav.klid) html.dataset.pohyb = 'klid';
  else delete html.dataset.pohyb;
}

export function nastav(zmena) {
  stav = { ...stav, ...zmena };
  try {
    localStorage.setItem(KEY, JSON.stringify(stav));
  } catch {
    // nastavení pak platí jen do zavření
  }
  aplikujNastaveni();
  posluchaci.forEach((f) => f());
}

/** Má appka hýbat? Ne, když si to pacient vypnul nebo to má vypnuté v systému. */
export const bezPohybu = () => stav.klid || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
