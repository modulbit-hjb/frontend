// Popis formuláře podle formátu karty z backendu (backend/internal/karta/model.go,
// vzory v backend/sample-patients/*.json). Pole, která tu nejsou (např. hodnoty
// laboratoře), zůstanou v kartě beze změny.
//
// Pole: [klíč, popisek, typ, volby]
//   typ: text | textarea | number | datetime | lines (pole textů, každý na řádek) | select
//   volby.povinne  – backend bez něj kartu odmítne
//   volby.moznosti – hodnoty pro select ([hodnota, popisek])
//   volby.pro      – jen pro tyto typy položky (např. jen u léku)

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
  ['jazyk', 'Jazyk', 'text', { napoveda: 'cs, en, uk…' }],
  ['alergie', 'Alergie', 'text'],
  ['chronicka_onemocneni', 'Chronická onemocnění', 'lines', { napoveda: 'Každé na nový řádek' }],
  ['pravidelne_leky', 'Pravidelné léky', 'textarea'],
  ['komunikace', 'Komunikace', 'textarea', { napoveda: 'Např. nedoslýchavost' }],
  ['znamo_od', 'Známo od', 'datetime', { povinne: true }],
];

export const HOSPITALIZACE = [
  ['pracoviste', 'Pracoviště', 'text'],
  ['oddeleni', 'Oddělení a pokoj', 'text', { napoveda: 'Pokoj se čte z textu „…, pokoj 9“' }],
  ['prijeti', 'Přijetí', 'text', { napoveda: 'Čas (2026-11-23T13:00:00+01:00) nebo volný text' }],
  ['vstupni_obtize', 'Vstupní obtíže', 'textarea'],
  ['dosavadni_prubeh', 'Dosavadní průběh', 'textarea'],
  ['operace', 'Operace', 'textarea'],
];

export const DIAGNOZA = [
  ['text', 'Pracovní diagnóza', 'textarea'],
  ['sdeleni', 'Smí se sdělit', 'select', { moznosti: SDELENI }],
  ['znamo_od', 'Známo od', 'datetime'],
];

export const ORDINACE = [
  ['id', 'ID', 'text', { povinne: true }],
  ['typ', 'Typ', 'select', { povinne: true, moznosti: TYPY_ORDINACI }],
  ['nazev', 'Název', 'text'],
  ['kod', 'Kód', 'text', { pro: ['dieta', 'mobilita'], napoveda: 'Dieta: 0S, 3, 3N… · Pohyb: volny, jen_lezeni…' }],
  ['davkovani', 'Dávkování', 'text', { pro: LEK }],
  ['ucel', 'Účel', 'text', { pro: LEK }],
  ['cesta', 'Cesta podání', 'text', { pro: LEK, napoveda: 'ústy, do žíly, pod kůži…' }],
  ['zarazeni', 'Zařazení', 'select', { pro: LEK, moznosti: [['chronicky', 'Chronický'], ['novy', 'Nový']] }],
  ['stav', 'Stav', 'select', { pro: LEK, moznosti: [['plati', 'Platí'], ['pozastaveno', 'Pozastaveno']] }],
  ['duvod_stavu', 'Důvod stavu', 'textarea', { pro: LEK }],
  ['posledni_davka', 'Poslední dávka', 'text', { pro: LEK }],
  ['detail', 'Detail', 'textarea'],
  ['duvod', 'Důvod', 'textarea'],
  ['platnost_od', 'Platí od', 'datetime', { povinne: true }],
  ['platnost_do', 'Platí do', 'datetime'],
  ['znamo_od', 'Známo od', 'datetime', { povinne: true }],
  ['ordinoval', 'Ordinoval', 'text'],
];

export const UDALOST = [
  ['id', 'ID', 'text', { povinne: true }],
  ['typ', 'Typ', 'select', { povinne: true, moznosti: TYPY_UDALOSTI }],
  ['nazev', 'Název', 'text'],
  ['sdeleni', 'Smí se sdělit', 'select', { povinne: true, moznosti: SDELENI }],
  ['kontrast', 'Kontrast', 'select', { pro: ['vysetreni'], moznosti: [['ano', 'Ano'], ['ne', 'Ne']] }],
  ['zadanka', 'Žádanka', 'textarea', { pro: ['vysetreni'] }],
  ['sdeleno_pacientovi', 'Sděleno pacientovi', 'lines', { pro: ['sdeleni'], napoveda: 'Každá věc na nový řádek' }],
  ['nesdeleno_pacientovi', 'NEsděleno pacientovi', 'lines', { pro: ['sdeleni'], napoveda: 'Pacient neuvidí nikdy' }],
  ['poznamka', 'Poznámka', 'textarea'],
];

export const HISTORIE = [
  ['stav', 'Stav', 'select', { povinne: true, moznosti: STAVY_UDALOSTI }],
  ['cas', 'Kdy zapsáno', 'datetime', { povinne: true }],
  ['cas_vysetreni', 'Potvrzený čas', 'datetime', { napoveda: 'Jen potvrzený čas. Odhad nevyplňovat.' }],
  ['zapis', 'Zápis', 'textarea'],
  ['duvod', 'Důvod', 'textarea'],
];

export const VYSLEDEK = [
  ['id', 'ID', 'text', { povinne: true }],
  ['typ', 'Typ', 'select', { povinne: true, moznosti: TYPY_VYSLEDKU }],
  ['nazev', 'Název', 'text'],
  ['sdeleni', 'Smí se sdělit', 'select', { povinne: true, moznosti: SDELENI }],
  ['uvolneno_od', 'Uvolněno od', 'datetime'],
  ['znamo_od', 'Známo od', 'datetime', { povinne: true }],
  ['zaver_lekare', 'Závěr lékaře', 'textarea'],
  ['text', 'Text', 'textarea'],
  ['poznamka', 'Poznámka', 'textarea'],
];

export const POMUCKA = [
  ['id', 'ID', 'text', { povinne: true }],
  ['nazev', 'Název', 'text'],
  ['umisteni', 'Umístění', 'text'],
  ['stav', 'Stav', 'select', { moznosti: [['aktivni', 'Aktivní'], ['odstraneno', 'Odstraněno']] }],
  ['zavedeno', 'Zavedeno', 'datetime'],
  ['odstraneno', 'Odstraněno', 'datetime'],
  ['znamo_od', 'Známo od', 'datetime', { povinne: true }],
];

/** Seznamy v kartě: klíč, nadpis, pole, předpona id a nová prázdná položka. */
export const SEZNAMY = [
  { klic: 'ordinace', nadpis: 'Ordinace', pole: ORDINACE, predpona: 'O', nova: { typ: 'lek', platnost_od: null, platnost_do: null, znamo_od: null } },
  { klic: 'udalosti', nadpis: 'Události', pole: UDALOST, predpona: 'U', nova: { typ: 'vysetreni', nazev: '', sdeleni: 'lze_sdelit', historie: [] } },
  { klic: 'vysledky', nadpis: 'Výsledky', pole: VYSLEDEK, predpona: 'V', nova: { typ: 'laborator', nazev: '', sdeleni: 'po_uvolneni_lekarem', znamo_od: null, uvolneno_od: null } },
  { klic: 'pomucky', nadpis: 'Pomůcky', pole: POMUCKA, predpona: 'P', nova: { nazev: '', stav: 'aktivni', znamo_od: null } },
];

/** Prázdná karta pro ruční vyplnění. */
export const prazdnaKarta = () => ({
  verze_formatu: '0.1',
  pacient: { id: '', jmeno: '', znamo_od: null },
  hospitalizace: {},
  ordinace: [],
  udalosti: [],
  vysledky: [],
  pomucky: [],
});

/** Popisek hodnoty ze selectu (pro nadpisy položek). */
export const popisek = (moznosti, hodnota) => moznosti.find(([v]) => v === hodnota)?.[1] ?? hodnota ?? '';
