// Zámek tabletu: odemčení systémem (Face ID, Touch ID, otisk prstu, obličej nebo kód zařízení).
//
// Jak to funguje: dřív se zámek zapínal v Nastavení a v zařízení se přitom vytvořil passkey
// (WebAuthn, platformní ověřovač). Přepínač zmizel s povinným přístupovým klíčem po spárování
// (#46), nový zámek tedy zapnout nejde. Tablet, který ho má zapnutý, ho dál odemyká: appka si
// řekne systému o podpis tímhle klíčem s povinným ověřením uživatele (userVerification:
// 'required'); systém ukáže Face ID / otisk / kód a podpis vrátí, jen když ověření prošlo.
// Ověřuje se jen v zařízení (bez backendu): je to zámek obrazovky, ne přihlášení.
// Nový kód od sestry zámek vypne (src/Zamek.jsx).
//
// iOS pustí ověření jen po klepnutí, proto se get volá přímo z kliknutí, bez čekání na cokoli předtím.
import { useSyncExternalStore } from 'react';

const KEY = 'planno-zamek';
const ZAMKNOUT_PO_MS = 60 * 1000; // appka se zamkne, když byla aspoň minutu na pozadí

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const nahodne = (n) => crypto.getRandomValues(new Uint8Array(n));

function nactiId() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

// Po startu appky je zapnutý zámek vždy zamčený.
let stav = { zapnuto: !!nactiId(), zamceno: !!nactiId() };
const posluchaci = new Set();
const zmen = (zmena) => {
  stav = { ...stav, ...zmena };
  posluchaci.forEach((f) => f());
};

/** { zapnuto, zamceno } – překreslí se po změně. */
export function useZamek() {
  return useSyncExternalStore(
    (f) => {
      posluchaci.add(f);
      return () => posluchaci.delete(f);
    },
    () => stav,
  );
}

// Návrat z pozadí po delší době → zamknout (v PWA i v prohlížeči).
let skrytoOd = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) skrytoOd = Date.now();
  else if (stav.zapnuto && skrytoOd && Date.now() - skrytoOd > ZAMKNOUT_PO_MS) zmen({ zamceno: true });
});

/** Ověří uživatele systémem. Projde jen podpis naším klíčem s příznakem „uživatel ověřen“. Volat přímo z klepnutí. */
async function overit() {
  const id = nactiId();
  if (!id) return;
  const challenge = nahodne(32);
  const a = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [{ type: 'public-key', id: zB64(id), transports: ['internal'] }],
      userVerification: 'required',
      hints: ['client-device'],
      timeout: 60000,
    },
  });
  const klient = JSON.parse(new TextDecoder().decode(a.response.clientDataJSON));
  const priznaky = new Uint8Array(a.response.authenticatorData)[32]; // za 32 B hashe rpId
  const uzivatelOveren = (priznaky & 0x04) !== 0; // UV
  if (b64(a.rawId) !== id || klient.type !== 'webauthn.get' || klient.challenge !== b64(challenge) || !uzivatelOveren) {
    throw new Error('ověření neprošlo');
  }
}

/** Odemkne appku po ověření systémem. */
export async function odemknout() {
  await overit();
  zmen({ zamceno: false });
}

/** Vypne zámek (klíč v zařízení zůstane, appka ho jen přestane chtít). */
export function vypnoutZamek() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nic
  }
  zmen({ zapnuto: false, zamceno: false });
}
