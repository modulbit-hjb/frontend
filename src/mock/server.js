// MOCK SERVER: celý backend v prohlížeči, aby šlo vyvíjet a demovat bez serveru
// (VITE_MOCK_API=true). Data jsou v localStorage, takže je vidí všechny záložky
// téhož prohlížeče: v jedné /sestra, ve druhé /pacient. O změnách se záložky
// dozví přes BroadcastChannel (live.js).
//
// Funkce odpovídají endpointům v docs/API.md. Tvary dat odpovídají schema.sql.

import { casoveBody, pokojZKarty, sestavPlan, stejnyObsah, udajePodleId, zacatek, zmeny } from './planner.js';

const KEY = 'planno-mock-db';
const SESSION_KEY = 'planno-mock-session'; // na produkci httpOnly cookie
const KOD_PLATNOST_MS = 10 * 60 * 1000;

export const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('planno-mock') : null;
const localListeners = new Set();

/** Odběr změn v mock databázi (z této i z ostatních záložek). */
export function onMockChange(fn) {
  localListeners.add(fn);
  const handler = (e) => fn(e.data);
  channel?.addEventListener('message', handler);
  return () => {
    localListeners.delete(fn);
    channel?.removeEventListener('message', handler);
  };
}

function emit(typ, data = {}) {
  const msg = { typ, ...data };
  localListeners.forEach((fn) => fn(msg));
  try {
    channel?.postMessage(msg);
  } catch {
    // zavřený kanál – ostatní záložky se to dozví při dalším pollingu
  }
}

// ---------------------------------------------------------------------------
// Úložiště
// ---------------------------------------------------------------------------

const prazdna = () => ({
  pacienti: [], karty: [], doplnene: [], plany: [], vety: [], reakce: [], upozorneni: [], kody: [], sessions: [], seq: 1,
});

function nacti() {
  try {
    return { ...prazdna(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return prazdna();
  }
}

function uloz(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

/** Provede změnu nad databází a uloží ji. */
function tx(fn) {
  const db = nacti();
  const out = fn(db);
  uloz(db);
  return out;
}

const uid = (db, prefix) => `${prefix}-${(db.seq++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const ted = () => new Date().toISOString();

class ApiError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Plány
// ---------------------------------------------------------------------------

const poslKarta = (db, pacientId) =>
  db.karty.filter((k) => k.pacient_id === pacientId).sort((a, b) => b.verze - a.verze)[0];

const planVety = (db, planId) => db.vety.filter((v) => v.plan_id === planId).sort((a, b) => a.poradi - b.poradi);

const planPacienta = (db, pacientId, stav) => db.plany.find((p) => p.pacient_id === pacientId && p.stav === stav);

function planOut(db, plan) {
  if (!plan) return null;
  return { ...plan, vety: planVety(db, plan.id) };
}

/**
 * Přepočítá plán pacienta pro jeho simulovaný čas (po nahrání karty, posunu času, novém údaji).
 * Když je obsah stejný jako u schváleného plánu, nový koncept nevznikne (automatické schválení).
 */
function prepocitej(db, pacientId) {
  const p = db.pacienti.find((x) => x.id === pacientId);
  const karta = poslKarta(db, pacientId);
  const doplnene = db.doplnene.filter((z) => z.pacient_id === pacientId);
  const nove = sestavPlan(karta.data, doplnene, p.sim_cas);

  const schvaleny = planPacienta(db, pacientId, 'schvaleny');
  const schvaleneVety = schvaleny ? planVety(db, schvaleny.id) : null;

  // Smažeme starý koncept – nahradí ho nový.
  const stary = planPacienta(db, pacientId, 'koncept');
  if (stary) {
    db.vety = db.vety.filter((v) => v.plan_id !== stary.id);
    db.plany = db.plany.filter((x) => x.id !== stary.id);
  }

  if (schvaleny && stejnyObsah(nove, schvaleneVety)) {
    schvaleny.sim_cas = p.sim_cas;
    return null;
  }

  const plan = {
    id: uid(db, 'plan'),
    pacient_id: pacientId,
    karta_verze_id: karta.id,
    karta_verze: karta.verze,
    sim_cas: p.sim_cas,
    stav: 'koncept',
    predchozi_id: schvaleny?.id ?? null,
    vytvoreno_at: ted(),
    schvalil: null,
    schvaleno_at: null,
  };
  db.plany.push(plan);
  const vsechny = [...zmeny(nove, schvaleneVety), ...nove];
  vsechny.forEach((v, i) => db.vety.push({ ...v, id: uid(db, 'v'), plan_id: plan.id, poradi: i + 1, text_puvodni: v.text }));
  return plan;
}

// ---------------------------------------------------------------------------
// SESTRA
// ---------------------------------------------------------------------------

function souhrnPacienta(db, p) {
  const koncept = planPacienta(db, p.id, 'koncept');
  const schvaleny = planPacienta(db, p.id, 'schvaleny');
  const vetyIds = new Set(schvaleny ? planVety(db, schvaleny.id).map((v) => v.id) : []);
  const posledniReakce = posledniReakcePodleVety(db, vetyIds);
  return {
    ...p,
    karta_verze: poslKarta(db, p.id)?.verze ?? 0,
    plan_stav: koncept ? 'ceka' : schvaleny ? 'schvaleno' : null,
    nerozumi: Object.values(posledniReakce).filter((r) => r.typ === 'nerozumim').length,
    rozumi: Object.values(posledniReakce).filter((r) => r.typ === 'rozumim').length,
    upozorneni: db.upozorneni.filter((u) => u.pacient_id === p.id && !u.vyrizeno_at).length,
    sparovano: db.sessions.some((s) => s.pacient_id === p.id && !s.zruseno_at),
  };
}

function posledniReakcePodleVety(db, vetyIds) {
  const out = {};
  for (const r of db.reakce.filter((x) => vetyIds.has(x.plan_veta_id)).sort((a, b) => a.cas.localeCompare(b.cas))) {
    out[r.plan_veta_id] = r;
  }
  return out;
}

export async function seznamPacientu({ archiv = false } = {}) {
  const db = nacti();
  return db.pacienti
    .filter((p) => Boolean(p.archivovan_at) === archiv)
    .map((p) => souhrnPacienta(db, p))
    .sort((a, b) => String(a.pokoj).localeCompare(String(b.pokoj), 'cs', { numeric: true }));
}

/** Nahraje kartu. Nový pacient (podle pacient.id, např. FIKT-002) = nový záznam, jinak nová verze karty. */
export async function nahratKartu(karta) {
  if (!karta?.pacient?.id || !Array.isArray(karta.ordinace) || !Array.isArray(karta.udalosti)) {
    throw new ApiError('invalid_card');
  }
  const out = tx((db) => {
    let p = db.pacienti.find((x) => x.karta_id === karta.pacient.id);
    let novy = false;
    if (!p) {
      novy = true;
      p = {
        id: uid(db, 'pac'),
        karta_id: karta.pacient.id,
        jmeno: karta.pacient.jmeno,
        pokoj: pokojZKarty(karta),
        sim_cas: zacatek(karta),
        archivovan_at: null,
        vytvoreno_at: ted(),
      };
      db.pacienti.push(p);
    }
    const verze = (poslKarta(db, p.id)?.verze ?? 0) + 1;
    db.karty.push({ id: uid(db, 'karta'), pacient_id: p.id, verze, data: karta, nahrano_at: ted() });
    p.archivovan_at = null;
    prepocitej(db, p.id);
    return { pacient_id: p.id, verze, novy };
  });
  emit('pacient', { pacient_id: out.pacient_id });
  return out;
}

export async function detailPacienta(id) {
  const db = nacti();
  const p = db.pacienti.find((x) => x.id === id);
  if (!p) throw new ApiError('not_found', 404);
  const karta = poslKarta(db, id);
  const doplnene = db.doplnene.filter((z) => z.pacient_id === id);
  const schvaleny = planPacienta(db, id, 'schvaleny');
  const vetyIds = new Set(schvaleny ? planVety(db, schvaleny.id).map((v) => v.id) : []);
  const kod = db.kody.filter((k) => k.pacient_id === id && !k.pouzit_at && Date.parse(k.plati_do) > Date.now()).at(-1);
  return {
    pacient: souhrnPacienta(db, p),
    karta_verze: db.karty.filter((k) => k.pacient_id === id).map(({ data, ...k }) => ({ ...k, varianta: data.varianta ?? null })),
    koncept: planOut(db, planPacienta(db, id, 'koncept')),
    schvaleny: planOut(db, schvaleny),
    reakce: posledniReakcePodleVety(db, vetyIds),
    doplnene,
    udaje: udajePodleId(karta.data, doplnene),
    casove_body: casoveBody(karta.data, doplnene),
    dny: karta.data.dny ?? null,
    parovani: kod ? { kod: kod.kod, plati_do: kod.plati_do } : null,
  };
}

export async function nastavitCas(id, simCas) {
  tx((db) => {
    const p = db.pacienti.find((x) => x.id === id);
    p.sim_cas = simCas;
    prepocitej(db, id);
  });
  emit('plan', { pacient_id: id });
  return detailPacienta(id);
}

/** Nový údaj od sestry (živá změna). Dostane id S01, S02…, nic se nepřepisuje. */
export async function pridatZaznam(id, { druh, udalost_id = null, data, znamo_od, sdeleni }) {
  if (!['ordinace', 'udalost', 'historie'].includes(druh)) throw new ApiError('invalid_input');
  if (druh === 'historie' && !udalost_id) throw new ApiError('invalid_input');
  tx((db) => {
    const cislo = db.doplnene.filter((z) => z.pacient_id === id).length + 1;
    db.doplnene.push({
      id: `S${String(cislo).padStart(2, '0')}`,
      pacient_id: id,
      druh,
      udalost_id,
      data,
      znamo_od,
      sdeleni,
      zadal: 'sestra',
      vytvoreno_at: ted(),
    });
    prepocitej(db, id);
  });
  emit('plan', { pacient_id: id });
  return detailPacienta(id);
}

/** Úprava textu věty v konceptu (zdroj zůstává). */
export async function upravitVetu(vetaId, { text, podrobnosti }) {
  const out = tx((db) => {
    const v = db.vety.find((x) => x.id === vetaId);
    if (!v) throw new ApiError('not_found', 404);
    const plan = db.plany.find((p) => p.id === v.plan_id);
    if (plan.stav !== 'koncept') throw new ApiError('not_draft', 409);
    if (typeof text === 'string' && text.trim()) v.text = text.trim();
    if (podrobnosti !== undefined) v.podrobnosti = podrobnosti?.trim() || null;
    return { pacient_id: plan.pacient_id };
  });
  emit('plan', out);
  return detailPacienta(out.pacient_id);
}

/** Ze schváleného plánu udělá koncept k úpravě (sestra chce opravit už schválený text). */
export async function upravitSchvaleny(pacientId) {
  tx((db) => {
    if (planPacienta(db, pacientId, 'koncept')) return;
    const s = planPacienta(db, pacientId, 'schvaleny');
    if (!s) return;
    const plan = { ...s, id: uid(db, 'plan'), stav: 'koncept', predchozi_id: s.id, vytvoreno_at: ted(), schvalil: null, schvaleno_at: null };
    db.plany.push(plan);
    // Věty „co se změnilo“ z minula nepřenášíme.
    planVety(db, s.id)
      .filter((v) => v.oblast !== 'zmena')
      .forEach((v, i) => db.vety.push({ ...v, id: uid(db, 'v'), plan_id: plan.id, poradi: i + 1 }));
  });
  emit('plan', { pacient_id: pacientId });
  return detailPacienta(pacientId);
}

export async function schvalit(planId, { schvalil }) {
  const out = tx((db) => {
    const plan = db.plany.find((p) => p.id === planId);
    if (!plan || plan.stav !== 'koncept') throw new ApiError('not_draft', 409);
    const stary = planPacienta(db, plan.pacient_id, 'schvaleny');
    if (stary) stary.stav = 'nahrazeny';
    plan.stav = 'schvaleny';
    plan.schvalil = schvalil || 'sestra';
    plan.schvaleno_at = ted();
    return { pacient_id: plan.pacient_id };
  });
  emit('plan', out);
  return detailPacienta(out.pacient_id);
}

export async function archivovat(id, archivovat = true) {
  tx((db) => {
    const p = db.pacienti.find((x) => x.id === id);
    p.archivovan_at = archivovat ? ted() : null;
    if (archivovat) db.sessions.filter((s) => s.pacient_id === id && !s.zruseno_at).forEach((s) => (s.zruseno_at = ted()));
  });
  emit('pacient', { pacient_id: id });
}

/** Párovací kód: 6 číslic, platí 10 minut a jen jednou. */
export async function vytvoritKod(id) {
  const out = tx((db) => {
    // Prošlé nepoužité kódy smažeme (unikátní index na aktivní kód).
    db.kody = db.kody.filter((k) => k.pouzit_at || Date.parse(k.plati_do) > Date.now());
    let kod;
    do kod = String(Math.floor(100000 + Math.random() * 900000));
    while (db.kody.some((k) => k.kod === kod && !k.pouzit_at));
    const zaznam = { id: uid(db, 'kod'), kod, pacient_id: id, plati_do: new Date(Date.now() + KOD_PLATNOST_MS).toISOString(), pouzit_at: null, vytvoreno_at: ted() };
    db.kody.push(zaznam);
    return { kod, plati_do: zaznam.plati_do };
  });
  emit('pacient', { pacient_id: id });
  return out;
}

/** Zruší párování (odebrání tabletu) – všechny session pacienta se zneplatní. */
export async function zrusitParovani(id) {
  tx((db) => {
    db.sessions.filter((s) => s.pacient_id === id && !s.zruseno_at).forEach((s) => (s.zruseno_at = ted()));
    db.kody = db.kody.filter((k) => k.pacient_id !== id || k.pouzit_at);
  });
  emit('session', { pacient_id: id });
}

export async function seznamUpozorneni() {
  const db = nacti();
  return db.upozorneni
    .filter((u) => !u.vyrizeno_at)
    .map((u) => {
      const p = db.pacienti.find((x) => x.id === u.pacient_id);
      const v = db.vety.find((x) => x.id === u.plan_veta_id);
      return { ...u, pacient: { id: p.id, jmeno: p.jmeno, pokoj: p.pokoj }, veta: v ? { id: v.id, text: v.text } : null };
    })
    .sort((a, b) => a.vytvoreno_at.localeCompare(b.vytvoreno_at));
}

export async function vyriditUpozorneni(id, { vyridil }) {
  tx((db) => {
    const u = db.upozorneni.find((x) => x.id === id);
    if (u) {
      u.vyrizeno_at = ted();
      u.vyridil = vyridil || 'sestra';
    }
  });
  emit('upozorneni');
}

/** Jen pro demo: smaže celou mock databázi. */
export async function smazatVse() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(SESSION_KEY);
  emit('reset');
}

// ---------------------------------------------------------------------------
// PACIENT (session token místo cookie)
// ---------------------------------------------------------------------------

async function sha256(text) {
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `plain:${text}`; // http na IP adrese nemá crypto.subtle – v mocku to nevadí
}

function token() {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function session() {
  const t = localStorage.getItem(SESSION_KEY);
  if (!t) throw new ApiError('unauthorized', 401);
  const hash = await sha256(t);
  const db = nacti();
  const s = db.sessions.find((x) => x.token_hash === hash && !x.zruseno_at);
  if (!s) throw new ApiError('unauthorized', 401);
  return { db, s };
}

export async function sparovat(kod) {
  const t = token();
  const hash = await sha256(t);
  const out = tx((db) => {
    const k = db.kody.find((x) => x.kod === String(kod).trim() && !x.pouzit_at);
    if (!k || Date.parse(k.plati_do) <= Date.now()) throw new ApiError('invalid_code', 400);
    k.pouzit_at = ted();
    db.sessions.push({ token_hash: hash, pacient_id: k.pacient_id, vytvoreno_at: ted(), naposledy_at: ted(), zruseno_at: null });
    return { pacient_id: k.pacient_id };
  });
  localStorage.setItem(SESSION_KEY, t);
  emit('session', out);
  return { ok: true };
}

export async function odhlasitTablet() {
  localStorage.removeItem(SESSION_KEY);
}

export async function planPacientaProTablet() {
  const { db, s } = await session();
  const p = db.pacienti.find((x) => x.id === s.pacient_id);
  const schvaleny = planPacienta(db, p.id, 'schvaleny');
  const vetyIds = new Set(schvaleny ? planVety(db, schvaleny.id).map((v) => v.id) : []);
  const reakce = {};
  for (const r of db.reakce.filter((x) => vetyIds.has(x.plan_veta_id)).sort((a, b) => a.cas.localeCompare(b.cas))) {
    reakce[r.plan_veta_id] = { typ: r.typ, pokus: r.pokus };
  }
  // Text, který sestra ještě neschválila, se pacientovi nikdy nepošle.
  return {
    pacient: { jmeno: p.jmeno, pokoj: p.pokoj },
    sim_cas: p.sim_cas,
    plan: schvaleny ? { id: schvaleny.id, schvaleno_at: schvaleny.schvaleno_at, sim_cas: schvaleny.sim_cas, vety: planVety(db, schvaleny.id).map(({ text_puvodni, ...v }) => v) } : null,
    ceka_zmena: Boolean(planPacienta(db, p.id, 'koncept')),
    reakce,
  };
}

export async function reagovat(vetaId, typ) {
  const { s } = await session();
  const out = tx((db) => {
    const v = db.vety.find((x) => x.id === vetaId);
    const plan = v && db.plany.find((p) => p.id === v.plan_id);
    if (!plan || plan.pacient_id !== s.pacient_id || plan.stav !== 'schvaleny') throw new ApiError('not_found', 404);
    const pokus = typ === 'nerozumim' ? db.reakce.filter((r) => r.plan_veta_id === vetaId && r.typ === 'nerozumim').length + 1 : 1;
    db.reakce.push({ id: uid(db, 'r'), plan_veta_id: vetaId, typ, pokus, cas: ted() });
    return { pokus };
  });
  emit('reakce', { pacient_id: s.pacient_id });
  return out;
}

export async function upozornit(typ, vetaId = null) {
  const { s } = await session();
  tx((db) => {
    db.upozorneni.push({ id: uid(db, 'up'), pacient_id: s.pacient_id, typ, plan_veta_id: vetaId, vytvoreno_at: ted(), vyrizeno_at: null, vyridil: null });
  });
  emit('upozorneni', { pacient_id: s.pacient_id });
  return { ok: true };
}

/** Ukázkové karty z podkladů (src/mock/karty). */
export async function nahratUkazky() {
  const moduly = import.meta.glob('./karty/*.json', { eager: true, import: 'default' });
  for (const karta of Object.values(moduly)) {
    const db = nacti();
    if (!db.pacienti.some((p) => p.karta_id === karta.pacient.id)) await nahratKartu(karta);
  }
}
