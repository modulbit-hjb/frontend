// Párování tabletu: QR kód + 6místný kód (platí 10 minut a jen jednou), zrušení párování.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { vytvoritKod, zrusitParovani } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { timeText } from '../../lib/time.js';

export default function Parovani({ pacient, parovani, onChange }) {
  const [qr, setQr] = useState(null);
  const [busy, setBusy] = useState(false);
  const kod = parovani?.kod;
  const url = kod ? `${location.origin}/pacient?kod=${kod}` : null;

  useEffect(() => {
    if (!url) return setQr(null);
    QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: '#14123F', light: '#FFFFFF' } }).then(setQr);
  }, [url]);

  async function novyKod() {
    setBusy(true);
    await vytvoritKod(pacient.id);
    setBusy(false);
    onChange();
  }

  async function zrusit() {
    if (!confirm(`Odebrat tablet pacientovi ${pacient.jmeno}? Tablet přestane plán zobrazovat.`)) return;
    await zrusitParovani(pacient.id);
    onChange();
  }

  return (
    <div className="panel-obsah">
      <p>
        Tablet:{' '}
        {pacient.sparovano ? (
          <span className="stitek tone-info">
            <Icon name="tablet" size={18} /> spárovaný
          </span>
        ) : (
          <span className="stitek tone-neutral">nespárovaný</span>
        )}
      </p>

      {kod ? (
        <div className="parovani">
          {qr && <img src={qr} alt={`QR kód pro spárování tabletu, kód ${kod}`} width="200" height="200" />}
          <p className="parovani-kod" aria-label={`Kód ${kod.split('').join(' ')}`}>
            {kod.slice(0, 3)} {kod.slice(3)}
          </p>
          <p className="hint">
            Pacient otevře na tabletu <strong>/pacient</strong> a naskenuje QR, nebo kód opíše. Platí do {timeText(parovani.plati_do)}, jen jednou.
          </p>
        </div>
      ) : (
        <button type="button" className="btn btn-primary" onClick={novyKod} disabled={busy}>
          <Icon name="tablet" /> {pacient.sparovano ? 'Spárovat další tablet' : 'Spárovat tablet'}
        </button>
      )}

      {pacient.sparovano && (
        <button type="button" className="btn btn-danger-text" onClick={zrusit}>
          Zrušit párování (odebrat tablet)
        </button>
      )}
    </div>
  );
}
