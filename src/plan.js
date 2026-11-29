// Plán z backendu (GET /api/pacient/plan) → obrazovky tabletu. Podle ../backend/FRONTEND.md.
// Tablet nic nedomýšlí: ukazuje `text` věty, barví podle `stav` a řadí podle `cas` / `od`.

import { localeOf } from './i18n/index.js';

const TZ = 'Europe/Prague';
const fmtCas = new Intl.DateTimeFormat('cs-CZ', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const fmtDen = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
// Den v týdnu v jazyce tabletu („pondělí“ / „Monday“ / „понеділок“).
const fmtDatumy = {};
const fmtDatum = {
  format: (d) => {
    const loc = localeOf();
    fmtDatumy[loc] ??= new Intl.DateTimeFormat(loc, { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric' });
    return fmtDatumy[loc].format(d);
  },
};

/** „7:30“ */
export const cas = (iso) => (iso ? fmtCas.format(new Date(iso)) : null);

/** Den vůči „teď“ pacienta (sim_cas): 'dnes' | 'zitra' | 'Úterý 24. 11.' */
export function den(iso, ted) {
  if (!iso) return null;
  const d = (x) => Date.parse(fmtDen.format(new Date(x)));
  const rozdil = Math.round((d(iso) - d(ted)) / 86400000);
  if (rozdil === 0) return 'dnes';
  if (rozdil === 1) return 'zitra';
  const t = fmtDatum.format(new Date(iso));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** „Pondělí 23. 11. · 16:50“ (pro „teď“ pacienta v hlavičce) */
export function denACas(iso) {
  if (!iso) return null;
  const d = fmtDatum.format(new Date(iso));
  return `${d.charAt(0).toUpperCase() + d.slice(1)} · ${cas(iso)}`;
}

/** První věta textu (na krátký souhrn). „č. 3“ ani „24. 11.“ větu neukončí. */
export const prvniVeta = (text) => (text ?? '').split(/(?<=[.!?])\s+(?=\p{Lu})/u)[0];

/** Hodina (0–23) v čase pacienta. */
export const hodina = (iso) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(iso ? new Date(iso) : new Date()));

/** Je noc (20:00–6:00) v čase pacienta? */
export function jeNoc(iso) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(iso ? new Date(iso) : new Date()));
  return h >= 20 || h < 6;
}

/** „Teď“ = všechno, co je aktuální v okně ±2 hodiny kolem „teď“ pacienta. Jediné místo s touto hranicí. */
export const TED_OKNO_MS = 2 * 60 * 60 * 1000;

// Oblasti událostí: bez `cas` (a bez `od`/`do`) je jejich okamžik `kdy` (kdy se staly). Ostatní
// jsou ordinace, které platí v rozsahu `od`–`do` (chybějící konec = bez omezení).
const UDALOSTI = new Set(['operace', 'priprava', 'konzilia', 'odbery', 'ct_uzv', 'vysledky']);

/**
 * Věc, kterou ještě nevíme: stav `nevime` od backendu, nebo věta, která sama říká, že čas
 * zatím nevíme („Ultrazvuk: objednáno. Přesný čas zatím nevíme.“).
 */
export const nejiste = (v) => v.stav === 'nevime' || /\bnevíme\b/i.test(v.text ?? '');

/** Patří věta do „teď“ (okno ±TED_OKNO_MS kolem tedMs)? Věty, u kterých čas nevíme, ne. */
export function jeTed(v, tedMs) {
  if (nejiste(v)) return false;
  const ms = (iso) => Date.parse(iso ?? '');
  const od = tedMs - TED_OKNO_MS;
  const doo = tedMs + TED_OKNO_MS;
  const bod = v.cas ?? (UDALOSTI.has(v.oblast) && !v.od && !v.do ? v.kdy : null);
  if (bod) return ms(bod) >= od && ms(bod) <= doo;
  return !(ms(v.od) > doo) && !(ms(v.do) < od);
}

const podleOd = (a, b) =>(a.od ?? '').localeCompare(b.od ?? ''); // bez `od` (platí teď) první

/** Oblasti plánu v pevném pořadí (backend je posílá v tomhle pořadí). */
export const OBLASTI = ['jidlo_piti', 'dieta', 'mobilita', 'operace', 'priprava', 'konzilia', 'odbery', 'ct_uzv', 'leky', 'vysledky'];

// „Co se změnilo“: backend skládá věty `zmena` jako předponu + text věty plánu se stejnými zdroji
// (backend internal/plan/zmeny.go). Druh změny ukážeme štítkem místo předpony.
const PREDPONY_ZMEN = [
  ['Nově: ', 'nove'],
  ['Změna: ', 'zmena'],
  ['Už neplatí: ', 'konec'],
];

/** Věta `zmena` → { druh: 'nove' | 'zmena' | 'konec' | null, text: text bez předpony }. */
export function druhZmeny(z) {
  const text = z.text ?? '';
  for (const [predpona, druh] of PREDPONY_ZMEN) if (text.startsWith(predpona)) return { druh, text: text.slice(predpona.length) };
  return { druh: null, text };
}

/**
 * Které věty plánu jsou nové nebo změněné od minulého schváleného plánu → Map(id věty → 'nove' | 'zmena').
 * Věta změny a věta plánu mají stejné `zdroje`; když jich je víc, rozhodne shodný text.
 * Když sestra jednu z nich přepsala a shoda není jistá, věta zůstane bez štítku (nic nedomýšlíme).
 */
function zmeneneVety(vety) {
  const klic = (v) => [...(v.zdroje ?? [])].sort().join(',');
  const plan = vety.filter((v) => v.oblast !== 'zmena' && v.id);
  const out = new Map();
  for (const z of vety.filter((v) => v.oblast === 'zmena')) {
    const { druh, text } = druhZmeny(z);
    if (druh !== 'nove' && druh !== 'zmena') continue;
    const kandidati = plan.filter((v) => klic(v) === klic(z));
    const veta = kandidati.find((v) => v.text === text) ?? (kandidati.length === 1 ? kandidati[0] : null);
    if (veta) out.set(veta.id, druh);
  }
  return out;
}

/** Rozdělí plán na části obrazovek. */
export function rozdel(p) {
  const zmenene = zmeneneVety(p?.vety ?? []);
  // Nové / změněné věty dostanou `zmena` (štítek „Nové“ / „Změněno“ v Celém plánu).
  const vety = (p?.vety ?? []).map((v) => (zmenene.has(v.id) ? { ...v, zmena: zmenene.get(v.id) } : v));
  const v = (o) => vety.filter((x) => x.oblast === o);
  const [souhrn, ...pokyny] = v('jidlo_piti');
  // Léky: oblast `leky` + premedikace v `priprava` (věta s `lek`), seskupené podle `od`.
  const leky = [...v('leky'), ...v('priprava').filter((x) => x.lek)].sort(podleOd);
  const skupinyLeku = [];
  for (const l of leky) {
    const posledni = skupinyLeku.at(-1);
    if (posledni && posledni.od === l.od) posledni.vety.push(l);
    else skupinyLeku.push({ od: l.od, vety: [l] });
  }
  // „Další vás čeká“: backend posílá jen událost s potvrzeným časem (dalsi). Když žádná není,
  // vezmeme nejbližší věc z plánu, která teprve začne (cas nebo od po „teď“ pacienta).
  const ted = Date.parse(p?.sim_cas ?? '') || Date.now();
  const kdy = (x) => Date.parse(x.cas ?? x.od ?? '');
  const zaloha = vety
    .filter((x) => x.oblast !== 'zmena' && kdy(x) > ted)
    .sort((a, b) => kdy(a) - kdy(b))[0] ?? null;
  return {
    upozorneni: p?.upozorneni ?? null, // „Váš plán se mění…“ / „Plán připravujeme…“
    meniSe: Boolean(p?.meni_se),
    dalsi: vety.find((x) => x.id && x.id === p?.dalsi) ?? (p?.meni_se ? null : zaloha),
    jidlo: { souhrn: souhrn ?? null, pokyny: pokyny.sort(podleOd) },
    strava: v('dieta').sort(podleOd),
    skupinyLeku,
    zmeny: v('zmena'),
    vse: vety.filter((x) => x.oblast !== 'zmena'),
  };
}
