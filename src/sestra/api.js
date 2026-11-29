// Volání backendu pro sestru (popis v ../backend/API.md). Voláme relativní /api,
// při vývoji to Vite přepošle na backend (vite.config.js), na serveru nginx.

async function api(cesta, { metoda = 'GET', telo, typ = 'application/json' } = {}) {
  let r;
  try {
    r = await fetch('/api' + cesta, {
      method: metoda,
      headers: telo ? { 'Content-Type': typ } : undefined,
      body: telo ? JSON.stringify(telo) : undefined,
    });
  } catch {
    throw Object.assign(new Error('Server neodpovídá.'), { status: 0 });
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    // 5xx bez odpovědi backendu = proxy se k němu nedostala (backend neběží).
    // 404 bez JSON = backend tu cestu nezná (běží starší verze, je potřeba ho přestavět).
    const zprava =
      data.error ||
      (r.status >= 500 ? 'Server neodpovídá.' : r.status === 404 ? 'Backend tuhle funkci nezná – je potřeba ho přestavět.' : r.statusText);
    throw Object.assign(new Error(zprava), { status: r.status, chyby: data.chyby ?? [], odBackendu: Boolean(data.error) });
  }
  return data;
}

// --- kdo to dělá (jde do auditní stopy) ---
// Přihlášení není (mimo zadání). Sestra si jméno napíše do hlavičky a pamatuje si ho prohlížeč.
// Bez jména se do auditu zapisuje „sestra“ jako dřív.
const KLIC_JMENA = 'planno-sestra-jmeno';

/** Jméno z hlavičky, '' = nevyplněné. */
export function jmenoSestry() {
  try {
    return localStorage.getItem(KLIC_JMENA)?.trim() ?? '';
  } catch {
    return '';
  }
}

/** Uloží jméno (prázdné = smazat) a dá vědět ostatním částem stránky („planno-jmeno“). */
export function nastavitJmeno(jmeno) {
  try {
    if (jmeno.trim()) localStorage.setItem(KLIC_JMENA, jmeno.trim());
    else localStorage.removeItem(KLIC_JMENA);
  } catch {
    // bez localStorage se jméno nezapamatuje, zapisuje se „sestra“
  }
  window.dispatchEvent(new Event('planno-jmeno'));
}

/** Kdo je u počítače – do polí kdo / schvalil / vyridil / zadal. */
export const kdo = () => jmenoSestry() || 'sestra';
const KDO = () => ({ kdo: kdo() });

/** Pacienti → [{ id, karta_id, jmeno, pokoj, sim_cas, verze_karty, stav_planu, upozorneni, archivovan_at, … }]
 *  archiv = true → archivovaní */
export const seznamPacientu = ({ archiv = false } = {}) => api(`/pacienti${archiv ? '?archiv=1' : ''}`).then((d) => d.pacienti ?? []);

/** Nový párovací kód pro tablet (6 číslic, platí 30 minut, starý kód tím přestane platit).
 *  → { kod, plati_do } */
export const vytvoritKod = (id) => api(`/pacienti/${id}/parovaci-kod`, { metoda: 'POST', telo: KDO() });

/** Odebere tablet: zruší všechna přihlášení tabletu i nepoužité kódy. Tablet pak ukáže „Zadejte kód“.
 *  → { zruseno_session } */
export const odebratTablet = (id) => api(`/pacienti/${id}/parovani?kdo=${encodeURIComponent(kdo())}`, { metoda: 'DELETE' });

/** Koncept a schválený plán pacienta → { koncept, schvaleny }, věty mají `zdroje` (id údajů v kartě). */
export const plany = (id) => api(`/pacienti/${id}/plany`);

/** Údaj z karty, ze kterého věta vychází (`O01`, `U05`, `V01`, `P01`, `S01`…), nefiltrovaný, jen pro sestru.
 *  → { id, typ, nazev, detail, … } přesně jak je v poslední verzi karty */
export const nacistZdroj = (id, zdroj) => api(`/pacienti/${id}/zdroje/${encodeURIComponent(zdroj)}`);

/** Co pacient právě vidí na tabletu (poslední schválený plán) → { meni_se, sim_cas, dalsi, vety } */
export const planPacienta = (id) => api(`/pacienti/${id}/plan-pacienta`);

/** Poslední verze karty pro úpravu → { verze, karta } */
export const nacistKartu = (id) => api(`/pacienti/${id}/karta`);

/** Archivovat: ze seznamu zmizí, tablet se odpojí, data zůstanou. */
export const archivovat = (id) => api(`/pacienti/${id}/archivovat`, { metoda: 'POST', telo: KDO() });

/** Obnovit z archivu se všemi verzemi karty. 409 = mezitím vznikl aktivní pacient se stejnou kartou. */
export const obnovit = (id) => api(`/pacienti/${id}/obnovit`, { metoda: 'POST', telo: KDO() });

/** Nahraje celou JSON kartu. Karta aktivního pacienta = nová verze, jinak nový pacient (verze 1).
 *  → { pacient_id, karta_id, verze, varovani, prepocet: { vysledek, plan_id } } ; chyba 400 má err.chyby */
export const nahratKartu = (karta) => api('/karty', { metoda: 'POST', telo: karta });

/** FHIR R4 Bundle (např. z NIS). Backend ho převede na kartu a hned ji uloží, odpověď jako u nahratKartu.
 *  varovani „fhir: …“ = výchozí hodnoty, které import doplnil (např. sdeleni) */
export const nahratFhir = (bundle) => api('/karty', { metoda: 'POST', telo: bundle, typ: 'application/fhir+json' });

// --- ručně psané listy (OCR), popis v ../backend/API.md „Ručně psané listy (OCR)“ ---

/** Pošle fotky listů ke čtení (FormData, pole „foto“). → { id, stav: 'cte', listu } ; 503 = backend běží bez OCR */
export async function poslatRukopis(fotky) {
  const telo = new FormData();
  for (const [blob, nazev] of fotky) telo.append('foto', blob, nazev);
  let r;
  try {
    r = await fetch('/api/rukopis', { method: 'POST', body: telo });
  } catch {
    throw Object.assign(new Error('Server neodpovídá.'), { status: 0 });
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const zprava = data.error || (r.status === 413 ? 'Fotky jsou dohromady moc velké.' : r.status === 404 ? 'Backend tuhle funkci nezná – je potřeba ho přestavět.' : r.statusText);
    throw Object.assign(new Error(zprava), { status: r.status, chyby: [], odBackendu: Boolean(data.error) });
  }
  return data;
}

/** Stav čtení → { stav: 'cte'|'prevadi'|'hotovo'|'chyba', listu, precteno, karta, chyby, varovani, chyba, cena_usd } */
export const stavRukopisu = (id) => api(`/rukopis/${id}`);

/** Adresa n-té nahrané fotky (od 1), jak ji četl model. */
export const fotoRukopisu = (id, n) => `/api/rukopis/${id}/foto/${n}`;

// --- nemocniční systém (InterSystems IRIS, FHIR R4), popis v ../backend/API.md „Pacienti z IRIS (NIS)“ ---
// Všechno vrací 503, když backend běží bez IRIS (pak se nic z toho neukazuje), 502 = IRIS neodpovídá.

/** Pacienti z nemocničního systému. Bez q hospitalizovaní, s q hledání podle jména / identifikátoru.
 *  → [{ fhir_id, karta_id, jmeno, pohlavi, rocnik, hospitalizace, v_aplikaci }] */
export const pacientiZNis = (q = '') => api(`/iris/pacienti${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((d) => d.pacienti ?? []);

/** Import pacienta z IRIS → stejná odpověď jako nahratFhir. 404 = v IRIS není, 422 = z dat nejde složit karta (err.chyby) */
export const importZNis = (fhirId) => api(`/iris/pacienti/${encodeURIComponent(fhirId)}/import`, { metoda: 'POST', telo: {} });

/** Znovu načte kartu z IRIS. → { zmena: false } nic nového, jinak { pacient_id, verze, varovani, prepocet } ; 404 = IRIS ho nezná */
export const aktualizovatZNis = (id) => api(`/pacienti/${id}/iris/aktualizovat`, { metoda: 'POST', telo: {} });

/** Poslední zápis do IRIS → { fhir_id, souhrn, chyba, cas, probiha } ; souhrn null = od startu backendu žádný */
export const stavNis = (id) => api(`/pacienti/${id}/iris`);

/** Zapsat do IRIS hned (po chybě) → { odeslano, zapsano, smazano, beze_zmeny, cas } */
export const odeslatDoNis = (id) => api(`/pacienti/${id}/iris/odeslat`, { metoda: 'POST', telo: KDO() });

/** Backend běží bez IRIS (503), nebo je starší a cestu nezná (404) → o nemocničním systému nic neukazovat. */
export const bezNis = (e) => e?.status === 503 || (e?.status === 404 && !e.odBackendu);

/** Auditní stopa, od nejnovějšího. Filtry: pacient (UUID, neznámý → 404), akce ('schvaleni,uprava_vety'),
 *  limit (výchozí 50, nejvýš 500), pred (= `dalsi` z předchozí odpovědi).
 *  → { zaznamy: [{ id, pacient_id, karta_id, jmeno, kdo, akce, data, cas }], dalsi } ; dalsi null = starší nejsou */
export function audit({ pacient, akce, limit, pred } = {}) {
  const q = new URLSearchParams();
  if (pacient) q.set('pacient', pacient);
  if (akce) q.set('akce', akce);
  if (limit) q.set('limit', limit);
  if (pred) q.set('pred', pred);
  const s = q.toString();
  return api(`/audit${s ? `?${s}` : ''}`);
}

/** Otevřená upozornění od pacientů („je mi zle“ první) →
 *  [{ id, pacient_id, jmeno, pokoj, typ: 'je_mi_zle'|'zavolat_sestru'|'nerozumi', veta_text, vytvoreno_at }] */
export const otevrenaUpozorneni = () => api('/upozorneni').then((d) => d.upozorneni ?? []);

/** „Jdu tam“ v poplachu: poplach zmizí, tablet ukáže „Sestra už jde“, upozornění trvá do vyřízení. */
export const prijmout = (id) => api(`/upozorneni/${id}/prijmout`, { metoda: 'POST', telo: KDO() });

/** Vyřízeno → upozornění zmizí sestře i na tabletu. */
export const vyridit = (id) => api(`/upozorneni/${id}/vyridit`, { metoda: 'POST', telo: { vyridil: kdo() } });

/** Posune „teď“ pacienta (simulovaný čas). Backend plán přepočítá.
 *  → { sim_cas, prepocet: { vysledek, plan_id } } ; 400 = před tím, než o pacientovi nemocnice ví */
export const posunoutCas = (id, simCas) => api(`/pacienti/${id}/sim-cas`, { metoda: 'PUT', telo: { sim_cas: simCas, kdo: kdo() } });

/** Schválí koncept plánu → pacient ho uvidí (i s větami „co se změnilo“). */
export const schvalit = (planId, schvalil = kdo()) => api(`/plany/${planId}/schvalit`, { metoda: 'POST', telo: { schvalil } });

/** Pacient si vzal lék (true) / zrušit odškrtnutí (false). Jen věty schváleného plánu s vzato !== null.
 *  Odškrtává jen sestra, tablet stav jen ukazuje. → { pacient_id, veta_id, ordinace_id, vzato, den } ; 409 = lék začne později nebo se plán změnil */
export const vzato = (vetaId, hodnota) => api(`/vety/${vetaId}/vzato`, { metoda: 'PUT', telo: { vzato: hodnota, kdo: kdo() } });

export const doplnit = (pacientId, udaj) => api(`/pacienti/${pacientId}/doplneny`, {metoda:'POST', telo: udaj});
/** Dětský režim: rucne true/false (null = podle věku z karty), profil ['strach_krev','citlivy','autismus'].
 *  → { dite: { je, vek, rucne, profil }, plan_id } ; plan_id = koncept, ve kterém se připravují dětské texty */
export const nastavitDite = (id, { rucne, profil }) => api(`/pacienti/${id}/dite`, { metoda: 'PUT', telo: { rucne, profil, kdo: kdo() } });

/** Oprava dětského textu věty v konceptu. '' = dítě uvidí původní text. */
export const upravitDetskouVetu = (vetaId, text) => api(`/vety/${vetaId}`, { metoda: 'PATCH', telo: { text_detsky: text, kdo: kdo() } });

/** Oprava textu věty v konceptu (před odesláním pacientovi). U schváleného plánu vrátí 409. */
export const upravitVetu = (vetaId, text) => api(`/vety/${vetaId}`, { metoda: 'PATCH', telo: { text, kdo: kdo() } });

/**
 * Posun času pacienta, který se pacientovi ukáže hned (simulace = plyne čas, ne změna od sestry):
 * nový plán k tomuto času se rovnou schválí. Výjimka: když už čekaly neodeslané změny od sestry,
 * nic se neschválí (odešly by i ty) a plán zůstane v náhledu k potvrzení.
 * → { sim_cas, prepocet, ukazano, cekaNaSestru }
 */
export async function posunoutCasAUkazat(id, simCas) {
  const pacient = (await seznamPacientu()).find((p) => p.id === id);
  const predtim = pacient?.stav_planu;
  const r = await posunoutCas(id, simCas);
  const cekaloNaSestru = predtim === 'ceka_na_schvaleni';
  const novyPlan = r.prepocet?.vysledek === 'novy_koncept' && r.prepocet.plan_id;
  if (novyPlan && !cekaloNaSestru) {
    // Dítě: nejdřív počkat na dětské texty, jinak by se schválil plán bez nich (dítě by vidělo původní texty).
    if (pacient?.dite?.je) await pockejNaDetske(id);
    await schvalit(r.prepocet.plan_id, `${kdo()} (posun času)`);
  }
  return { ...r, ukazano: Boolean(novyPlan && !cekaloNaSestru), cekaNaSestru: cekaloNaSestru && r.prepocet?.vysledek !== 'beze_zmeny' };
}

/** Počká, až backend připraví dětské texty konceptu (každá věta má detsky_stav), nejdéle 2 minuty. */
async function pockejNaDetske(id) {
  const konec = Date.now() + 120000;
  while (Date.now() < konec) {
    const { koncept } = await plany(id);
    if (!koncept || koncept.vety.every((v) => v.detsky_stav)) return;
    await new Promise((hotovo) => setTimeout(hotovo, 1500));
  }
}
