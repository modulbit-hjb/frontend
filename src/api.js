// Volání backendu. Kontrakt je popsaný v docs/API.md.
// Voláme jen "/api/..." na stejné adrese, kde běží appka (proxy ve vite.config.js),
// takže cookie pacienta je first-party a neřeší se CORS.
//
// VITE_MOCK_API=true → místo serveru běží mock v prohlížeči (src/mock/server.js).
import * as mock from './mock/server.js';

export const USE_MOCK = import.meta.env.VITE_MOCK_API === 'true';

async function request(path, { method = 'GET', body, timeout = 15000 } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin', // session cookie pacienta
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
  } catch (e) {
    if (e.name === 'TimeoutError') throw new Error('timeout');
    throw new Error('offline');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error?.code ?? `http_${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Mock vrací kopii, ať se data v UI chovají stejně jako z JSON odpovědi.
const viaMock = (fn) => async (...args) => {
  const out = await fn(...args);
  return out === undefined ? out : structuredClone(out);
};

// ---------------------------------------------------------------- SESTRA

export const seznamPacientu = USE_MOCK
  ? viaMock(mock.seznamPacientu)
  : ({ archiv = false } = {}) => request(`/api/sestra/pacienti?archiv=${archiv ? 1 : 0}`);

/** Nahraje JSON kartu: nový pacient, nebo nová verze karty stávajícího (podle pacient.id). */
export const nahratKartu = USE_MOCK
  ? viaMock(mock.nahratKartu)
  : (karta) => request('/api/sestra/pacienti', { method: 'POST', body: karta });

export const detailPacienta = USE_MOCK
  ? viaMock(mock.detailPacienta)
  : (id) => request(`/api/sestra/pacienti/${id}`);

export const nastavitCas = USE_MOCK
  ? viaMock(mock.nastavitCas)
  : (id, simCas) => request(`/api/sestra/pacienti/${id}/cas`, { method: 'POST', body: { sim_cas: simCas } });

export const pridatZaznam = USE_MOCK
  ? viaMock(mock.pridatZaznam)
  : (id, zaznam) => request(`/api/sestra/pacienti/${id}/zaznamy`, { method: 'POST', body: zaznam });

export const upravitVetu = USE_MOCK
  ? viaMock(mock.upravitVetu)
  : (vetaId, zmena) => request(`/api/sestra/vety/${vetaId}`, { method: 'PATCH', body: zmena });

export const upravitSchvaleny = USE_MOCK
  ? viaMock(mock.upravitSchvaleny)
  : (id) => request(`/api/sestra/pacienti/${id}/koncept`, { method: 'POST' });

export const schvalit = USE_MOCK
  ? viaMock(mock.schvalit)
  : (planId, { schvalil }) => request(`/api/sestra/plany/${planId}/schvalit`, { method: 'POST', body: { schvalil } });

export const archivovat = USE_MOCK
  ? viaMock(mock.archivovat)
  : (id, archivovat = true) => request(`/api/sestra/pacienti/${id}/archiv`, { method: 'POST', body: { archivovat } });

export const vytvoritKod = USE_MOCK
  ? viaMock(mock.vytvoritKod)
  : (id) => request(`/api/sestra/pacienti/${id}/parovani`, { method: 'POST' });

export const zrusitParovani = USE_MOCK
  ? viaMock(mock.zrusitParovani)
  : (id) => request(`/api/sestra/pacienti/${id}/parovani`, { method: 'DELETE' });

export const seznamUpozorneni = USE_MOCK
  ? viaMock(mock.seznamUpozorneni)
  : () => request('/api/sestra/upozorneni');

export const vyriditUpozorneni = USE_MOCK
  ? viaMock(mock.vyriditUpozorneni)
  : (id, { vyridil }) => request(`/api/sestra/upozorneni/${id}/vyridit`, { method: 'POST', body: { vyridil } });

// ---------------------------------------------------------------- PACIENT (session cookie)

/** Spáruje tablet kódem od sestry. Server nastaví httpOnly cookie se session tokenem. */
export const sparovat = USE_MOCK
  ? viaMock(mock.sparovat)
  : (kod) => request('/api/pacient/parovat', { method: 'POST', body: { kod } });

/** Poslední SCHVÁLENÝ plán + jestli čeká nový na schválení. 401 = tablet není spárovaný. */
export const planPacienta = USE_MOCK
  ? viaMock(mock.planPacientaProTablet)
  : () => request('/api/pacient/plan');

export const reagovat = USE_MOCK
  ? viaMock(mock.reagovat)
  : (vetaId, typ) => request('/api/pacient/reakce', { method: 'POST', body: { veta_id: vetaId, typ } });

/** typ: 'je_mi_zle' | 'zavolat_sestru' */
export const upozornit = USE_MOCK
  ? viaMock(mock.upozornit)
  : (typ, vetaId = null) => request('/api/pacient/upozorneni', { method: 'POST', body: { typ, veta_id: vetaId } });

// ---------------------------------------------------------------- jen mock / demo

export const nahratUkazky = USE_MOCK ? mock.nahratUkazky : null;
export const smazatVse = USE_MOCK ? mock.smazatVse : null;
export const odhlasitTablet = USE_MOCK ? mock.odhlasitTablet : null;
