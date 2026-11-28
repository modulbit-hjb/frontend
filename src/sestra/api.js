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
    throw Object.assign(new Error(zprava), { status: r.status, chyby: data.chyby ?? [] });
  }
  return data;
}

const KDO = { kdo: 'sestra' };

/** Pacienti → [{ id, karta_id, jmeno, pokoj, sim_cas, verze_karty, stav_planu, upozorneni, archivovan_at, … }]
 *  archiv = true → archivovaní */
export const seznamPacientu = ({ archiv = false } = {}) => api(`/pacienti${archiv ? '?archiv=1' : ''}`).then((d) => d.pacienti ?? []);

/** Nový párovací kód pro tablet (6 číslic, platí 30 minut, starý kód tím přestane platit).
 *  → { kod, plati_do } */
export const vytvoritKod = (id) => api(`/pacienti/${id}/parovaci-kod`, { metoda: 'POST', telo: KDO });

/** Koncept a schválený plán pacienta → { koncept, schvaleny }, věty mají `zdroje` (id údajů v kartě). */
export const plany = (id) => api(`/pacienti/${id}/plany`);

/** Poslední verze karty pro úpravu → { verze, karta } */
export const nacistKartu = (id) => api(`/pacienti/${id}/karta`);

/** Archivovat: ze seznamu zmizí, tablet se odpojí, data zůstanou. */
export const archivovat = (id) => api(`/pacienti/${id}/archivovat`, { metoda: 'POST', telo: KDO });

/** Obnovit z archivu se všemi verzemi karty. 409 = mezitím vznikl aktivní pacient se stejnou kartou. */
export const obnovit = (id) => api(`/pacienti/${id}/obnovit`, { metoda: 'POST', telo: KDO });

/** Nahraje celou JSON kartu. Karta aktivního pacienta = nová verze, jinak nový pacient (verze 1).
 *  → { pacient_id, karta_id, verze, varovani, prepocet: { vysledek, plan_id } } ; chyba 400 má err.chyby */
export const nahratKartu = (karta) => api('/karty', { metoda: 'POST', telo: karta });

/** FHIR R4 Bundle (např. z NIS). Backend ho převede na kartu a hned ji uloží, odpověď jako u nahratKartu.
 *  varovani „fhir: …“ = výchozí hodnoty, které import doplnil (např. sdeleni) */
export const nahratFhir = (bundle) => api('/karty', { metoda: 'POST', telo: bundle, typ: 'application/fhir+json' });

/** Otevřená upozornění od pacientů („je mi zle“ první) →
 *  [{ id, pacient_id, jmeno, pokoj, typ: 'je_mi_zle'|'zavolat_sestru'|'nerozumi', veta_text, vytvoreno_at }] */
export const otevrenaUpozorneni = () => api('/upozorneni').then((d) => d.upozorneni ?? []);

/** Sestra jde za pacientem → upozornění zmizí sestře i na tabletu. */
export const vyridit = (id) => api(`/upozorneni/${id}/vyridit`, { metoda: 'POST', telo: { vyridil: 'sestra' } });

/** Posune „teď“ pacienta (simulovaný čas). Backend plán přepočítá.
 *  → { sim_cas, prepocet: { vysledek, plan_id } } ; 400 = před tím, než o pacientovi nemocnice ví */
export const posunoutCas = (id, simCas) => api(`/pacienti/${id}/sim-cas`, { metoda: 'PUT', telo: { sim_cas: simCas, kdo: 'sestra' } });

/** Schválí koncept plánu → pacient ho uvidí (i s větami „co se změnilo“). */
export const schvalit = (planId) => api(`/plany/${planId}/schvalit`, { metoda: 'POST', telo: { schvalil: 'sestra' } });

export const doplnit = (pacientId, udaj) => api(`/pacienti/${pacientId}/doplneny`, {metoda:'POST', telo: udaj});
/** Oprava textu věty v konceptu (před odesláním pacientovi). U schváleného plánu vrátí 409. */
export const upravitVetu = (vetaId, text) => api(`/vety/${vetaId}`, { metoda: 'PATCH', telo: { text, kdo: 'sestra' } });
