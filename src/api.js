// Volání backendu z tabletu pacienta (../backend/FRONTEND.md, API.md).
// Session je v httpOnly cookie, kterou nastaví párování; fetch na stejnou adresu ji posílá sám.

/** Tablet není spárovaný (401) – ukázat zadání kódu. */
export class Nesparovano extends Error {}

async function api(cesta, { metoda = 'GET', telo } = {}) {
  let r;
  try {
    r = await fetch('/api' + cesta, {
      method: metoda,
      headers: telo ? { 'Content-Type': 'application/json' } : undefined,
      body: telo ? JSON.stringify(telo) : undefined,
    });
  } catch {
    throw Object.assign(new Error('offline'), { status: 0 });
  }
  if (r.status === 401) throw new Nesparovano();
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || r.statusText), { status: r.status });
  return data;
}

/** Kdo jsem → { jmeno, pokoj, sim_cas }. Nespárovaný tablet → Nesparovano. */
export const ja = () => api('/pacient');

/** Spáruje tablet kódem od sestry → { jmeno, pokoj, sim_cas }. 400 = špatný / prošlý kód, 429 = moc pokusů. */
export const sparuj = (kod) => api('/pacient/parovani', { metoda: 'POST', telo: { kod } });

/** Poslední schválený plán → { meni_se, upozorneni?, schvaleno_at, sim_cas, dalsi, vety: [...] } */
export const plan = () => api('/pacient/plan');

/** Odškrtnout / zrušit odškrtnutí léku (jen věty s vzato !== null). */
export const vzato = (vetaId, hodnota) => api(`/pacient/vety/${vetaId}/vzato`, { metoda: 'PUT', telo: { vzato: hodnota } });

/** „Je mi špatně“ / „Zavolat sestru“ (volitelně k větě) → { upozorneni: { id, … }, novy } */
export const upozorni = (typ, vetaId) => api('/pacient/upozorneni', { metoda: 'POST', telo: vetaId ? { typ, veta_id: vetaId } : { typ } });

/** Rozumím / Nerozumím u věty plánu → { typ, pokus, jednodussi, nabidnout_sestru }.
 *  409 = plán se mezitím změnil (načíst znovu). */
export const reaguj = (vetaId, typ) => api(`/pacient/vety/${vetaId}/reakce`, { metoda: 'POST', telo: { typ } });

/** Otevřená upozornění pacienta (po obnovení stránky dál ukázat „Sestra o vás ví“). */
export const mojeUpozorneni = () => api('/pacient/upozorneni').then((d) => d.upozorneni ?? []);

/** Odvolat „Je mi špatně“ (uklikl se). 409 = sestra ho už vyřídila. */
export const odvolat = (id) => api(`/pacient/upozorneni/${id}/odvolat`, { metoda: 'POST' });
