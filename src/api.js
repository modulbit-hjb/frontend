// Volání backendu z tabletu pacienta (../backend/FRONTEND.md, API.md).
// Session je v httpOnly cookie, kterou nastaví párování; fetch na stejnou adresu ji posílá sám.

/** Tablet není spárovaný (401) – ukázat zadání kódu. */
export class Nesparovano extends Error {}

/** Spárovaný, ale ještě bez klíče i PINu (403 „passkey required“) – ukázat vytvoření klíče. */
export class BezKlice extends Error {}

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
  const data = await r.json().catch(() => ({}));
  // zablokovano: 5× špatný PIN při odemykání, backend tablet odpároval
  if (r.status === 401) throw Object.assign(new Nesparovano(), { zablokovano: data.error === 'too many wrong PINs' });
  if (r.status === 403 && data.error === 'passkey required') throw new BezKlice();
  if (!r.ok) throw Object.assign(new Error(data.error || r.statusText), { status: r.status, data });
  return data;
}

/** Kdo jsem → { jmeno, pokoj, sim_cas, passkey, pin }. Nespárovaný tablet → Nesparovano.
 *  passkey: false a zároveň bez pin = tablet ještě nemá klíč ani PIN, plán se neukáže (issue #46). */
export const ja = () => api('/pacient');

/** Spáruje tablet kódem od sestry → totéž co ja(). 400 = špatný / prošlý kód, 429 = moc pokusů. */
export const sparuj = (kod) => api('/pacient/parovani', { metoda: 'POST', telo: { kod } });

/** Volby pro vytvoření přístupového klíče → { publicKey: { challenge, rp, user, … } } (base64url). */
export const klicVolby = () => api('/pacient/passkey/volby', { metoda: 'POST' });

/** Uložit vytvořený klíč (backend ho ověří) → { passkey: true }. 400 = ověření selhalo. */
export const klicUloz = (klic) => api('/pacient/passkey', { metoda: 'POST', telo: klic });

/** PIN místo klíče (4 číslice, backend uloží jen hash) → { pin: true }. 400 = neplatný PIN. */
export const nastavPin = (pin) => api('/pacient/pin', { metoda: 'POST', telo: { pin } });

/** Odemknutí zamčeného tabletu klíčem: volby pro navigator.credentials.get() → { publicKey: {...} }. */
export const odemknoutVolby = () => api('/pacient/odemknout/volby', { metoda: 'POST' });

/** Podpis klíčem (PublicKeyCredential.toJSON()) → { odemceno: true }. 400 = ověření neprošlo. */
export const odemknoutKlic = (podpis) => api('/pacient/odemknout/klic', { metoda: 'POST', telo: podpis });

/** Odemknutí PINem → { odemceno: true }. 400 se `data.zbyva` = špatný PIN,
 *  Nesparovano se `zablokovano` = 5× špatně, tablet je odpárovaný. */
export const odemknoutPin = (pin) => api('/pacient/odemknout/pin', { metoda: 'POST', telo: { pin } });

/** Poslední schválený plán → { meni_se, upozorneni?, schvaleno_at, sim_cas, dalsi, vety: [...] } */
export const plan = () => api('/pacient/plan');


/** „Je mi špatně“ / „Zavolat sestru“ (volitelně k větě) → { upozorneni: { id, … }, novy } */
export const upozorni = (typ, vetaId) => api('/pacient/upozorneni', { metoda: 'POST', telo: vetaId ? { typ, veta_id: vetaId } : { typ } });

/** Rozumím / Nerozumím u věty plánu → { typ, pokus, jednodussi, nabidnout_sestru }.
 *  409 = plán se mezitím změnil (načíst znovu). */
export const reaguj = (vetaId, typ) => api(`/pacient/vety/${vetaId}/reakce`, { metoda: 'POST', telo: { typ } });

/** „Zeptejte se“: otázka vlastními slovy → { odpoved: 'veta' | 'spatne' | 'nevim', vety: [věty plánu] }.
 *  Věty jsou ze schváleného plánu (IRIS Vector Search), nic nového. 503 = bez IRIS (ja.otazky false). */
export const zeptejSe = (dotaz) => api('/pacient/otazka', { metoda: 'POST', telo: { dotaz } });

/** Otevřená upozornění pacienta (po obnovení stránky dál ukázat „Sestra o vás ví“). */
export const mojeUpozorneni = () => api('/pacient/upozorneni').then((d) => d.upozorneni ?? []);

/** Odvolat „Je mi špatně“ (uklikl se). 409 = sestra ho už vyřídila. */
export const odvolat = (id) => api(`/pacient/upozorneni/${id}/odvolat`, { metoda: 'POST' });
