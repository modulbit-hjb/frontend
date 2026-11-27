// Volání backendu pro sestru (popis v ../backend/API.md). Voláme relativní /api,
// při vývoji to Vite přepošle na backend (vite.config.js), na serveru nginx.

async function api(cesta, { metoda = 'GET', telo } = {}) {
  let r;
  try {
    r = await fetch('/api' + cesta, {
      method: metoda,
      headers: telo ? { 'Content-Type': 'application/json' } : undefined,
      body: telo ? JSON.stringify(telo) : undefined,
    });
  } catch {
    throw Object.assign(new Error('Server neodpovídá.'), { status: 0 });
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    // 5xx bez odpovědi backendu = proxy se k němu nedostala (backend neběží).
    const zprava = data.error || (r.status >= 500 ? 'Server neodpovídá.' : r.statusText);
    throw Object.assign(new Error(zprava), { status: r.status, chyby: data.chyby ?? [] });
  }
  return data;
}

/** Aktivní pacienti, s archiv=true archivovaní
 *  → [{ id, karta_id, jmeno, pokoj, sim_cas, verze_karty, stav_planu, upozorneni, archivovan_at, … }] */
export const seznamPacientu = (archiv = false) =>
  api('/pacienti' + (archiv ? '?archiv=1' : '')).then((d) => d.pacienti ?? []);

/** Archivace zruší i párování tabletu a nepoužité kódy. Už archivovaný → 409. */
export const archivovat = (id) => api(`/pacienti/${id}/archivovat`, { metoda: 'POST', telo: {} });

/** Vrátí pacienta mezi aktivní. Tablet zůstane odpárovaný. */
export const obnovit = (id) => api(`/pacienti/${id}/obnovit`, { metoda: 'POST', telo: {} });

/** Nahraje celou JSON kartu. Nový karta_id založí pacienta, existující přidá verzi.
 *  → { pacient_id, karta_id, verze, varovani, prepocet } ; chyba 400 má err.chyby */
export const nahratKartu = (karta) => api('/karty', { metoda: 'POST', telo: karta });
