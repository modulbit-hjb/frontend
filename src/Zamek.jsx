// Zámek tabletu (logika v src/zamek.js): obrazovka „Tablet je zamčený“ a volba v Nastavení.
// „Je mi špatně“ plave i nad zamčenou obrazovkou (src/App.jsx), pacient nemusí nic odemykat.
import { useEffect, useState } from 'react';
import { t } from './i18n/index.js';
import Parovani from './pages/Parovani.jsx';
import { odemknout, overit, umiZamek, useZamek, vypnoutZamek, zapnoutZamek } from './zamek.js';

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

/** Nastavení: zapnout / vypnout zámek. Vypnutí chce ověření, ať zámek nevypne kdokoli. */
export function ZamekVolba() {
  const { zapnuto } = useZamek();
  const [umi, setUmi] = useState(null); // null = zjišťuji
  const [busy, setBusy] = useState(false);
  const [chyba, setChyba] = useState(null);

  useEffect(() => {
    umiZamek().then(setUmi);
  }, []);

  function prepnout() {
    setBusy(true);
    setChyba(null);
    const akce = zapnuto ? overit().then(vypnoutZamek) : zapnoutZamek();
    akce
      .catch((e) => setChyba(e?.name === 'NotAllowedError' ? 'zamek.zruseno' : zapnuto ? 'zamek.nepodarilo' : 'zamek.chybaZapnout'))
      .finally(() => setBusy(false));
  }

  return (
    <div className="prepinac" role="group" aria-labelledby="zamek-label">
      <span id="zamek-label" className="prepinac-label">
        {t('zamek.label')}
      </span>
      <div className="prepinac-jazyk">
        <button
          type="button"
          role="switch"
          aria-checked={zapnuto}
          className={`volba volba-jazyk volba-vypinac ${zapnuto ? 'on' : ''}`}
          disabled={busy || (!zapnuto && !umi)}
          onClick={prepnout}
        >
          <span className="fajfka" aria-hidden="true">
            {zapnuto ? '✓' : ''}
          </span>
          <span className="volba-popis">
            <span className="volba-nazev">{t('zamek.nazev')}</span>
            <span className="pozn">{t(umi === false && !zapnuto ? 'zamek.neumi' : 'zamek.popis')}</span>
          </span>
        </button>
      </div>
      {chyba && (
        <p className="parovani-chyba" role="alert">
          {t(chyba)}
        </p>
      )}
    </div>
  );
}
