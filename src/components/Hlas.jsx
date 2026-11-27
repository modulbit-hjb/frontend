// Přehrání hlasem: „Přečíst“ (znovu = klepnout znovu) a „Pomaleji“.
// V celé appce čte vždy jen jedno tlačítko – nové čtení zastaví předchozí.
import { useEffect, useRef, useState } from 'react';
import { canSpeak, speak, stopSpeaking } from '../lib/speech.js';
import { getSettings } from '../lib/settings.js';
import Icon from './Icon.jsx';

/**
 * @param {string|string[]} text – co přečíst (věty)
 * @param {string} label – popisek hlavního tlačítka
 * @param {boolean} small – menší varianta do karty
 */
export default function Hlas({ text, label = 'Přečíst nahlas', small = false }) {
  const [playing, setPlaying] = useState(null); // null | 'normal' | 'slow'
  const [failed, setFailed] = useState(false);
  const stopRef = useRef(null);

  useEffect(() => () => stopRef.current?.(), []);

  if (!canSpeak) return small ? null : <p className="hint">Tento prohlížeč neumí číst nahlas.</p>;

  function play(mode, e) {
    e?.stopPropagation();
    if (playing === mode) {
      stopSpeaking();
      setPlaying(null);
      return;
    }
    setFailed(false);
    setPlaying(mode);
    const base = getSettings().rate;
    // speak() hned v kliknutí – jinak iOS Safari nic nepřečte.
    stopRef.current = speak(text, {
      rate: mode === 'slow' ? Math.max(0.5, base - 0.25) : base,
      onEnd: () => setPlaying(null),
      onError: () => {
        setPlaying(null);
        setFailed(true);
      },
    });
  }

  return (
    <div className={`hlas ${small ? 'hlas-small' : ''}`} onClick={(e) => e.stopPropagation()}>
      <button type="button" className="btn btn-voice" onClick={(e) => play('normal', e)} aria-pressed={playing === 'normal'}>
        <Icon name={playing === 'normal' ? 'zastavit' : 'zvuk'} />
        <span>{playing === 'normal' ? 'Zastavit' : label}</span>
      </button>
      <button type="button" className="btn btn-voice btn-voice-slow" onClick={(e) => play('slow', e)} aria-pressed={playing === 'slow'}>
        <Icon name={playing === 'slow' ? 'zastavit' : 'pomalu'} />
        <span>{playing === 'slow' ? 'Zastavit' : 'Pomaleji'}</span>
      </button>
      {failed && (
        <p className="hint" role="status">
          Nahlas to teď nejde. Zkontrolujte zvuk tabletu.
        </p>
      )}
    </div>
  );
}
