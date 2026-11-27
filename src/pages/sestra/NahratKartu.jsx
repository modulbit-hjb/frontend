// Nahrání JSON karty. Nový pacient se založí, u stávajícího (stejné pacient.id)
// vznikne nová verze karty a stará zůstane v historii (např. pacientka 005).
import { useRef, useState } from 'react';
import { nahratKartu } from '../../api.js';
import Icon from '../../components/Icon.jsx';

export default function NahratKartu({ onDone, label = 'Nahrát kartu (JSON)', className = 'btn btn-primary' }) {
  const input = useRef(null);
  const [zprava, setZprava] = useState(null);

  async function vybrano(e) {
    const files = [...e.target.files];
    e.target.value = '';
    const vysledky = [];
    for (const f of files) {
      try {
        const karta = JSON.parse(await f.text());
        const r = await nahratKartu(karta);
        vysledky.push(`${karta.pacient?.jmeno ?? f.name}: ${r.novy ? 'nový pacient' : `nová verze karty v${r.verze}`}`);
      } catch (err) {
        vysledky.push(`${f.name}: nejde nahrát (${err.message === 'invalid_card' ? 'není to karta pacienta' : err.message})`);
      }
    }
    setZprava(vysledky.join(' · '));
    onDone?.();
  }

  return (
    <div className="nahrat">
      <button type="button" className={className} onClick={() => input.current.click()}>
        <Icon name="nahrat" /> {label}
      </button>
      <input ref={input} type="file" accept="application/json,.json" multiple hidden onChange={vybrano} />
      {zprava && (
        <p className="hint" role="status">
          {zprava}
        </p>
      )}
    </div>
  );
}
