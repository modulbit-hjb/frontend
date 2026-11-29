// Párovací kód pro tablet pacienta: 6 číslic, platí 30 minut (backend), jde vygenerovat znovu.
// Sestra ukáže QR kód s adresou /?kod=…, tablet ho naskenuje a spáruje se sám. Jinak pacient kód zadá ručně.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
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
  const [qr, setQr] = useState(null); // QR kód jako data:URL s SVG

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

  // Adresa tabletu s kódem. Tablet ho z adresy přečte (src/tablet.jsx) a spáruje se.
  const adresa = kod ? `${location.origin}/?kod=${kod.kod}` : null;
  useEffect(() => {
    setQr(null);
    if (!adresa) return;
    let platne = true;
    QRCode.toString(adresa, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
      .then((svg) => platne && setQr(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`))
      .catch(() => {}); // bez QR zůstane číselný kód
    return () => { platne = false; };
  }, [adresa]);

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
          {qr && zbyvaText && (
            <img className="s-kod-qr" src={qr} alt="QR kód pro spárování tabletu" width="240" height="240" />
          )}
          <p className="s-pozn" aria-live="polite">
            {zbyvaText ? (
              <>
                Platí do {hodiny.format(new Date(kod.plati_do))} (ještě {zbyvaText}), jen jednou.
              </>
            ) : (
              <strong>Kód vypršel. Vygenerujte nový.</strong>
            )}
          </p>
          <p className="s-pozn">Naskenujte QR kód tabletem, nebo kód zadejte ručně.</p>
        </>
      )}
      <button type="button" className="s-btn" onClick={novy} disabled={busy}>
        {busy ? <><Hodiny /> Generuji…</> : 'Vygenerovat nový kód'}
      </button>
    </div>
  );
}
