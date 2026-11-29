// Zámek tabletu (logika v src/zamek.js): obrazovka „Tablet je zamčený“ po otevření appky.
// Odemkne ji přístupový klíč z párování (Face ID, otisk, kód tabletu) nebo PIN; ověří backend.
// Nejde to? Nový kód od sestry. „Je mi špatně“ plave i nad zamčenou obrazovkou (src/App.jsx),
// pacient nemusí nic odemykat.
import { useEffect, useRef, useState } from 'react';
import { Nesparovano, odemknoutPin, odemknoutVolby } from './api.js';
import { t } from './i18n/index.js';
import Parovani from './pages/Parovani.jsx';
import { odemknoutKlicem, umiKlic } from './passkey.js';
import { odemceno } from './zamek.js';

const DELKA_PINU = 4;

const ZamekIkona = () => (
  <svg className="zamek-ikona" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="10" width="16" height="11" rx="2.5" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14.5v2.5" />
  </svg>
);

/** Odemknutí klíčem. Volby se načtou předem, get() pak jde přímo z klepnutí (iOS). */
function Klicem({ onZablokovano }) {
  const [volby, setVolby] = useState(null);
  const [busy, setBusy] = useState(false);
  const [chyba, setChyba] = useState(null);
  const [kolo, setKolo] = useState(0); // každá výzva platí jednou → po pokusu načíst nové volby

  useEffect(() => {
    let platne = true;
    setVolby(null);
    odemknoutVolby()
      .then((v) => platne && setVolby(v))
      .catch((e) => {
        if (!platne) return;
        if (e instanceof Nesparovano) onZablokovano(false);
        else setChyba(t(e.status === 0 ? 'klic.offline' : 'zamek.nepodarilo'));
      });
    return () => {
      platne = false;
    };
  }, [kolo]); // eslint-disable-line react-hooks/exhaustive-deps

  function odemknout() {
    // Bez await před voláním: iOS pustí Face ID jen přímo z klepnutí.
    setBusy(true);
    setChyba(null);
    odemknoutKlicem(volby)
      .then(odemceno)
      .catch((e) => {
        if (e instanceof Nesparovano) return onZablokovano(false);
        setChyba(t(e.status === 0 ? 'klic.offline' : 'zamek.nepodarilo'));
        setKolo((k) => k + 1);
      })
      .finally(() => setBusy(false));
  }

  return (
    <>
      <p className="podnadpis">{t('zamek.popisZamceno')}</p>
      <button type="button" className="parovani-btn zamek-btn" disabled={busy || !volby} onClick={odemknout}>
        {busy ? t('zamek.overuji') : t('zamek.odemknout')}
      </button>
      {chyba && (
        <p className="parovani-chyba" role="alert">
          {chyba}
        </p>
      )}
    </>
  );
}

/** Odemknutí PINem. Po 4. číslici se odešle sám. */
function Pinem({ onZablokovano }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [chyba, setChyba] = useState(null);
  const pole = useRef(null);

  async function odeslat(hodnota) {
    setBusy(true);
    setChyba(null);
    try {
      await odemknoutPin(hodnota);
      odemceno();
      return;
    } catch (e) {
      if (e instanceof Nesparovano) return onZablokovano(e.zablokovano);
      const zbyva = e.data?.zbyva;
      if (zbyva) setChyba(zbyva === 1 ? t('zamek.spatnyPinPosledni') : t('zamek.spatnyPin', { n: zbyva }));
      else setChyba(t(e.status === 0 ? 'klic.offline' : 'zamek.nepodarilo'));
      setPin('');
    }
    setBusy(false);
    pole.current?.focus();
  }

  return (
    <form
      className="parovani-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (pin.length === DELKA_PINU) odeslat(pin);
      }}
    >
      <p className="podnadpis">{t('zamek.popisPin')}</p>
      <label htmlFor="pin-odemknout" className="sr-only">
        {t('pin.label')}
      </label>
      <input
        ref={pole}
        id="pin-odemknout"
        className="parovani-kod"
        type="password"
        inputMode="numeric"
        autoComplete="current-password"
        pattern="[0-9]*"
        maxLength={DELKA_PINU}
        placeholder="••••"
        value={pin}
        autoFocus
        disabled={busy}
        onChange={(e) => {
          const p = e.target.value.replace(/\D/g, '').slice(0, DELKA_PINU);
          setPin(p);
          if (p.length === DELKA_PINU) odeslat(p);
        }}
      />
      <button type="submit" className="parovani-btn zamek-btn" disabled={pin.length !== DELKA_PINU || busy}>
        {busy ? t('zamek.overuji') : t('zamek.odemknout')}
      </button>
      {chyba && (
        <p className="parovani-chyba" role="alert">
          {chyba}
        </p>
      )}
    </form>
  );
}

/** Zamčená obrazovka. klic/pin = čím jde tablet odemknout (z GET /api/pacient).
 *  onZablokovano(pinem): tablet už není spárovaný, pinem = kvůli 5× špatnému PINu. */
export function Zamceno({ klic, pin, onSparovano, onZablokovano }) {
  // Klíčem, když ho tablet má a prohlížeč ho umí; jinak PIN.
  const [rezim, setRezim] = useState(klic && umiKlic() ? 'klic' : 'pin');
  const [kodem, setKodem] = useState(false);

  if (kodem) {
    return (
      <>
        <Parovani onSparovano={onSparovano} />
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
      {rezim === 'klic' ? <Klicem onZablokovano={onZablokovano} /> : <Pinem onZablokovano={onZablokovano} />}
      {klic && pin && umiKlic() && (
        <button type="button" className="vice-btn zamek-kodem" onClick={() => setRezim(rezim === 'klic' ? 'pin' : 'klic')}>
          {rezim === 'klic' ? t('zamek.pinem') : t('zamek.klicem')}
        </button>
      )}
      <button type="button" className="vice-btn zamek-kodem" onClick={() => setKodem(true)}>
        {t('zamek.nejde')}
      </button>
    </main>
  );
}
