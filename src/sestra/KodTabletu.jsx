// Párovací kód pro tablet pacienta: 6 číslic, platí 30 minut (backend), jde vygenerovat znovu.
// Pacient ho zadá při prvním otevření aplikace.
import { useEffect, useState } from 'react';
import { vytvoritKod } from './api.js';
import { Hodiny } from './Nacitani.jsx';

const hodiny = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', hour: 'numeric', minute: '2-digit' });

/** Zbývající čas „29:41“, nebo null když kód vypršel. */
function zbyva(platiDo, ted) {
  const ms = Date.parse(platiDo) - ted;
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function KodTabletu({ pacient }) {
  const [kod, setKod] = useState(null); // { kod, plati_do }
  const [chyba, setChyba] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ted, setTed] = useState(Date.now());

  async function novy() {
    setBusy(true);
    setChyba(null);
    try {
      setKod(await vytvoritKod(pacient.id));
    } catch (e) {
      setChyba(e.message);
    } finally {
      setBusy(false);
    }
  }

  // Kód se vytvoří hned po otevření.
  useEffect(() => {
    novy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pacient.id]);

  useEffect(() => {
    const id = setInterval(() => setTed(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const zbyvaText = kod && zbyva(kod.plati_do, ted);

  return (
    <div className="s-kod">
      <p className="s-kod-kdo">
        Kód pro tablet: <strong>{pacient.jmeno}</strong>
      </p>
      {chyba && (
        <div className="s-box chyba" role="alert">
          Kód se nepodařilo vytvořit: {chyba}
        </div>
      )}
      {kod && (
        <>
          <p className={`s-kod-cislo ${zbyvaText ? '' : 'propadly'}`} aria-label={`Kód ${kod.kod.split('').join(' ')}`}>
            {kod.kod.slice(0, 3)} {kod.kod.slice(3)}
          </p>
          <p className="s-pozn" aria-live="polite">
            {zbyvaText ? (
              <>
                Platí do {hodiny.format(new Date(kod.plati_do))} (ještě {zbyvaText}), jen jednou.
              </>
            ) : (
              <strong>Kód vypršel. Vygenerujte nový.</strong>
            )}
          </p>
          <p className="s-pozn">Pacient ho zadá na tabletu při prvním otevření aplikace.</p>
        </>
      )}
      <button type="button" className="s-btn" onClick={novy} disabled={busy}>
        {busy ? <><Hodiny /> Generuji…</> : 'Vygenerovat nový kód'}
      </button>
    </div>
  );
}
