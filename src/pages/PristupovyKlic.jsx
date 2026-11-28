// Povinný přístupový klíč (passkey) hned po spárování, issue #46.
// Obrazovka se ukáže hned po zadání kódu / QR a sama spustí vytvoření klíče.
// Dokud klíč není, pacient se na plán nedostane: zrušení nebo chyba → vysvětlení a „Zkusit znovu“,
// zařízení bez podpory → „Zavolejte prosím sestru“, po 3 nepovedených pokusech totéž pod „Zkusit znovu“
// (Chrome z důvodu soukromí hlásí i „tohle zařízení to neumí“ jako obyčejné zrušení).
import { useEffect, useRef, useState } from 'react';
import { Nesparovano } from '../api.js';
import { umiKlic, vytvorKlic } from '../passkey.js';
import { t } from '../i18n/index.js';

/** Chyba při vytváření → co pacientovi říct. */
function druh(e) {
  if (e?.name === 'NotAllowedError' || e?.name === 'AbortError') return 'zruseno'; // pacient zrušil / vypršel čas
  if (e?.name === 'NotSupportedError' || e?.name === 'SecurityError') return 'neumi';
  if (e?.status === 0) return 'offline';
  return 'chyba'; // backend klíč neověřil nebo jiná chyba prohlížeče
}

export default function PristupovyKlic({ onHotovo }) {
  // null = čeká se na tablet, 'zruseno' | 'chyba' | 'offline' = jde zkusit znovu, 'neumi' = jen sestra
  const [stav, setStav] = useState(() => (umiKlic() ? null : 'neumi'));
  const [busy, setBusy] = useState(false);
  const [nezdaru, setNezdaru] = useState(0); // po 3 nepovedených pokusech nabídnout sestru
  const spusteno = useRef(false);

  async function vytvorit() {
    setBusy(true);
    setStav(null);
    try {
      await vytvorKlic();
      await onHotovo(); // tablet si znovu načte stav → plán dne (tahle obrazovka zmizí)
    } catch (e) {
      if (e instanceof Nesparovano) await onHotovo(); // sestra mezitím párování zrušila → zpět na kód
      else {
        setStav(druh(e));
        setNezdaru((n) => n + 1);
      }
    }
    setBusy(false);
  }

  // Hned po zobrazení spustit vytvoření (bod 3 v issue). Ref kvůli dvojímu efektu v StrictMode.
  useEffect(() => {
    if (spusteno.current || !umiKlic()) return;
    spusteno.current = true;
    vytvorit();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="parovani klic">
      <img src="/logo/planno.svg" alt="planno" height="40" />
      <svg className="klic-ikona" width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {/* klíč (Feather Icons, MIT) */}
        <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
      </svg>
      <h1 className="nadpis">{t('klic.nadpis')}</h1>

      {stav === 'neumi' ? (
        <p className="klic-zprava parovani-chyba" role="alert">
          {t('klic.neumi')}
          <br />
          {t('klic.sestra')}
        </p>
      ) : (
        <>
          <p className="klic-popis">{t('klic.popis')}</p>
          {stav && (
            <p className="klic-zprava parovani-chyba" role="alert">
              {t(`klic.${stav}`)}
              {nezdaru >= 3 && (
                <>
                  <br />
                  {t('klic.nejde')}
                </>
              )}
            </p>
          )}
          <div className="parovani-form">
            <button type="button" className="parovani-btn" onClick={vytvorit} disabled={busy}>
              {busy ? t('klic.cekam') : stav ? t('klic.znovu') : t('klic.vytvorit')}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
