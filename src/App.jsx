// Aplikace pacienta: hlavička, stránka podle #hash, nad navigací plovoucí „Je mi špatně“, dole navigace.
// Stránky jsou v src/pages/, sdílené kousky v src/components.jsx, texty v src/i18n/.
import { useEffect, useState } from 'react';
import { nastavDite, t, useLang } from './i18n/index.js';
import { TabletProvider, useTabletStav } from './tablet.jsx';
import Parovani from './pages/Parovani.jsx';
import PristupovyKlic from './pages/PristupovyKlic.jsx';
import Domu from './pages/Domu.jsx';
import DomuDite from './pages/DomuDite.jsx';
import CelyPlanDite from './pages/CelyPlanDite.jsx';
import Polstik from './Polstik.jsx';
import CelyPlan from './pages/CelyPlan.jsx';
import Nastaveni from './pages/Nastaveni.jsx';
import JeMiSpatne from './JeMiSpatne.jsx';
import { Zamceno } from './Zamek.jsx';
import { useZamek } from './zamek.js';
import { denACas } from './plan.js';

const STRANKY = {
  '#/': { nazev: 'nav.domu', Stranka: Domu },
  '#/plan': { nazev: 'nav.plan', Stranka: CelyPlan },
  '#/nastaveni': { nazev: 'nav.nastaveni', Stranka: Nastaveni },
};

const IKONY = {
  '#/': <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  '#/plan': <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 9h6M9 13h6M9 17h4" /></>,
  // ozubené kolečko (Feather Icons, MIT)
  '#/nastaveni': <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>,
};

const PORADI = Object.keys(STRANKY);

// Vrací aktuální stránku a směr přechodu (1 = doprava v menu, -1 = doleva),
// podle směru stránka při přepnutí vyjede zprava nebo zleva.
function useHash() {
  const [stav, setStav] = useState(() => ({ hash: STRANKY[location.hash] ? location.hash : '#/', smer: 0 }));
  useEffect(() => {
    const on = () => {
      const hash = STRANKY[location.hash] ? location.hash : '#/';
      setStav((pred) => ({ hash, smer: Math.sign(PORADI.indexOf(hash) - PORADI.indexOf(pred.hash)) }));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return stav;
}

export default function App() {
  const { hash, smer } = useHash();
  useLang(); // po změně jazyka se překreslí celá appka
  const parovani = useTabletStav();
  const zamek = useZamek();

  if (parovani.stav === 'nacitam') return <p className="nacitam">{t('parovani.nacitam')}</p>;
  if (parovani.stav === 'nesparovano') return <Parovani onSparovano={parovani.sparovano} chybaNaZacatku={parovani.chybaKodu} />;
  if (parovani.stav === 'bez-klice') return <PristupovyKlic onHotovo={parovani.obnov} />;
  if (parovani.stav === 'chyba') {
    return (
      <main className="parovani">
        <p className="parovani-chyba" role="alert">
          {t('parovani.chybaSpojeni')}
        </p>
        <button type="button" className="parovani-btn" onClick={parovani.obnov}>
          {t('parovani.znovu')}
        </button>
      </main>
    );
  }

  // Zamčeno (src/zamek.js): plán se nevykreslí, „Je mi špatně“ ale funguje dál.
  if (zamek.zamceno) {
    return (
      <TabletProvider value={parovani}>
        <div className="zamceno">
          <Zamceno klic={zamek.klic} pin={zamek.pin} onSparovano={parovani.sparovano} onZablokovano={parovani.zablokovano} />
          <JeMiSpatne />
        </div>
      </TabletProvider>
    );
  }

  const kdo = parovani.ja ?? {};
  // Dětský režim (pacient je dítě): tykání v textech UI (i18n/cs-dite.js), maskot Polštík a dětský
  // vzhled (app.css html[data-dite]). Nastavuje se před vykreslením stránek, aby t() už tykalo.
  const dite = Boolean(parovani.plan?.dite ?? kdo.dite);
  nastavDite(dite);
  document.documentElement.toggleAttribute('data-dite', dite);
  // Dítě má vlastní Můj den a Celý plán (kniha dne s Polštíkem), Nastavení je společné.
  const Stranka = (dite && { '#/': DomuDite, '#/plan': CelyPlanDite }[hash]) || STRANKY[hash].Stranka;
  // „Teď“ pacienta (simulovaný čas): při posunu času je hned vidět, že se plán posunul.
  const ted = denACas(parovani.plan?.sim_cas ?? kdo.sim_cas);

  return (
    <TabletProvider value={parovani}>
      <div className="app">
        <header className="hlavicka">
          <img src="/logo/planno.svg" alt="planno" height="32" />
          {dite && <Polstik nalada="stoji" className="hlavicka-polstik" />}
          <span className="hlavicka-kdo">
            <span>
              {kdo.jmeno}
              {kdo.pokoj && <>, {t('hlavicka.pokoj', { cislo: kdo.pokoj })}</>}
            </span>
            {ted && <span className="hlavicka-ted">{ted}</span>}
          </span>
        </header>
        <main key={hash} className={`obsah${smer ? (smer > 0 ? ' prijezd-zprava' : ' prijezd-zleva') : ''}`}>
          <Stranka />
        </main>
      </div>

      <JeMiSpatne />

      <nav className="navigace" aria-label={t('nav.label')}>
        <div className="navigace-obsah" style={{ '--aktivni': PORADI.indexOf(hash) }}>
          <span className="navigace-pozadi" aria-hidden="true" />
          {Object.entries(STRANKY).map(([h, s]) => (
            <a key={h} href={h} aria-current={h === hash ? 'page' : undefined}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {IKONY[h]}
              </svg>
              {t(s.nazev)}
            </a>
          ))}
        </div>
      </nav>
    </TabletProvider>
  );
}
