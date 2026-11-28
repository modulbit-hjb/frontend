// Výchozí nastavení podle karty pacienta (#43). Backend v GET /api/pacient pošle
// `vychozi_nastaveni` (větší písmo, kontrast, pomalejší hlas a proč), tablet ho použije.
//   - co si pacient změní sám (rucne), to už automatika nepřepíše,
//   - nový pacient na stejném tabletu (jiné karta_id) začne znovu od výchozích hodnot,
//     ať nezdědí velké písmo nebo kontrast po předchozím,
//   - volá se po každém načtení ja(), takže když se karta změní, tablet se srovná.
import { useSyncExternalStore } from 'react';
import { FONT_SIZES, applyFontSize, loadFontSize } from './pismo.js';
import { HLAS_VOLBY, nastav, nastaveni } from './nastaveni.js';

const KEY = 'planno-auto';
export const KLICE = ['pismo', 'kontrast', 'hlas'];
const ZAKLAD = { pismo: 'normal', kontrast: false, hlas: 1 };

function nacti() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { pacient: s.pacient ?? null, rucne: Array.isArray(s.rucne) ? s.rucne : [], duvody: Array.isArray(s.duvody) ? s.duvody : [] };
  } catch {
    return { pacient: null, rucne: [], duvody: [] };
  }
}

let verze = 0; // zvýší se při každé změně, ať se řádek v Nastavení překreslí
const posluchaci = new Set();

function uloz(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // bez localStorage platí výchozí nastavení jen do zavření
  }
  verze++;
  posluchaci.forEach((f) => f());
}

const aktualni = { pismo: loadFontSize, kontrast: () => nastaveni().kontrast, hlas: () => nastaveni().hlas };
// Hodnota, kterou tablet umí; cokoli jiného z backendu = výchozí.
const platne = { pismo: (v) => FONT_SIZES.includes(v), kontrast: (v) => typeof v === 'boolean', hlas: (v) => HLAS_VOLBY.includes(v) };
const zapis = { pismo: applyFontSize, kontrast: (v) => nastav({ kontrast: v }), hlas: (v) => nastav({ hlas: v }) };

/** Použije výchozí nastavení z odpovědi ja(). Bez karta_id (demo, starý backend) nic nemění. */
export function pouzijVychozi(ja) {
  if (!ja?.karta_id) return;
  let s = nacti();
  if (s.pacient !== ja.karta_id) s = { pacient: ja.karta_id, rucne: [], duvody: [] };
  const v = ja.vychozi_nastaveni ?? {};
  for (const k of KLICE) {
    if (s.rucne.includes(k)) continue;
    const chci = platne[k](v[k]) ? v[k] : ZAKLAD[k];
    if (aktualni[k]() !== chci) zapis[k](chci);
  }
  s.duvody = Array.isArray(v.duvody) ? v.duvody : [];
  const stare = nacti();
  if (JSON.stringify(stare) !== JSON.stringify(s)) uloz(s);
}

/** Pacient si v Nastavení sám změnil `klic` → automatika na něj už nesahá. */
export function rucne(klic) {
  if (!KLICE.includes(klic)) return;
  const s = nacti();
  if (!s.rucne.includes(klic)) uloz({ ...s, rucne: [...s.rucne, klic] });
}

// Které nastavení který důvod mění (stejně jako backend, internal/karta/nastaveni.go).
const MENI = { zrak: ['pismo', 'kontrast'], sluch: ['hlas'], vek: ['pismo'] };

/**
 * Proč je tablet takhle nastavený (['zrak', 'sluch', 'vek']), pro řádek v Nastavení.
 * Důvod, jehož nastavení si pacient už celé změnil sám, se neukazuje.
 */
export function duvody() {
  const s = nacti();
  return s.duvody.filter((d) => MENI[d]?.some((k) => !s.rucne.includes(k)));
}

/** Důvody v komponentě, překreslí se po změně. */
export function useDuvody() {
  useSyncExternalStore(
    (f) => {
      posluchaci.add(f);
      return () => posluchaci.delete(f);
    },
    () => verze,
  );
  return duvody();
}
