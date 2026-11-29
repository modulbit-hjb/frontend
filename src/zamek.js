// Zámek tabletu: spárovaný tablet s přístupovým klíčem nebo PINem (#46) se zamkne při každém
// otevření appky (i po obnovení stránky) a po minutě na pozadí. Odemkne se klíčem (Face ID, otisk,
// kód tabletu) nebo PINem; obojí ověří backend (src/api.js odemknout*, src/Zamek.jsx).
// Je to zámek obrazovky u lůžka, ne přihlášení: tablet zůstává spárovaný cookie.
import { useSyncExternalStore } from 'react';

const ZAMKNOUT_PO_MS = 60 * 1000; // appka se zamkne, když byla aspoň minutu na pozadí

// Dřívější zámek jen v zařízení (bez backendu) si pamatoval klíč tady. Už se nepoužívá.
try {
  localStorage.removeItem('planno-zamek');
} catch {
  // nic
}

let stav = { zamceno: false, klic: false, pin: false };
let poOtevreni = true; // první načtení po otevření appky: zabezpečený tablet hned zamknout
const posluchaci = new Set();
const zmen = (zmena) => {
  stav = { ...stav, ...zmena };
  posluchaci.forEach((f) => f());
};

/** { zamceno, klic, pin } – překreslí se po změně. klic/pin = čím jde tablet odemknout. */
export function useZamek() {
  return useSyncExternalStore(
    (f) => {
      posluchaci.add(f);
      return () => posluchaci.delete(f);
    },
    () => stav,
  );
}

/** Podle GET /api/pacient (src/tablet.jsx, po každém načtení). Starší backend bez polí → bez zámku. */
export function nastavZamek(ja) {
  const klic = ja?.passkey === true;
  const pin = ja?.pin === true;
  // Klíč nebo PIN vytvořený teď po spárování appku nezamyká, až další otevření.
  const zamceno = (klic || pin) && (stav.zamceno || poOtevreni);
  poOtevreni = false;
  if (zamceno !== stav.zamceno || klic !== stav.klic || pin !== stav.pin) zmen({ zamceno, klic, pin });
}

/** Tablet už není spárovaný → není co zamykat. */
export function zrusZamek() {
  poOtevreni = false;
  if (stav.zamceno || stav.klic || stav.pin) zmen({ zamceno: false, klic: false, pin: false });
}

/** Backend klíč nebo PIN ověřil. */
export const odemceno = () => zmen({ zamceno: false });

// Návrat z pozadí po delší době → zamknout (v PWA i v prohlížeči).
let skrytoOd = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) skrytoOd = Date.now();
  else if ((stav.klic || stav.pin) && skrytoOd && Date.now() - skrytoOd > ZAMKNOUT_PO_MS) zmen({ zamceno: true });
});
