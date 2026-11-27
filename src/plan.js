// Sdílené konstanty plánu: oblasti, stavy, popisky. Používá je UI i mock server.

/**
 * Devět oblastí plánu v PEVNÉM pořadí (zadání FN Brno).
 * `jidlo_piti` je stav lačnění (vždy nahoře) a patří vizuálně k dietě.
 */
export const OBLASTI = [
  { key: 'dieta', nazev: 'Jídlo a pití', ikona: 'jidlo' },
  { key: 'mobilita', nazev: 'Pohyb', ikona: 'pohyb' },
  { key: 'operace', nazev: 'Operace', ikona: 'operace' },
  { key: 'priprava', nazev: 'Příprava k operaci', ikona: 'priprava' },
  { key: 'konzilia', nazev: 'Kdo za vámi přijde', ikona: 'konzilia' },
  { key: 'odbery', nazev: 'Odběry krve', ikona: 'odbery' },
  { key: 'ct_uzv', nazev: 'CT, ultrazvuk a vyšetření', ikona: 'vysetreni' },
  { key: 'leky', nazev: 'Léky', ikona: 'leky' },
  { key: 'vysledky', nazev: 'Výsledky', ikona: 'vysledky' },
];

/** Věta s oblastí `jidlo_piti` se zobrazuje v kartě „Jídlo a pití“ (oblast dieta). */
export const oblastKarty = (oblast) => (oblast === 'jidlo_piti' ? 'dieta' : oblast);

/** Stav věty → barva (design tokeny), ikona a slovo. Barva nikdy nenese význam sama. */
export const STAVY = {
  ano: { tone: 'ok', slovo: 'Platí', ikona: 'check' },
  ne: { tone: 'lacneni', slovo: 'Ne', ikona: 'stop' },
  nevime: { tone: 'nejiste', slovo: 'Ještě nevíme', ikona: 'otaznik' },
  zeptat_se: { tone: 'pozor', slovo: 'Zeptejte se sestry', ikona: 'sestra' },
};

/** Stav jídla a pití (věta `jidlo_piti`) má vlastní slova, je to bezpečnostní údaj. */
export const STAV_JIDLA = {
  ne: { tone: 'lacneni', slovo: 'Nalačno', ikona: 'stop' },
  ano: { tone: 'ok', slovo: 'Podle diety', ikona: 'check' },
  nevime: { tone: 'nejiste', slovo: 'Ještě nevíme', ikona: 'otaznik' },
  zeptat_se: { tone: 'pozor', slovo: 'Zeptejte se sestry', ikona: 'sestra' },
};

/** Text, který pacient uvidí místo stavu jídla, když čeká nový plán na schválení. */
export const JIDLO_CEKA_ZMENA = 'Zeptejte se sestry, jestli teď smíte jíst a pít.';
