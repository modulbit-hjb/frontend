// PIN místo přístupového klíče, když klíč nejde vytvořit (#46, domluva týmu).
// Pacient zvolí 4 čísla a zadá je ještě jednou pro kontrolu. PIN ukládá backend (jen jako hash)
// a tím je spárování hotové stejně jako s klíčem. Zadává se jednou, ne při každém otevření.
import { useState } from 'react';
import { BezKlice, Nesparovano, nastavPin } from '../api.js';
import { t } from '../i18n/index.js';

const DELKA = 4;

/** 0000, 1111…, 1234, 4321… se dají snadno uhodnout. */
export function snadnyPin(pin) {
  const d = [...pin].map(Number);
  const kroky = new Set(d.slice(1).map((x, i) => x - d[i]));
  return kroky.size === 1 && [0, 1, -1].includes([...kroky][0]);
}

export default function Pin({ onHotovo, onZpet }) {
  const [prvni, setPrvni] = useState(null); // první zadání, čeká se na potvrzení
  const [pin, setPin] = useState('');
  const [chyba, setChyba] = useState(null);
  const [busy, setBusy] = useState(false);

  async function odeslat(e) {
    e.preventDefault();
    setChyba(null);
    if (prvni === null) {
      if (snadnyPin(pin)) {
        setChyba(t('pin.snadny'));
        setPin('');
        return;
      }
      setPrvni(pin);
      setPin('');
      return;
    }
    if (pin !== prvni) {
      setChyba(t('pin.neshoda'));
      setPrvni(null);
      setPin('');
      return;
    }
    setBusy(true);
    try {
      await nastavPin(pin);
      await onHotovo(); // tablet si znovu načte stav → plán dne
    } catch (err) {
      if (err instanceof Nesparovano) await onHotovo();
      else {
        // 404 / 405 / „passkey required“ = backend PIN ještě neumí
        const neumi = err instanceof BezKlice || err.status === 404 || err.status === 405;
        setChyba(t(err.status === 0 ? 'klic.offline' : neumi ? 'pin.neumi' : 'pin.chyba'));
        setPrvni(null);
        setPin('');
      }
    }
    setBusy(false);
  }

  const potvrzeni = prvni !== null;
  return (
    <main className="parovani klic">
      <img src="/logo/planno.svg" alt="planno" height="40" />
      <h1 className="nadpis">{potvrzeni ? t('pin.znovuNadpis') : t('pin.nadpis')}</h1>
      <p className="klic-popis">{potvrzeni ? t('pin.znovuPopis') : t('pin.popis')}</p>
      <form onSubmit={odeslat} className="parovani-form">
        <label htmlFor="pin" className="sr-only">
          {t('pin.label')}
        </label>
        <input
          key={potvrzeni ? 'potvrzeni' : 'prvni'}
          id="pin"
          className="parovani-kod"
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          pattern="[0-9]*"
          maxLength={DELKA}
          placeholder="••••"
          value={pin}
          autoFocus
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, DELKA))}
        />
        <button type="submit" className="parovani-btn" disabled={pin.length !== DELKA || busy}>
          {busy ? t('parovani.overuji') : potvrzeni ? t('pin.ulozit') : t('pin.dal')}
        </button>
        {onZpet && (
          <button type="button" className="parovani-btn vedlejsi" onClick={onZpet} disabled={busy}>
            {t('pin.zpet')}
          </button>
        )}
      </form>
      {chyba && (
        <p className="klic-zprava parovani-chyba" role="alert">
          {chyba}
        </p>
      )}
    </main>
  );
}
