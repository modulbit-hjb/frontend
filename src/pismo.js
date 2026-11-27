// Velikost písma (Normální / Velké / Extra velké), uložená v tabletu.
// Zapisuje se na <html data-font="…">, CSS podle toho zvětší celou appku.
export const FONT_SIZES = ['normal', 'large', 'xlarge'];
const KEY = 'planno-font';

export function loadFontSize() {
  try {
    const saved = localStorage.getItem(KEY);
    return FONT_SIZES.includes(saved) ? saved : 'normal';
  } catch {
    return 'normal';
  }
}

export function applyFontSize(key) {
  document.documentElement.dataset.font = key;
  try {
    localStorage.setItem(KEY, key);
  } catch {
    // velikost pak platí jen do zavření
  }
}
