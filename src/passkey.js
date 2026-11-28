// Přístupový klíč (passkey) tabletu pacienta, issue #46.
// Volby (challenge) dá backend, prohlížeč klíč vytvoří a backend ho ověří a uloží.
// Binární hodnoty jdou po síti jako base64url (stejný tvar jako PublicKeyCredential.toJSON()).
import { klicUloz, klicVolby } from './api.js';

const zB64 = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
  return Uint8Array.from(b, (c) => c.charCodeAt(0)).buffer;
};
const doB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Umí tohle zařízení klíč vytvořit? (Potřebuje HTTPS a prohlížeč s podporou passkey.) */
export function umiKlic() {
  return Boolean(window.isSecureContext && window.PublicKeyCredential && navigator.credentials?.create);
}

/** Vytvoří klíč a nechá ho uložit na backendu. Chyby prohlížeče (NotAllowedError…) i API propustí dál. */
export async function vytvorKlic() {
  const volby = await klicVolby();
  const pk = volby.publicKey ?? volby;
  const k = await navigator.credentials.create({
    publicKey: {
      ...pk,
      challenge: zB64(pk.challenge),
      user: { ...pk.user, id: zB64(pk.user.id) },
      excludeCredentials: pk.excludeCredentials?.map((c) => ({ ...c, id: zB64(c.id) })),
    },
  });
  return klicUloz({
    id: k.id,
    rawId: doB64(k.rawId),
    type: k.type,
    authenticatorAttachment: k.authenticatorAttachment ?? undefined,
    clientExtensionResults: k.getClientExtensionResults?.() ?? {},
    response: {
      clientDataJSON: doB64(k.response.clientDataJSON),
      attestationObject: doB64(k.response.attestationObject),
      transports: k.response.getTransports?.() ?? [],
    },
  });
}
