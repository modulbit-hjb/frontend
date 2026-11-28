// Zámek tabletu (logika v src/zamek.js): obrazovka „Tablet je zamčený“. Přepínač v Nastavení
// zmizel s povinným přístupovým klíčem (#46); zámek zapnutý dřív odemkne systém nebo nový kód od sestry.
// „Je mi špatně“ plave i nad zamčenou obrazovkou (src/App.jsx), pacient nemusí nic odemykat.
import { useState } from 'react';
import { t } from './i18n/index.js';
import Parovani from './pages/Parovani.jsx';
import { odemknout, vypnoutZamek } from './zamek.js';

const ZamekIkona = () => (
  <svg className="zamek-ikona" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="10" width="16" height="11" rx="2.5" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14.5v2.5" />
  </svg>
);

/** Zamčená obrazovka. Nejde odemknout (jiný telefon, smazaný klíč)? Nový kód od sestry zámek zruší. */
export function Zamceno({ onSparovano }) {
  const [busy, setBusy] = useState(false);
  const [chyba, setChyba] = useState(false);
  const [kodem, setKodem] = useState(false);

  if (kodem) {
    return (
      <>
        <Parovani
          onSparovano={(data) => {
            vypnoutZamek();
            onSparovano(data);
          }}
        />
        <div className="zamek-zpet">
          <button type="button" className="odvolat" onClick={() => setKodem(false)}>
            {t('zamek.zpet')}
          </button>
        </div>
      </>
    );
  }

  return (
    <main className="parovani zamek">
      <img src="/logo/planno.svg" alt="planno" height="40" />
      <ZamekIkona />
      <h1 className="nadpis">{t('zamek.nadpis')}</h1>
      <p className="podnadpis">{t('zamek.popisZamceno')}</p>
      <button
        type="button"
        className="parovani-btn zamek-btn"
        disabled={busy}
        onClick={() => {
          // Bez await před voláním: iOS pustí Face ID jen přímo z klepnutí.
          setBusy(true);
          setChyba(false);
          odemknout()
            .catch(() => setChyba(true))
            .finally(() => setBusy(false));
        }}
      >
        {busy ? t('zamek.overuji') : t('zamek.odemknout')}
      </button>
      {chyba && (
        <p className="parovani-chyba" role="alert">
          {t('zamek.nepodarilo')}
        </p>
      )}
      <button type="button" className="vice-btn zamek-kodem" onClick={() => setKodem(true)}>
        {t('zamek.nejde')}
      </button>
    </main>
  );
}
