// Čtení nahlas přes Web Speech API (speechSynthesis), česky.
// Převzato z PillGaze a zjednodušeno. Prohlížeče se liší, proto:
//   - hlasy se načítají až po chvíli (událost 'voiceschanged') → hlas hledáme až při čtení,
//   - Chrome uřízne dlouhé čtení po ~15 s → text čteme po větách,
//   - iOS Safari čte jen když speak() zavoláme přímo v kliknutí → nic nečekáme,
//   - Android občas nepošle 'end' → hlídáme konec i sami,
//   - zastavení posílá chybu 'interrupted'/'canceled' → to není chyba.
import { getSettings } from './settings.js';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

export const canSpeak = Boolean(synth) && typeof window.SpeechSynthesisUtterance === 'function';

let voices = [];
function loadVoices() {
  try {
    voices = synth.getVoices() || [];
  } catch {
    voices = [];
  }
}
if (canSpeak) {
  loadVoices();
  if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices);
  window.addEventListener('pagehide', () => stopSpeaking());
}

function pickVoice() {
  if (!voices.length) loadVoices();
  let best = null;
  let bestScore = 0;
  for (const v of voices) {
    const l = String(v.lang).replace('_', '-').toLowerCase();
    let score = l === 'cs-cz' ? 4 : l.startsWith('cs') ? 3 : 0;
    if (!score) continue;
    if (v.localService) score += 1;
    if (score > bestScore) {
      best = v;
      bestScore = score;
    }
  }
  return best;
}

/** Je v zařízení český hlas? true / false / null (seznam hlasů ještě nemáme). */
export function hasCzechVoice() {
  if (!canSpeak) return false;
  if (!voices.length) loadVoices();
  if (!voices.length) return null;
  return Boolean(pickVoice());
}

/** Rozdělí text na věty (tečku za číslicí, např. „24. 11.“, nebereme jako konec věty). */
export function splitSentences(text) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  const out = [];
  let start = 0;
  for (let i = 0; i < clean.length - 1; i++) {
    const ch = clean[i];
    if (clean[i + 1] !== ' ' || !'.!?'.includes(ch)) continue;
    if (ch === '.' && /\d/.test(clean[i - 1] || '')) continue;
    out.push(clean.slice(start, i + 1));
    start = i + 2;
  }
  if (start < clean.length) out.push(clean.slice(start));
  return out.filter(Boolean);
}

// Hlas čte čas „7:30“ jako „sedm třicet“, což je v pořádku. Zkratky rozepíšeme.
function forSpeech(text) {
  return text.replace(/\bmg\b/g, 'miligramů').replace(/\bml\b/g, 'mililitrů').replace(/\bCT\b/g, 'cé té');
}

let current = null; // { cancelled: boolean } – běžící čtení

export function stopSpeaking() {
  if (current) current.cancelled = true;
  current = null;
  try {
    synth?.cancel();
  } catch {
    /* nic */
  }
}

/**
 * Přečte text nahlas. Předchozí čtení zastaví.
 * @param {string|string[]} text – text nebo seznam vět
 * @param {{ rate?: number, onEnd?: () => void, onError?: () => void }} options
 * @returns {() => void} funkce, která čtení zastaví
 */
export function speak(text, { rate, onEnd, onError } = {}) {
  stopSpeaking();
  if (!canSpeak) {
    onError?.();
    return () => {};
  }
  const job = { cancelled: false };
  current = job;
  const chunks = (Array.isArray(text) ? text : [text]).flatMap(splitSentences);
  const voice = pickVoice();
  const speed = rate ?? getSettings().rate;
  let i = 0;

  const finish = (fn) => {
    if (current === job) current = null;
    fn?.();
  };

  const next = () => {
    if (job.cancelled) return;
    if (i >= chunks.length) return finish(onEnd);
    const u = new SpeechSynthesisUtterance(forSpeech(chunks[i++]));
    u.lang = 'cs-CZ';
    if (voice) u.voice = voice;
    u.rate = speed;
    // Android někdy nepošle 'end' → po rozumné době pokračujeme sami.
    const watchdog = setTimeout(next, Math.max(4000, (u.text.length * 120) / speed));
    u.onend = () => {
      clearTimeout(watchdog);
      next();
    };
    u.onerror = (e) => {
      clearTimeout(watchdog);
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      finish(onError);
    };
    synth.speak(u);
  };
  next();

  return () => {
    if (current === job) stopSpeaking();
    else job.cancelled = true;
  };
}
