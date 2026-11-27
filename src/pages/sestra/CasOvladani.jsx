// Ovládání simulovaného času: posuvník, krokování po událostech v kartě, přesný čas.
// Simulovaný čas se ukládá na serveru u pacienta → tablet pacienta ho hned dožene.
import { useEffect, useRef, useState } from 'react';
import { dateTimeText, fromLocalInput, ms, toLocalInput } from '../../lib/time.js';
import Icon from '../../components/Icon.jsx';

const KROK = 5 * 60 * 1000;

export default function CasOvladani({ simCas, body, onChange, busy }) {
  const now = ms(simCas);
  const casy = body.map(ms).filter((x) => x !== null);
  const min = Math.min(now, ...casy);
  const max = Math.max(now, ...casy);
  const [local, setLocal] = useState(now);
  const timer = useRef(null);

  useEffect(() => setLocal(now), [now]);

  const commit = (t) => {
    clearTimeout(timer.current);
    if (t !== now) onChange(new Date(t).toISOString());
  };

  const predchozi = [...casy].reverse().find((t) => t < now);
  const dalsi = casy.find((t) => t > now);

  return (
    <div className="cas" aria-busy={busy}>
      <div className="cas-radek">
        <button type="button" className="btn btn-secondary" disabled={predchozi === undefined || busy} onClick={() => commit(predchozi)}>
          <Icon name="zpet" /> Předchozí událost
        </button>
        <output className="cas-ted" aria-live="polite">
          <Icon name="hodiny" />
          {dateTimeText(new Date(local).toISOString())}
        </output>
        <button type="button" className="btn btn-secondary" disabled={dalsi === undefined || busy} onClick={() => commit(dalsi)}>
          Další událost <Icon name="dal" />
        </button>
      </div>
      <input
        type="range"
        className="cas-slider"
        min={min}
        max={max}
        step={KROK}
        value={local}
        aria-label="Simulovaný čas"
        onChange={(e) => {
          const t = Number(e.target.value);
          setLocal(t);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => commit(t), 450);
        }}
      />
      <div className="cas-znacky" aria-hidden="true">
        {casy.map((t) => (
          <span key={t} style={{ left: `${((t - min) / (max - min || 1)) * 100}%` }} />
        ))}
      </div>
      <label className="cas-presne">
        Přesný čas
        <input
          type="datetime-local"
          value={toLocalInput(new Date(local).toISOString())}
          onChange={(e) => {
            const iso = fromLocalInput(e.target.value);
            if (iso) commit(ms(iso));
          }}
        />
      </label>
    </div>
  );
}
