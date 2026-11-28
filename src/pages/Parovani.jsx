// Zadání kódu od sestry – ukáže se při prvním otevření aplikace (nespárovaný tablet).
import { useState } from 'react';
import { sparuj } from '../api.js';
import { t } from '../i18n/index.js';

export default function Parovani({ onSparovano, chybaNaZacatku = null }) {
  const [kod, setKod] = useState('');
  const [chyba, setChyba] = useState(chybaNaZacatku);
  const [busy, setBusy] = useState(false);

  async function odeslat(e) {
    e.preventDefault();
    setBusy(true);
    setChyba(null);
    try {
      onSparovano(await sparuj(kod));
    } catch (err) {
      setChyba(t(err.status === 429 ? 'parovani.mocPokusu' : err.status === 0 ? 'parovani.offline' : 'parovani.neplatny'));
      setKod('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="parovani">
      <img src="/logo/planno.svg" alt="planno" height="40" />
      <h1 className="nadpis">{t('parovani.nadpis')}</h1>
      <p className="podnadpis">{t('parovani.popis')}</p>
      <form onSubmit={odeslat} className="parovani-form">
        <label htmlFor="kod" className="sr-only">
          {t('parovani.label')}
        </label>
        <input
          id="kod"
          className="parovani-kod"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          placeholder="000000"
          value={kod}
          autoFocus
          onChange={(e) => setKod(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <button type="submit" className="parovani-btn" disabled={kod.length !== 6 || busy}>
          {busy ? t('parovani.overuji') : t('parovani.potvrdit')}
        </button>
      </form>
      {chyba && (
        <p className="parovani-chyba" role="alert">
          {chyba}
        </p>
      )}
    </main>
  );
}
