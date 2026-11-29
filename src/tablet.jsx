// Stav tabletu pro celou aplikaci: spárování, kdo jsem a plán z backendu.
//   - nespárovaný tablet (401) → zadání kódu od sestry,
//   - spárovaný bez přístupového klíče i PINu (passkey: false / 403) → vytvoření klíče, plán se nenačítá,
//   - plán se načte po spárování a znovu po každé události ze SSE (nový plán,
//     schválení, posun času), pro jistotu i každých 30 s,
//   - /?demo=1 → ukázková data bez backendu (src/demo.js).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BezKlice, Nesparovano, ja as apiJa, plan as apiPlan, sparuj } from './api.js';
import { pouzijVychozi } from './automatika.js';
import { nastavZamek, zrusZamek } from './zamek.js';
import { demoDite, demoJa, demoPlan, demoPlanDite } from './demo.js';
import { t } from './i18n/index.js';

const TabletContext = createContext(null);
export const useTablet = () => useContext(TabletContext);
export const TabletProvider = TabletContext.Provider;

/**
 * → { stav: 'nacitam' | 'nesparovano' | 'bez-klice' | 'sparovano' | 'chyba',
 *     demo, ja, plan, chybaKodu, vyrizeno, vyrizeni, sparovano(data), zablokovano(pinem), obnov(), setPlan }
 * `vyrizeno` se zvýší, když sestra upozornění přijme („Jdu tam“) nebo vyřídí (nebo ho pacient odvolá),
 * `vyrizeni` = data té poslední události ({upozorneni_id, typ, odvolano} nebo {upozorneni_id, typ, prijato: true}).
 */
export function useTabletStav() {
  const demo = new URLSearchParams(location.search).has('demo');
  const [stav, setStav] = useState(demo ? 'sparovano' : 'nacitam');
  // ?demo=1&dite=1 → ukázka dětského režimu (src/demo.js demoPlanDite)
  const diteDemo = demo && new URLSearchParams(location.search).has('dite');
  const [ja, setJa] = useState(demo ? (diteDemo ? { ...demoJa, jmeno: 'Kuba Dvořák', dite: demoDite } : demoJa) : null);
  const [plan, setPlan] = useState(demo ? (diteDemo ? demoPlanDite() : structuredClone(demoPlan)) : null);
  const [chybaKodu, setChybaKodu] = useState(null);
  const [vyrizeno, setVyrizeno] = useState(0);
  const [vyrizeni, setVyrizeni] = useState(null);
  const posledni = useRef(0);

  const obnov = useCallback(async () => {
    if (demo) return;
    const ted = ++posledni.current;
    try {
      const j = await apiJa();
      if (ted !== posledni.current) return; // mezitím přišlo novější načtení
      pouzijVychozi(j); // písmo, kontrast, hlas podle karty (#43)
      setJa(j);
      nastavZamek(j); // s klíčem nebo PINem se appka po otevření zamkne (src/zamek.js)
      // Bez přístupového klíče (nebo PINu místo něj) se pacient na plán nedostane, ani s platnou cookie (#46).
      // Starší backend pole `passkey` nemá → pustit dál jako dřív.
      if (j.passkey === false && !j.pin) {
        setPlan(null);
        setStav('bez-klice');
        return;
      }
      const p = await apiPlan();
      if (ted !== posledni.current) return;
      setPlan(p);
      setStav('sparovano');
    } catch (e) {
      if (ted !== posledni.current) return;
      if (e instanceof Nesparovano) {
        zrusZamek();
        setStav('nesparovano');
      } else if (e instanceof BezKlice) setStav('bez-klice');
      else setStav((s) => (s === 'sparovano' ? s : 'chyba'));
    }
  }, [demo]);

  // Start: kód z URL (?kod=123456), jinak zjistit, jestli je tablet spárovaný.
  useEffect(() => {
    if (demo) return;
    const params = new URLSearchParams(location.search);
    const kod = params.get('kod');
    (async () => {
      if (kod) {
        params.delete('kod');
        history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash);
        try {
          await sparuj(kod);
        } catch (e) {
          if (e.status === 400) setChybaKodu(t('parovani.neplatny'));
        }
      }
      obnov();
    })();
  }, [demo, obnov]);

  // Živé změny (SSE) + záložní načítání každých 30 s.
  useEffect(() => {
    if (demo || stav !== 'sparovano') return undefined;
    const id = setInterval(obnov, 30000);
    if (typeof EventSource === 'undefined') return () => clearInterval(id);
    const es = new EventSource('/api/pacient/udalosti');
    es.addEventListener('pripojeno', obnov);
    es.addEventListener('plan', obnov);
    es.addEventListener('vzato', obnov); // sestra odškrtla lék
    // SSE data jsou obálka {typ: 'upozorneni_vyrizeno', data: {upozorneni_id, typ, odvolano}}
    const naUpozorneni = (navic) => (e) => {
      try {
        const d = JSON.parse(e.data).data;
        setVyrizeni(d ? { ...d, ...navic } : null);
      } catch {
        setVyrizeni(null);
      }
      setVyrizeno((x) => x + 1);
    };
    es.addEventListener('upozorneni_vyrizeno', naUpozorneni({}));
    es.addEventListener('upozorneni_prijato', naUpozorneni({ prijato: true })); // sestra klikla „Jdu tam“
    es.addEventListener('odparovano', () => {
      es.close();
      setStav('nesparovano');
    });
    es.onerror = () => apiJa().catch((e) => e instanceof Nesparovano && (es.close(), setStav('nesparovano')));
    return () => {
      clearInterval(id);
      es.close();
    };
  }, [demo, stav, obnov]);

  // Zamčený tablet mezitím přestal být spárovaný: 5× špatný PIN (pinem) nebo ho sestra odebrala.
  const zablokovano = (pinem) => {
    zrusZamek();
    setChybaKodu(pinem ? t('zamek.zablokovano') : null);
    setStav('nesparovano');
  };

  const sparovano = (data) => {
    pouzijVychozi(data);
    setJa(data);
    setChybaKodu(null);
    obnov();
  };

  return { stav, demo, ja, plan, setPlan, chybaKodu, vyrizeno, vyrizeni, sparovano, zablokovano, obnov };
}
