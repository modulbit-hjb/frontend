// Popis formuláře podle formátu karty z backendu (backend/internal/karta/model.go,
// vzory v backend/sample-patients/*.json). Pole, která tu nejsou (např. hodnoty
// laboratoře), zůstanou v kartě beze změny.
//
// Pole: [klíč, popisek, typ, volby]
//   typ: text | textarea | number | datetime | lines (pole textů, každý na řádek) | select
//   volby.povinne  – backend bez něj kartu odmítne
//   volby.moznosti – hodnoty pro select ([hodnota, popisek])
//   volby.pro      – jen pro tyto typy položky (např. jen u léku)
//   volby.simulace – „kdy se to nemocnice dozvěděla“ (znamo_od): ve formuláři se neukazuje,
//                    hodnota v kartě zůstane a nová položka dostane čas pacienta; vidět je
//                    na stránce simulace (/simulace.html)
//   volby.pokrocile – schované v rozbalovacím „Pokročilé“ / „Další údaje“
//                     (povinné pole, které je prázdné, se ukáže vždy)

import { doInputu, zInputu } from '../cas.js';

const SDELENI = [
  ['lze_sdelit', 'Lze sdělit'],
  ['po_uvolneni_lekarem', 'Po uvolnění lékařem'],
  ['az_po_osobnim_sdeleni', 'Až po osobním sdělení'],
];

export const TYPY_ORDINACI = [
  ['lek', 'Lék'], ['dieta', 'Dieta'], ['mobilita', 'Pohyb'], ['lacneni', 'Lačnění'],
  ['infuze', 'Infuze'], ['sledovani', 'Sledování'], ['jine', 'Jiné'],
];

export const TYPY_UDALOSTI = [
  ['odber', 'Odběr'], ['vysetreni', 'Vyšetření'], ['presun', 'Přesun'], ['sdeleni', 'Sdělení lékaře'],
  ['prijem', 'Příjem'], ['operace', 'Operace'], ['vizita', 'Vizita'], ['kontrola', 'Kontrola'],
  ['konzilium', 'Konzilium'], ['souhlas', 'Souhlas'], ['mobilizace', 'Mobilizace'], ['cennosti', 'Cennosti'],
  ['edukace', 'Edukace'], ['propusteni', 'Propuštění'], ['strava', 'Strava'], ['priprava', 'Příprava'],
  ['jine', 'Jiné'],
];

const STAVY_UDALOSTI = [
  ['zvazovano', 'Zvažuje se'], ['indikovano', 'Indikováno'], ['objednano', 'Objednáno'],
  ['pripravuje_se', 'Připravuje se'], ['transport', 'Transport'], ['probiha', 'Probíhá'],
  ['dokonceno', 'Dokončeno'], ['zruseno', 'Zrušeno'], ['odlozeno', 'Odloženo'],
  ['vysledek_dostupny', 'Výsledek dostupný'], ['snimky_dostupne', 'Snímky dostupné'], ['povoleno', 'Povoleno'],
];

export const TYPY_VYSLEDKU = [
  ['laborator', 'Laboratoř'], ['ekg', 'EKG'], ['rtg', 'RTG'], ['ct', 'CT'], ['uzv', 'Ultrazvuk'],
  ['operacni_protokol', 'Operační protokol'], ['protokol', 'Protokol'],
];

const LEK = ['lek', 'infuze'];

export const PACIENT = [
  ['id', 'ID karty', 'text', { povinne: true, napoveda: 'Např. FIKT-006' }],
  ['jmeno', 'Jméno a příjmení', 'text', { povinne: true }],
  ['vek', 'Věk', 'number'],
  ['pohlavi', 'Pohlaví', 'select', { moznosti: [['muž', 'Muž'], ['žena', 'Žena']] }],
  ['jazyk', 'Jazyk', 'text', { napoveda: 'cs, en, uk…', pokrocile: true }],
  ['alergie', 'Alergie', 'text'],
  ['chronicka_onemocneni', 'Chronická onemocnění', 'lines', { napoveda: 'Každé na nový řádek', pokrocile: true }],
  ['pravidelne_leky', 'Pravidelné léky', 'textarea', { pokrocile: true }],
  ['komunikace', 'Komunikace', 'textarea', { napoveda: 'Např. nedoslýchavost', pokrocile: true }],
  ['znamo_od', 'Známo od', 'datetime', { povinne: true, simulace: true, pokrocile: true }],
];

export const HOSPITALIZACE = [
  ['pracoviste', 'Pracoviště', 'text', { pokrocile: true }],
  ['oddeleni', 'Oddělení a pokoj', 'text', { napoveda: 'Pokoj se čte z textu „…, pokoj 9“' }],
  ['prijeti', 'Přijetí', 'text', { napoveda: 'Čas (2026-11-23T13:00:00+01:00) nebo volný text' }],
  ['vstupni_obtize', 'Vstupní obtíže', 'textarea', { pokrocile: true }],
  ['dosavadni_prubeh', 'Dosavadní průběh', 'textarea', { pokrocile: true }],
  ['operace', 'Operace', 'textarea'],
];

export const DIAGNOZA = [
  ['text', 'Pracovní diagnóza', 'textarea'],
  ['sdeleni', 'Smí se sdělit', 'select', { moznosti: SDELENI }],
  ['znamo_od', 'Známo od', 'datetime', { simulace: true }],
];

export const ORDINACE = [
  ['id', 'ID', 'text', { povinne: true, pokrocile: true }],
  ['typ', 'Typ', 'select', { povinne: true, moznosti: TYPY_ORDINACI }],
  ['nazev', 'Název', 'text'],
  ['kod', 'Kód', 'text', { pro: ['dieta', 'mobilita'], napoveda: 'Dieta: 0S, 3, 3N… · Pohyb: volny, jen_lezeni…' }],
  ['davkovani', 'Dávkování', 'text', { pro: LEK }],
  ['ucel', 'Účel', 'text', { pro: LEK }],
  ['cesta', 'Cesta podání', 'text', { pro: LEK, napoveda: 'ústy, do žíly, pod kůži…' }],
  ['zarazeni', 'Zařazení', 'select', { pro: LEK, moznosti: [['chronicky', 'Chronický'], ['novy', 'Nový']] }],
  ['stav', 'Stav', 'select', { pro: LEK, moznosti: [['plati', 'Platí'], ['pozastaveno', 'Pozastaveno']] }],
  ['duvod_stavu', 'Důvod stavu', 'textarea', { pro: LEK }],
  ['posledni_davka', 'Poslední dávka', 'text', { pro: LEK, pokrocile: true }],
  ['detail', 'Detail', 'textarea'],
  ['duvod', 'Důvod', 'textarea'],
  ['platnost_od', 'Od kdy platí', 'datetime', { povinne: true }],
  ['platnost_do', 'Do kdy (nepovinné)', 'datetime'],
  ['znamo_od', 'Kdy se to nemocnice dozvěděla', 'datetime', { povinne: true, simulace: true }],
  ['ordinoval', 'Ordinoval', 'text', { pokrocile: true }],
];

export const UDALOST = [
  ['id', 'ID', 'text', { povinne: true, pokrocile: true }],
  ['typ', 'Typ', 'select', { povinne: true, moznosti: TYPY_UDALOSTI }],
  ['nazev', 'Název', 'text', { napoveda: 'Např. CT břicha, Operace kýly' }],
  ['sdeleni', 'Smí se sdělit pacientovi', 'select', { povinne: true, moznosti: SDELENI, pokrocile: true }],
  ['kontrast', 'Kontrast', 'select', { pro: ['vysetreni'], moznosti: [['ano', 'Ano'], ['ne', 'Ne']] }],
  ['zadanka', 'Žádanka', 'textarea', { pro: ['vysetreni'] }],
  ['sdeleno_pacientovi', 'Sděleno pacientovi', 'lines', { pro: ['sdeleni'], napoveda: 'Každá věc na nový řádek' }],
  ['nesdeleno_pacientovi', 'NEsděleno pacientovi', 'lines', { pro: ['sdeleni'], napoveda: 'Pacient neuvidí nikdy' }],
  ['poznamka', 'Poznámka', 'textarea', { pokrocile: true }],
];

export const HISTORIE = [
  ['stav', 'Stav', 'select', { povinne: true, moznosti: STAVY_UDALOSTI }],
  ['cas', 'Kdy se to stalo', 'datetime', { povinne: true, napoveda: 'Pacient tento stav uvidí od tohoto času.' }],
  ['cas_vysetreni', 'Kdy vyšetření / operace proběhne', 'datetime', { napoveda: 'Jen potvrzený čas. Odhad nevyplňujte – pacient uvidí „čas ještě nevíme“.' }],
  ['zapis', 'Zápis', 'textarea'],
  ['duvod', 'Důvod', 'textarea'],
];

export const VYSLEDEK = [
  ['id', 'ID', 'text', { povinne: true, pokrocile: true }],
  ['typ', 'Typ', 'select', { povinne: true, moznosti: TYPY_VYSLEDKU }],
  ['nazev', 'Název', 'text'],
  ['sdeleni', 'Smí se sdělit', 'select', { povinne: true, moznosti: SDELENI }],
  ['uvolneno_od', 'Lékař uvolnil od', 'datetime', { napoveda: 'Bez toho pacient výsledek „po uvolnění lékařem“ neuvidí.' }],
  ['znamo_od', 'Kdy byl výsledek hotový', 'datetime', { povinne: true, simulace: true }],
  ['zaver_lekare', 'Závěr lékaře', 'textarea'],
  ['text', 'Text', 'textarea'],
  ['poznamka', 'Poznámka', 'textarea'],
];

export const POMUCKA = [
  ['id', 'ID', 'text', { povinne: true, pokrocile: true }],
  ['nazev', 'Název', 'text'],
  ['umisteni', 'Umístění', 'text'],
  ['stav', 'Stav', 'select', { moznosti: [['aktivni', 'Aktivní'], ['odstraneno', 'Odstraněno']] }],
  ['zavedeno', 'Zavedeno', 'datetime'],
  ['odstraneno', 'Odstraněno', 'datetime'],
  ['znamo_od', 'Známo od', 'datetime', { povinne: true, simulace: true }],
];

/**
 * Seznamy v kartě: klíč, nadpis, pole, předpona id, rychlá tlačítka pro přidání a
 * nová položka. `nova(typ, ted)` předvyplní časy na „teď“ pacienta (jeho simulovaný čas),
 * aby nová položka byla pacientovi hned vidět.
 */
export const SEZNAMY = [
  {
    klic: 'ordinace', nadpis: 'Ordinace', popis: 'Léky, strava, lačnění, pohyb a další pokyny lékaře.', pole: ORDINACE, predpona: 'O',
    rychle: [['lek', 'Lék'], ['lacneni', 'Lačnění'], ['dieta', 'Dieta'], ['mobilita', 'Pohyb'], ['infuze', 'Infuze'], ['sledovani', 'Sledování'], ['jine', 'Jiný pokyn']],
    nova: (typ, ted) => ({ typ, nazev: '', platnost_od: ted, platnost_do: null, znamo_od: ted, ...(typ === 'lek' ? { stav: 'plati', zarazeni: 'novy' } : {}) }),
  },
  {
    klic: 'udalosti', nadpis: 'Vyšetření a události', popis: 'Co pacienta čeká nebo co proběhlo: vyšetření, operace, odběry, konzilia…', pole: UDALOST, predpona: 'U',
    rychle: [['vysetreni', 'Vyšetření'], ['operace', 'Operace'], ['odber', 'Odběr krve'], ['konzilium', 'Konzilium'], ['presun', 'Převoz'], ['vizita', 'Vizita']],
    nova: (typ, ted) => ({ typ, nazev: '', sdeleni: 'lze_sdelit', historie: [{ stav: 'objednano', cas: ted, cas_vysetreni: null }] }),
  },
  {
    klic: 'vysledky', nadpis: 'Výsledky', popis: 'Laboratoř, EKG, RTG, CT, ultrazvuk… Pacient vidí jen uvolněné.', pole: VYSLEDEK, predpona: 'V',
    rychle: [['laborator', 'Laboratoř'], ['ekg', 'EKG'], ['rtg', 'RTG'], ['ct', 'CT'], ['uzv', 'Ultrazvuk']],
    nova: (typ, ted) => ({ typ, nazev: '', sdeleni: 'po_uvolneni_lekarem', znamo_od: ted, uvolneno_od: null }),
  },
  {
    klic: 'pomucky', nadpis: 'Pomůcky', popis: 'Kanyly, katétry, drény…', pole: POMUCKA, predpona: 'P',
    rychle: [['', 'Pomůcka']],
    nova: (_, ted) => ({ nazev: '', stav: 'aktivni', zavedeno: ted, znamo_od: ted }),
  },
];

export const STAVY_UDALOSTI_SEZNAM = STAVY_UDALOSTI;

/** Prázdná karta pro ruční vyplnění. */
export const prazdnaKarta = () => ({
  verze_formatu: '0.1',
  // Pole „Známo od“ formulář neukazuje (simulace) → ručně zadaný pacient je známý od teď.
  pacient: { id: '', jmeno: '', znamo_od: zInputu(doInputu(new Date().toISOString())) },
  hospitalizace: {},
  ordinace: [],
  udalosti: [],
  vysledky: [],
  pomucky: [],
});

/** Popisek hodnoty ze selectu (pro nadpisy položek). */
export const popisek = (moznosti, hodnota) => moznosti.find(([v]) => v === hodnota)?.[1] ?? hodnota ?? '';
