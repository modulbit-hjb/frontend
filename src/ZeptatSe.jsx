// „Zeptejte se“ na Domů: pacient napíše otázku vlastními slovy a dostane věty ze svého schváleného plánu
// (POST /api/pacient/otazka, IRIS Vector Search). Nikdy nový text: buď věty, které schválila sestra,
// nebo „zeptejte se sestry“, nebo odkaz na „Je mi špatně“. Bez IRIS (ja.otazky false) a v demu se neukáže.
import { useEffect, useRef, useState } from 'react';
import { t } from './i18n/index.js';
import { useTablet } from './tablet.jsx';
import { zeptejSe } from './api.js';
import { Ikona } from './components.jsx';
import { prehraj, useHlas, zastav } from './hlas.js';

const OTAZNIK = 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z';
const REPRO = 'M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14';
const RYCHLE = ['zeptat.rychle1', 'zeptat.rychle2', 'zeptat.rychle3', 'zeptat.rychle4'];

export default function ZeptatSe() {
  const { demo, ja } = useTablet();
  const h = useHlas();
  const [dotaz, setDotaz] = useState('');
  const [odpoved, setOdpoved] = useState(null); // { odpoved, vety, dotaz }
  const [busy, setBusy] = useState(false);
  const [chyba, setChyba] = useState(false);
  const vysledek = useRef(null);

  // Nová odpověď může skončit pod plovoucím „Je mi špatně“: posunout ji do zorného pole.
  useEffect(() => {
    if (!odpoved && !chyba) return;
    const plynule = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => vysledek.current?.scrollIntoView({ block: 'nearest', behavior: plynule ? 'smooth' : 'auto' }));
  }, [odpoved, chyba]);

  if (demo || !ja?.otazky) return null;

  async function zeptat(text) {
    const q = text.trim();
    if (!q || busy) return;
    setDotaz(q);
    setChyba(false);
    setOdpoved(null); // stará odpověď nesmí zůstat vidět u nové otázky
    if (h.kdo === 'otazka') zastav();
    setBusy(true);
    try {
      setOdpoved({ ...(await zeptejSe(q)), dotaz: q });
    } catch {
      setOdpoved(null);
      setChyba(true);
    }
    setBusy(false);
  }

  const vety = odpoved?.odpoved === 'veta' ? odpoved.vety ?? [] : [];
  const cte = h.kdo === 'otazka';
  // Jedna věta = serverový hlas (?veta=), víc vět = hlas prohlížeče (server umí jen celou oblast nebo jednu větu).
  const nahlas = () =>
    cte
      ? zastav()
      : prehraj(
          'otazka',
          vety.map((v) => ({ text: v.text, veta: v.id })),
          vety.length === 1 && vety[0].id ? `/api/pacient/hlas?veta=${encodeURIComponent(vety[0].id)}` : null,
        );

  return (
    <section className="potrebujete zeptat" aria-labelledby="zeptat-nadpis">
      <Ikona className="potrebujete-ikona" d={OTAZNIK} />
      <h2 id="zeptat-nadpis" className="potrebujete-nadpis">
        {t('zeptat.nadpis')}
      </h2>
      <p className="zeptat-popis">{t('zeptat.popis')}</p>

      <form
        className="zeptat-form"
        onSubmit={(e) => {
          e.preventDefault();
          zeptat(dotaz);
        }}
      >
        <input
          aria-label={t('zeptat.pole')}
          className="zeptat-pole"
          type="text"
          enterKeyHint="send"
          maxLength={300}
          autoComplete="off"
          placeholder={t('zeptat.placeholder')}
          value={dotaz}
          onChange={(e) => setDotaz(e.target.value)}
        />
        <button type="submit" className="potrebujete-btn zavolat zeptat-btn" disabled={busy || !dotaz.trim()}>
          {busy ? t('zeptat.hledam') : t('zeptat.zeptat')}
        </button>
      </form>

      <div className="zeptat-rychle" role="group" aria-label={t('zeptat.rychleNadpis')}>
        {RYCHLE.map((k) => (
          <button key={k} type="button" className="zeptat-cip" disabled={busy} onClick={() => zeptat(t(k))}>
            {t(k)}
          </button>
        ))}
      </div>

      <div className="zeptat-vysledek" aria-live="polite" ref={vysledek}>
        {chyba && (
          <p className="parovani-chyba" role="alert">
            {t('zeptat.chyba')}
          </p>
        )}
        {vety.length > 0 && (
          <div className="zeptat-odpoved">
            <p className="pozn">{t('zeptat.zPlanu')}</p>
            <ul className="zeptat-vety">
              {vety.map((v, i) => (
                <li key={v.id || i} className={`zeptat-veta${cte && h.index === i ? ' cte' : ''}`}>
                  {v.text}
                </li>
              ))}
            </ul>
            <button type="button" className="zeptat-nahlas" onClick={nahlas} aria-pressed={cte}>
              <Ikona className="potrebujete-btn-ikona" d={REPRO} />
              {cte ? t('zeptat.zastavit') : t('zeptat.nahlas')}
            </button>
            <p className="pozn">{t('zeptat.jinak')}</p>
          </div>
        )}
        {odpoved?.odpoved === 'nevim' && (
          <div className="zeptat-odpoved">
            <p className="zeptat-veta">{t('zeptat.nevim')}</p>
          </div>
        )}
        {odpoved?.odpoved === 'spatne' && (
          <div className="zeptat-odpoved zeptat-spatne">
            <p className="zeptat-veta">{t('sestra.spatne')}</p>
          </div>
        )}
      </div>
    </section>
  );
}
