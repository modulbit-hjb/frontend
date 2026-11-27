// PLÁNOVAČ (mock serveru): z karty pacienta, živých změn a simulovaného času T
// poskládá věty plánu. Na produkci tohle dělá backend, tady je to kvůli demu bez
// serveru a jako referenční implementace pravidel ze zadání.
//
// Pravidla (postup.md → „Pravidla, která hlídá server“):
//   - v čase T jen údaje se znamo_od ≤ T (u událostí jen záznamy historie s cas ≤ T),
//   - sdeleni: lze_sdelit → ano, po_uvolneni_lekarem → až od uvolneno_od,
//     az_po_osobnim_sdeleni → nikdy (jen sdeleno_pacientovi u události typu „sdeleni“),
//     nesdeleno_pacientovi → nikdy,
//   - čas zákroku jen z potvrzeného cas_vysetreni, null = nevíme,
//   - text ze šablon, žádné LLM; v textech jen absolutní časy,
//   - lačnění (věta jidlo_piti) je vždy vyplněné; když si nejsme jistí → „zeptejte se sestry“.
//
// Výstup: pole vět { oblast, poradi, stav, text, jednodussi[], podrobnosti, zdroje[], klic }.

import { OBLASTI } from '../plan.js';
import { atText, dayKey, ms, timeText } from '../lib/time.js';
import { CT_FAZE, CT_KONTRAST, DIETY } from './ciselniky.js';

const DEN = 24 * 3600 * 1000;
const HOTOVO = new Set(['dokonceno', 'zruseno', 'vysledek_dostupny', 'snimky_dostupne', 'povoleno']);
const PLANOVANO = new Set(['indikovano', 'objednano', 'pripravuje_se']);

/** Kam patří událost podle typu. null = pacientovi se neukazuje (např. přijetí). */
const OBLAST_UDALOSTI = {
  operace: 'operace',
  priprava: 'priprava',
  cennosti: 'priprava',
  souhlas: 'priprava',
  konzilium: 'konzilia',
  vizita: 'konzilia',
  kontrola: 'konzilia',
  edukace: 'konzilia',
  presun: 'konzilia',
  propusteni: 'konzilia',
  odber: 'odbery',
  vysetreni: 'ct_uzv',
  mobilizace: 'mobilita',
  strava: 'dieta',
  sdeleni: 'vysledky',
  prijem: null,
};

const NEROZUMIM_SESTRA = 'Když něčemu nerozumíte, sestra vám to ráda vysvětlí.';

// ---------------------------------------------------------------------------
// Pomocné funkce
// ---------------------------------------------------------------------------

/** Odstraní z textu odkazy na id („(O07)“, „(O04–O09)“) – patří do zdrojů, ne do věty. */
export function cisti(text) {
  if (!text) return '';
  return String(text)
    .replace(/\s*\((?:[OUVPS]\d+(?:\s*[–-]\s*[OUVPS]?\d+)?(?:,\s*)?)+\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Zajistí tečku na konci. */
const tecka = (t) => (t && !/[.!?…]$/.test(t) ? `${t}.` : t);

/** První písmeno velké. */
const velke = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

/** První věta textu (pro jednodušší variantu). */
function prvniVeta(text) {
  const m = String(text).match(/^.+?[.!?](?=\s|$)/);
  return m ? m[0] : text;
}

const jeZnamo = (rec, T) => {
  const t = ms(rec.znamo_od);
  return t !== null && t <= T;
};

/** Ordinace platí v čase T (platnost_do = null znamená do odvolání). */
function platiTed(o, T) {
  const od = ms(o.platnost_od);
  const doo = ms(o.platnost_do);
  return od !== null && od <= T && (doo === null || T < doo);
}

/** Ordinace začne platit během příštích 24 hodin. */
function plosiBrzy(o, T) {
  const od = ms(o.platnost_od);
  return od !== null && od > T && od <= T + DEN;
}

/** Smí pacient údaj vidět? (pole sdeleni) */
export function smiSdelit(rec, T) {
  switch (rec.sdeleni) {
    case 'lze_sdelit':
    case undefined: // ordinace pole sdeleni nemají – jsou pro pacienta určené
      return true;
    case 'po_uvolneni_lekarem': {
      const u = ms(rec.uvolneno_od);
      return u !== null && u <= T;
    }
    default: // az_po_osobnim_sdeleni a cokoli neznámého → nikdy
      return false;
  }
}

/** Kdy ordinace začne, jako předpona věty: „Od 24. 11. v 0:00: “. */
const odKdy = (o, now) => `Od ${atText(o.platnost_od, now).replace(/^v /, '')}: `;

// ---------------------------------------------------------------------------
// Sloučení karty a živých změn
// ---------------------------------------------------------------------------

/**
 * Spojí kartu s doplněnými záznamy od sestry. Nic se nepřepisuje:
 * nová ordinace i nová událost dostanou vlastní id (S01…), nový stav existující
 * události se přidá na konec její historie a nese své id jako další zdroj.
 */
export function slouc(karta, doplnene = []) {
  const ordinace = [...(karta.ordinace ?? [])];
  const udalosti = (karta.udalosti ?? []).map((u) => ({ ...u, historie: [...(u.historie ?? [])] }));
  for (const z of doplnene) {
    if (z.druh === 'ordinace') {
      ordinace.push({ ...z.data, id: z.id, znamo_od: z.znamo_od, sdeleni: z.sdeleni, _doplneno: true });
    } else if (z.druh === 'udalost') {
      udalosti.push({
        ...z.data,
        id: z.id,
        sdeleni: z.sdeleni,
        historie: (z.data.historie ?? []).map((h) => ({ ...h, cas: h.cas ?? z.znamo_od, _id: z.id })),
        _doplneno: true,
      });
    } else if (z.druh === 'historie') {
      const u = udalosti.find((x) => x.id === z.udalost_id);
      if (u) u.historie.push({ ...z.data, cas: z.znamo_od, _id: z.id, _sdeleni: z.sdeleni });
    }
  }
  udalosti.forEach((u) => u.historie.sort((a, b) => ms(a.cas) - ms(b.cas)));
  return { ordinace, udalosti, vysledky: karta.vysledky ?? [] };
}

// ---------------------------------------------------------------------------
// Šablony
// ---------------------------------------------------------------------------

function veta(oblast, { stav, text, jednodussi, podrobnosti = null, zdroje, klic, cas = null }) {
  const t = tecka(text);
  const varianty = (jednodussi ?? [prvniVeta(t)]).map(tecka).filter((v) => v && v !== t);
  return {
    oblast,
    stav,
    text: t,
    jednodussi: [...new Set([...varianty, NEROZUMIM_SESTRA])].slice(0, 3),
    podrobnosti: podrobnosti ? cisti(podrobnosti) : null,
    zdroje: [...new Set(zdroje)],
    klic,
    _cas: cas,
  };
}

/** Lačnění a jídlo – bezpečnostní údaj, vždy právě jedna hlavní věta `jidlo_piti`. */
function jidloAPiti(ordinace, udalostiStav, T, now) {
  const out = [];
  const znamo = ordinace.filter((o) => jeZnamo(o, T) && smiSdelit(o, T));
  const lacneniTed = znamo.filter((o) => o.typ === 'lacneni' && platiTed(o, T));
  const lacneniBrzy = znamo.filter((o) => o.typ === 'lacneni' && plosiBrzy(o, T));
  const dietyTed = znamo.filter((o) => o.typ === 'dieta' && platiTed(o, T));
  const dietyBrzy = znamo.filter((o) => o.typ === 'dieta' && plosiBrzy(o, T));
  const nerozhodnuto = udalostiStav.filter((u) => u.stav === 'zvazovano' && ['operace', 'vysetreni'].includes(u.typ));
  // Nejnovější platná dieta (podle začátku platnosti).
  const dieta = dietyTed.sort((a, b) => ms(b.platnost_od) - ms(a.platnost_od))[0];

  if (lacneniTed.length) {
    const nazvy = lacneniTed.map((o) => o.nazev).join('. ');
    out.push(
      veta('jidlo_piti', {
        stav: 'ne',
        text: `Teď platí: ${nazvy}`,
        jednodussi: [`Teď platí zákaz: ${nazvy}`, 'Než něco sníte nebo vypijete, zeptejte se sestry.'],
        podrobnosti: lacneniTed.map((o) => [o.detail, o.duvod && `Proč: ${o.duvod}`].filter(Boolean).join(' ')).join(' '),
        zdroje: lacneniTed.map((o) => o.id),
        klic: 'jidlo_piti',
      }),
    );
  } else if (nerozhodnuto.length) {
    const u = nerozhodnuto[0];
    out.push(
      veta('jidlo_piti', {
        stav: 'nevime',
        text: `Ještě nevíme, jestli bude ${u.nazev.toLowerCase()}. Než něco sníte nebo vypijete, zeptejte se sestry`,
        jednodussi: ['Ještě se rozhoduje. Nic nejezte a nepijte, dokud se nezeptáte sestry.'],
        zdroje: nerozhodnuto.map((x) => x.id),
        klic: 'jidlo_piti',
      }),
    );
  } else if (dieta) {
    const d = DIETY[dieta.kod];
    const nazev = d?.nazev ?? dieta.nazev?.toLowerCase();
    out.push(
      veta('jidlo_piti', {
        stav: 'ano',
        text: `Jíst a pít můžete podle diety: ${nazev}`,
        jednodussi: [`Vaše dieta: ${nazev}`, 'Jezte jen jídlo, které vám přinesou.'],
        podrobnosti: [d?.text, dieta.detail].filter(Boolean).join(' '),
        zdroje: [dieta.id],
        klic: 'jidlo_piti',
      }),
    );
  } else {
    // Žádný údaj → nikdy „můžete jíst“.
    out.push(
      veta('jidlo_piti', {
        stav: 'zeptat_se',
        text: 'Zeptejte se sestry, co teď smíte jíst a pít',
        jednodussi: ['Než něco sníte nebo vypijete, zeptejte se sestry.'],
        zdroje: [],
        klic: 'jidlo_piti',
      }),
    );
  }

  // Lačnění, které začne během dne – pacient to musí vědět dopředu.
  for (const o of lacneniBrzy) {
    out.push(
      veta('jidlo_piti', {
        stav: 'ne',
        text: `${odKdy(o, now)}${o.nazev}`,
        jednodussi: [`Od ${timeText(o.platnost_od)} platí: ${o.nazev}`],
        podrobnosti: [o.detail, o.duvod && `Proč: ${o.duvod}`].filter(Boolean).join(' '),
        zdroje: [o.id],
        klic: `lacneni:${o.id}`,
        cas: ms(o.platnost_od),
      }),
    );
  }

  // Dieta: při lačnění ji neukazujeme (nesmí to vypadat, že pacient smí jíst).
  if (!lacneniTed.length) {
    for (const o of dietyBrzy) {
      const d = DIETY[o.kod];
      const nazev = d?.nazev ?? o.nazev?.toLowerCase();
      out.push(
        veta('dieta', {
          stav: 'ano',
          text: `${odKdy(o, now)}dieta ${nazev}`,
          podrobnosti: [d?.text, o.detail].filter(Boolean).join(' '),
          zdroje: [o.id],
          klic: `dieta:${o.id}`,
          cas: ms(o.platnost_od),
        }),
      );
    }
  }
  return out;
}

const MOBILITA = {
  volny: { stav: 'ano', text: 'Můžete chodit volně', jedn: 'Chodit můžete sám nebo sama.' },
  chuze_s_dohledem: { stav: 'ano', text: 'Chodit můžete, ale jen s doprovodem personálu', jedn: 'Choďte jen se sestrou.' },
  jen_lezeni: { stav: 'ne', text: 'Teď musíte zůstat ležet. Z lůžka sami nevstávejte', jedn: 'Zůstaňte v posteli.' },
  informovat_pred_pohybem: { stav: 'ano', text: 'Než vstanete z lůžka, vždycky zavolejte sestru', jedn: 'Před vstáním zazvoňte na sestru.' },
};

function mobilita(ordinace, T, now) {
  const out = [];
  const znamo = ordinace.filter((o) => o.typ === 'mobilita' && jeZnamo(o, T) && smiSdelit(o, T));
  const ted = znamo.filter((o) => platiTed(o, T)).sort((a, b) => ms(b.platnost_od) - ms(a.platnost_od))[0];
  const sablona = (o) => MOBILITA[o.kod] ?? { stav: 'ano', text: o.nazev ?? 'Pohyb podle pokynů sestry', jedn: null };
  if (ted) {
    const s = sablona(ted);
    out.push(veta('mobilita', { stav: s.stav, text: s.text, jednodussi: s.jedn && [s.jedn], podrobnosti: ted.detail, zdroje: [ted.id], klic: 'mobilita' }));
  }
  for (const o of znamo.filter((x) => plosiBrzy(x, T))) {
    const s = sablona(o);
    out.push(
      veta('mobilita', {
        stav: s.stav,
        text: `${odKdy(o, now)}${s.text.charAt(0).toLowerCase()}${s.text.slice(1)}`,
        podrobnosti: o.detail,
        zdroje: [o.id],
        klic: `mobilita:${o.id}`,
        cas: ms(o.platnost_od),
      }),
    );
  }
  return out;
}

/** Léky a infuze: které dnes ano, které ne a proč, které jsou nové. Dávky jen z karty. */
function leky(ordinace, T, now) {
  const out = [];
  const znamo = ordinace.filter((o) => ['lek', 'infuze'].includes(o.typ) && jeZnamo(o, T) && smiSdelit(o, T));
  const klicLeku = (o) => `lek:${String(o.nazev).toLowerCase().replace(/\s+/g, ' ')}`;
  const pouzite = new Set();

  const text = (o) => {
    if (o.typ === 'infuze') return { stav: 'ano', text: `Infuze do žíly: ${o.nazev}`, podrobnosti: [o.detail, o.duvod && `Proč: ${o.duvod}`].filter(Boolean).join(' ') };
    if (o.stav === 'pozastaveno') {
      return {
        stav: 'ne',
        text: `${o.nazev}: tento lék teď nedostanete${o.duvod_stavu ? `. Proč: ${cisti(o.duvod_stavu)}` : ''}`,
        jedn: `${o.nazev} teď nebrat.`,
        podrobnosti: o.ucel ? `Účel léku: ${o.ucel}.` : null,
      };
    }
    return {
      stav: 'ano',
      text: `${o.zarazeni === 'novy' ? 'Nový lék: ' : ''}${o.nazev}, ${o.davkovani ?? 'dávku vám řekne sestra'}${o.ucel ? `. Účel: ${o.ucel}` : ''}`,
      jedn: `${o.nazev}: ${o.davkovani ?? 'zeptejte se sestry'}.`,
      podrobnosti: [o.cesta && `Podává se ${o.cesta}.`, o.duvod_stavu].filter(Boolean).join(' '),
    };
  };

  const ted = znamo.filter((o) => platiTed(o, T)).sort((a, b) => ms(b.platnost_od) - ms(a.platnost_od));
  for (const o of ted) {
    const k = klicLeku(o);
    if (pouzite.has(k)) continue; // stejný lék dvakrát → platí novější ordinace
    pouzite.add(k);
    const t = text(o);
    out.push(veta('leky', { stav: t.stav, text: t.text, jednodussi: t.jedn && [t.jedn], podrobnosti: t.podrobnosti, zdroje: [o.id], klic: k, cas: ms(o.platnost_od) }));
  }
  for (const o of znamo.filter((x) => plosiBrzy(x, T)).sort((a, b) => ms(a.platnost_od) - ms(b.platnost_od))) {
    const t = text(o);
    out.push(
      veta('leky', {
        stav: t.stav,
        text: `${odKdy(o, now)}${t.text}`,
        podrobnosti: t.podrobnosti,
        zdroje: [o.id],
        klic: `${klicLeku(o)}:od:${o.platnost_od}`,
        cas: ms(o.platnost_od),
      }),
    );
  }
  if (!out.length) {
    out.push(veta('leky', { stav: 'zeptat_se', text: 'Zeptejte se sestry, které léky dnes dostanete', zdroje: [], klic: 'leky' }));
  }
  return out;
}

/** Stav události v čase T: poslední viditelný záznam historie + potvrzený čas. */
export function stavUdalosti(u, T) {
  const vidim = u.historie.filter((h) => ms(h.cas) !== null && ms(h.cas) <= T && h._sdeleni !== 'az_po_osobnim_sdeleni');
  if (!vidim.length) return null;
  const posledni = vidim[vidim.length - 1];
  // Potvrzený čas = cas_vysetreni z posledního záznamu, který to pole vůbec má.
  // Když tam je null, čas se zrušil nebo ještě není potvrzený → nevíme.
  const sCasem = [...vidim].reverse().find((h) => 'cas_vysetreni' in h);
  return {
    ...u,
    stav: posledni.stav,
    posledni,
    casPotvrzeny: sCasem?.cas_vysetreni ?? null,
    zdroje: [u.id, ...vidim.map((h) => h._id).filter(Boolean)],
  };
}

function udalostVeta(u, T, now) {
  const oblast = OBLAST_UDALOSTI[u.typ] === undefined ? 'konzilia' : OBLAST_UDALOSTI[u.typ];
  if (!oblast) return null;
  const N = u.nazev;
  const cas = u.casPotvrzeny;
  const duvod = u.posledni.duvod ? ` Proč: ${cisti(u.posledni.duvod)}` : '';
  const casText = PLANOVANO.has(u.stav) ? (cas ? ` Čas: ${atText(cas, now)}.` : ' Čas ještě nevíme.') : '';

  // Sdělení lékaře: jen to, co pacientovi řekl osobně. Nikdy zápis ani nesdeleno_pacientovi.
  if (u.typ === 'sdeleni') {
    const rekl = u.sdeleno_pacientovi ?? [];
    if (!rekl.length) return null;
    return veta('vysledky', {
      stav: 'ano',
      text: `Lékař vám osobně řekl: ${rekl.join('; ')}`,
      jednodussi: ['Lékař s vámi mluvil o výsledku. Když si něco nepamatujete, zeptejte se ho znovu.'],
      zdroje: u.zdroje,
      klic: `ud:${u.id}`,
      cas: ms(u.posledni.cas),
    });
  }

  let stav = 'ano';
  let text;
  let jedn;
  switch (u.stav) {
    case 'zvazovano':
      stav = 'nevime';
      text = u.typ === 'operace' ? `Ještě nevíme, jestli budete operováni. Rozhoduje se o tom.${duvod}` : `${N}: ještě se rozhoduje, jestli bude.${duvod}`;
      jedn = 'Ještě se to neví. Sestra vám řekne, až to bude jasné.';
      break;
    case 'indikovano':
      text = `Lékař naplánoval: ${N}.${casText}`;
      break;
    case 'objednano':
      text = `Je objednáno: ${N}.${casText}`;
      break;
    case 'pripravuje_se':
      text = `Připravuje se: ${N}.${casText}`;
      break;
    case 'transport':
      text = `${N}: právě probíhá odvoz.`;
      break;
    case 'probiha':
      text = `${N}: právě probíhá.`;
      break;
    case 'dokonceno':
    case 'vysledek_dostupny':
    case 'snimky_dostupne':
      text = `${N}: hotovo.`;
      break;
    case 'zruseno':
      stav = 'ne';
      text = `${N}: nebude.${duvod}`;
      jedn = `${N} nebude.`;
      break;
    case 'odlozeno':
      stav = 'nevime';
      text = `${N}: odkládá se. Nový čas ještě nevíme.${duvod}`;
      break;
    case 'povoleno':
      text = `${N}: povoleno.`;
      break;
    default:
      text = `${N}.`;
  }

  let podrobnosti = cisti(u.posledni.zapis);
  if (u.typ === 'vysetreni' && /\bCT\b/.test(N) && CT_FAZE[u.stav]) {
    podrobnosti = [CT_FAZE[u.stav], u.kontrast === 'ano' && !HOTOVO.has(u.stav) ? CT_KONTRAST : null].filter(Boolean).join(' ');
  }

  return veta(oblast, {
    stav,
    text,
    jednodussi: jedn ? [jedn] : undefined,
    podrobnosti,
    zdroje: u.zdroje,
    klic: `ud:${u.id}`,
    cas: ms(cas) ?? ms(u.posledni.cas),
  });
}

function vysledky(seznam, T) {
  return seznam
    .filter((v) => jeZnamo(v, T) && smiSdelit(v, T))
    .map((v) => {
      // Jen závěr lékaře nebo uvolněný text, nikdy syrové hodnoty z laboratoře.
      const zaver = v.zaver_lekare ?? v.text;
      if (!zaver) return null;
      return veta('vysledky', {
        stav: 'ano',
        text: `${v.nazev}: ${cisti(zaver)}`,
        jednodussi: [`Výsledek je hotový: ${v.nazev}. Lékař ho uvolnil.`],
        zdroje: [v.id],
        klic: `vys:${v.id}`,
        cas: ms(v.uvolneno_od) ?? ms(v.znamo_od),
      });
    })
    .filter(Boolean);
}

function ostatniOrdinace(ordinace, T, now) {
  // „sledovani“ a „jine“ (např. pravidelné měření cukru) → co u vás bude dělat personál.
  return ordinace
    .filter((o) => ['sledovani', 'jine'].includes(o.typ) && jeZnamo(o, T) && smiSdelit(o, T) && (platiTed(o, T) || plosiBrzy(o, T)))
    .map((o) =>
      veta('konzilia', {
        stav: 'ano',
        text: `${platiTed(o, T) ? '' : odKdy(o, now)}${o.nazev}`,
        podrobnosti: [o.detail, o.duvod && `Proč: ${o.duvod}`].filter(Boolean).join(' '),
        zdroje: [o.id],
        klic: `ord:${o.id}`,
        cas: ms(o.platnost_od),
      }),
    );
}

// ---------------------------------------------------------------------------
// Hlavní funkce
// ---------------------------------------------------------------------------

/**
 * Sestaví plán pro čas T.
 * @param {object} karta – JSON karty (platná verze)
 * @param {Array} doplnene – živé změny od sestry ({ id, druh, udalost_id, data, znamo_od, sdeleni })
 * @param {string} simCas – ISO čas T
 * @returns {Array} věty plánu seřazené podle oblastí
 */
export function sestavPlan(karta, doplnene, simCas) {
  const T = ms(simCas);
  const { ordinace, udalosti, vysledky: vys } = slouc(karta, doplnene);

  const udalostiStav = udalosti
    .filter((u) => smiSdelit(u, T))
    .map((u) => stavUdalosti(u, T))
    .filter(Boolean)
    // Hotové události z dřívějších dnů pacienta nezajímají, dnešní a budoucí ano.
    .filter((u) => !HOTOVO.has(u.stav) || dayKey(u.posledni.cas) === dayKey(simCas));

  const vety = [
    ...jidloAPiti(ordinace, udalostiStav, T, simCas),
    ...mobilita(ordinace, T, simCas),
    ...leky(ordinace, T, simCas),
    ...ostatniOrdinace(ordinace, T, simCas),
    ...udalostiStav.map((u) => udalostVeta(u, T, simCas)).filter(Boolean),
    ...vysledky(vys, T),
  ];

  const poradiOblasti = (o) => (o === 'jidlo_piti' ? -1 : OBLASTI.findIndex((x) => x.key === o));
  vety.sort((a, b) => poradiOblasti(a.oblast) - poradiOblasti(b.oblast) || (a.klic === 'jidlo_piti' ? -1 : b.klic === 'jidlo_piti' ? 1 : 0) || (a._cas ?? 0) - (b._cas ?? 0));
  return vety.map(({ _cas, ...v }, i) => ({ ...v, poradi: i + 1 }));
}

/**
 * Porovná nový plán s posledním schváleným → věty „co se změnilo“ (oblast `zmena`).
 * Porovnává se podle `klic` a podle textu ze šablony (text_puvodni), takže úprava
 * sestrou sama o sobě změnu nevyvolá.
 */
export function zmeny(nove, schvalene) {
  if (!schvalene) return [];
  const stare = new Map(schvalene.filter((v) => v.oblast !== 'zmena').map((v) => [v.klic, v]));
  const out = [];
  for (const v of nove) {
    const s = stare.get(v.klic);
    const puvodni = s?.text_puvodni ?? s?.text;
    if (s && puvodni === v.text && s.stav === v.stav) continue;
    out.push({
      oblast: 'zmena',
      stav: null,
      text: `${s ? 'Změna' : 'Nové'}: ${v.text}`,
      jednodussi: [velke(prvniVeta(v.text)), NEROZUMIM_SESTRA],
      podrobnosti: s ? `Dříve: ${puvodni}` : null,
      zdroje: v.zdroje,
      klic: `zmena:${v.klic}`,
    });
  }
  return out;
}

/** Je obsah plánu stejný? (pro automatické schválení beze změny) */
export function stejnyObsah(nove, schvalene) {
  const a = nove.filter((v) => v.oblast !== 'zmena');
  const b = (schvalene ?? []).filter((v) => v.oblast !== 'zmena');
  if (a.length !== b.length) return false;
  const mapa = new Map(b.map((v) => [v.klic, v]));
  return a.every((v) => {
    const s = mapa.get(v.klic);
    return s && (s.text_puvodni ?? s.text) === v.text && s.stav === v.stav;
  });
}

/** Všechny okamžiky, kdy se v kartě něco děje (pro krokování simulace). */
export function casoveBody(karta, doplnene = []) {
  const { ordinace, udalosti, vysledky: vys } = slouc(karta, doplnene);
  const body = new Set();
  const add = (iso) => ms(iso) !== null && body.add(new Date(ms(iso)).toISOString());
  ordinace.forEach((o) => [o.znamo_od, o.platnost_od, o.platnost_do].forEach(add));
  udalosti.forEach((u) => u.historie.forEach((h) => add(h.cas)));
  vys.forEach((v) => [v.znamo_od, v.uvolneno_od].forEach(add));
  return [...body].sort();
}

/** Výchozí simulovaný čas nového pacienta: přijetí, a když nejde přečíst, první údaj v kartě. */
export function zacatek(karta) {
  const prijeti = karta.hospitalizace?.prijeti;
  if (ms(prijeti) !== null) return prijeti;
  return casoveBody(karta)[0] ?? new Date().toISOString();
}

/** Číslo pokoje z textu oddělení („…, pokoj 9“). */
export function pokojZKarty(karta) {
  return karta.hospitalizace?.oddeleni?.match(/pokoj\s*([\w/-]+)/i)?.[1] ?? null;
}

/** Všechny údaje z karty podle id – sestra po kliknutí na větu vidí, z čeho vychází. */
export function udajePodleId(karta, doplnene = []) {
  const { ordinace, udalosti, vysledky: vys } = slouc(karta, doplnene);
  const mapa = {};
  for (const o of ordinace) mapa[o.id] = { druh: 'ordinace', ...o };
  for (const u of udalosti) mapa[u.id] = { druh: 'událost', ...u };
  for (const v of vys) mapa[v.id] = { druh: 'výsledek', ...v };
  for (const p of karta.pomucky ?? []) mapa[p.id] = { druh: 'pomůcka', ...p };
  for (const z of doplnene) mapa[z.id] = { druh: `doplněno sestrou (${z.druh})`, ...z };
  return mapa;
}
