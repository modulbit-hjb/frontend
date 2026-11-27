// Nastavení pacienta: velikost textu a rychlost hlasu. Ukládá se jen v tomto tabletu.
import { useSyncExternalStore } from 'react';

const KEY = 'planno-nastaveni';

export const FONT_SIZES = [
  { key: 'normal', label: 'Velké' },
  { key: 'large', label: 'Větší' },
  { key: 'xlarge', label: 'Největší' },
];

export const VOICE_RATES = [
  { key: 0.7, label: 'Pomalu' },
  { key: 0.85, label: 'Klidně' },
  { key: 1, label: 'Normálně' },
];

const DEFAULTS = { font: 'normal', rate: 0.85 };

function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

let state = load();
const listeners = new Set();

/** Zapíše velikost písma na <html data-font="…">, podle toho CSS zvětší celou appku. */
export function applySettings() {
  document.documentElement.dataset.font = state.font;
}

export function getSettings() {
  return state;
}

export function setSetting(key, value) {
  state = { ...state, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // localStorage nemusí jít (anonymní okno) – nastavení pak platí do zavření.
  }
  applySettings();
  listeners.forEach((fn) => fn());
}

/** React hook: aktuální nastavení, překreslí se po změně. */
export function useSettings() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
}
