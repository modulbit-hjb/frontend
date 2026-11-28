// Přehrávač hlasu (issue #4): Přehrát / Zastavit, Znovu, (Pomaleji) a pod tím věta, která se právě čte.
// Rychlost se řídí nastavením (#22). Tlačítko Pomaleji je jen tam, kde ho stránka chce (Domů).
// Čte `text` vět tak, jak přišly z backendu (schválené sestrou), nic nepřidává. Logika je v src/hlas.js.
import { useEffect } from 'react';
import { t } from './i18n/index.js';
import { useTablet } from './tablet.jsx';
import { useNastaveni } from './nastaveni.js';
import { prehraj, prepniPomalu, stavHlasu, umiCist, useHlas, zastav } from './hlas.js';

const Ikona = ({ d }) => (
  <svg className="prehravac-ikona" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const IKONY = {
  prehrat: 'M7 4.5v15l12-7.5z',
  zastavit: 'M6.5 6.5h11v11h-11z',
  znovu: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5',
  pomaleji: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
};

/**
 * id: jednoznačné jméno přehrávače (např. 'plan', 'karta-leky'),
 * polozky: [{ text, veta? }] – co přečíst, `veta` = id věty (pro zvýraznění v seznamu),
 * oblast: co chtít od serverového hlasu (GET /api/pacient/hlas?oblast=…), bez ní celý plán,
 * nazev: co se čte (pro čtečku obrazovky), upozornit: ukázat hlášku, když zařízení číst neumí,
 * pomaleji: ukázat tlačítko Pomaleji (přepíná nastavení rychlosti).
 */
export default function Prehravac({ id, polozky, nazev, oblast, upozornit = false, pomaleji = false }) {
  const { demo } = useTablet();
  const h = useHlas();
  const pomalu = useNastaveni().hlas < 1;
  const hraje = h.kdo === id;
  const cte = hraje ? h.polozky[h.index] : null;
  const obsah = polozky.map((p) => p.text).join('\n');
  // Demo nemá backend → rovnou hlas prohlížeče.
  const zvuk = demo ? null : `/api/pacient/hlas${oblast ? `?oblast=${encodeURIComponent(oblast)}` : ''}`;
  const spust = () => prehraj(id, polozky, zvuk);

  // Při odchodu ze stránky nebo když přijde nový plán se čtení zastaví (ať nečte starý text).
  useEffect(
    () => () => {
      if (stavHlasu().kdo === id) zastav();
    },
    [id, obsah],
  );

  if (!zvuk && !umiCist()) return upozornit ? <p className="pozn">{t('hlas.neumi')}</p> : null;
  if (!polozky.length) return null;

  return (
    <div className="prehravac">
      <div className={`prehravac-tlacitka ${pomaleji ? '' : 'dve'}`}>
        <button
          type="button"
          className={`prehravac-btn hlavni ${hraje ? 'on' : ''}`}
          aria-label={`${t(hraje ? 'hlas.zastavit' : 'hlas.prehrat')}: ${nazev}`}
          onClick={() => (hraje ? zastav() : spust())}
        >
          <Ikona d={IKONY[hraje ? 'zastavit' : 'prehrat']} />
          {t(hraje ? 'hlas.zastavit' : 'hlas.prehrat')}
        </button>
        <button type="button" className="prehravac-btn" aria-label={`${t('hlas.znovu')}: ${nazev}`} onClick={spust}>
          <Ikona d={IKONY.znovu} />
          {t('hlas.znovu')}
        </button>
        {pomaleji && (
          <button type="button" className={`prehravac-btn ${pomalu ? 'on' : ''}`} aria-pressed={pomalu} onClick={prepniPomalu}>
            <Ikona d={IKONY.pomaleji} />
            {t('hlas.pomaleji')}
          </button>
        )}
      </div>
      {hraje && h.nacita && (
        <p className="prehravac-cte" role="status">
          {t('hlas.chystam')}
        </p>
      )}
      {cte && (
        <p className="prehravac-cte">
          <span>{t('hlas.cteSe')}</span>
          {cte.text}
        </p>
      )}
      {h.chyba === id && (
        <p className="pozn" role="alert">
          {t('hlas.neumi')}
        </p>
      )}
    </div>
  );
}
