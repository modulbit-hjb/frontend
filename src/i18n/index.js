// Překlady appky – vlastní malý modul bez knihovny (stejně jako PillGaze).
//
// Texty jsou v cs.js / en.js / uk.js pod stejnými klíči, např. 'menu.leky'.
// Použití:  import { t } from '../i18n/index.js';   <h2>{t('menu.leky')}</h2>
//           t('hlavicka.pokoj', { cislo: 9 })  →  "pokoj 9"
//
// Zatím je přeložená jen čeština. Když text v jazyce chybí, použije se čeština.
// Data pacienta (src/pacient.js) se nepřekládají – přijdou z karty / backendu.
import { useSyncExternalStore } from 'react';
import cs from './cs.js';
import en from './en.js';
import uk from './uk.js';

/** Nabízené jazyky. name = název v tom jazyce (aby ho každý poznal). hotovo = je přeložený. */
export const LANGUAGES = [
  { key: 'cs', name: 'Čeština', locale: 'cs-CZ', hotovo: true },
  { key: 'en', name: 'English', locale: 'en-GB', hotovo: false },
  { key: 'uk', name: 'Українська', locale: 'uk-UA', hotovo: false },
];

const DICTS = { cs, en, uk };
const DEFAULT_LANG = 'cs';
const LANG_KEY = 'planno-lang';

function nacti() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (LANGUAGES.some((l) => l.key === saved && l.hotovo)) return saved;
  } catch {
    // bez localStorage zůstane výchozí jazyk
  }
  return DEFAULT_LANG;
}

let current = nacti();
const listeners = new Set();

export const getLang = () => current;

/** Kód pro prohlížeč (datum, čtení nahlas), např. 'cs-CZ'. */
export const localeOf = (lang = current) => LANGUAGES.find((l) => l.key === lang)?.locale ?? 'cs-CZ';

/** Zapíše jazyk do <html lang> a titulku. Volá se při startu a po změně. */
export function applyLang() {
  document.documentElement.lang = current;
  document.title = t('meta.title');
}

/** Přepne jazyk (jen přeložený), uloží ho a překreslí appku. */
export function setLang(lang) {
  if (!LANGUAGES.some((l) => l.key === lang && l.hotovo) || lang === current) return;
  current = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // jazyk pak platí jen do zavření
  }
  applyLang();
  listeners.forEach((fn) => fn());
}

/** Hook: aktuální jazyk; komponenta se po změně překreslí. */
export function useLang() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getLang,
  );
}

/** Text v aktuálním jazyce, {proměnné} se dosadí z params. */
export function t(key, params) {
  let value = DICTS[current]?.[key] ?? DICTS[DEFAULT_LANG][key];
  if (value === undefined) {
    if (import.meta.env.DEV) console.warn(`[i18n] chybí text: ${key}`);
    return key;
  }
  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (m, name) => (params[name] ?? m).toString());
}
