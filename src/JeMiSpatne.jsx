// „Je mi špatně“: velké plovoucí tlačítko nad spodní navigací, na všech stránkách pacienta (src/App.jsx).
// Stisk → „Sestra o vás ví“ (jde odvolat). Když sestra v poplachu klikne „Jdu tam“ (upozornění vyřídí),
// ukáže se na minutu „Sestra už jde k vám“, pak se tlačítko vrátí. V demu sestra „přijme“ po 5 s.
import { useEffect, useRef, useState } from 'react';
import { t } from './i18n/index.js';
import { useTablet } from './tablet.jsx';
import { mojeUpozorneni, odvolat, upozorni } from './api.js';

const JDE_MS = 60000; // jak dlouho ukazovat „Sestra už jde k vám“
const DEMO_PRIJETI_MS = 5000;

/** Je mi špatně: odešle upozornění sestře, jde odvolat. Po obnovení stránky zůstane „Sestra o vás ví“. */
export default function JeMiSpatne() {
  const { demo, vyrizeno, vyrizeni } = useTablet();
  const [otevrene, setOtevrene] = useState(null); // id otevřeného upozornění (demo: true)
  const [jde, setJde] = useState(false); // sestra upozornění přijala („Jdu tam“)
  const [chyba, setChyba] = useState(false);
  const ref = useRef(null);

  // Výška plovoucího bloku → --spatne-vyska, aby pod ním šel dorolovat konec stránky (app.css .app).
  useEffect(() => {
    const el = ref.current;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--spatne-vyska', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (demo) return;
    mojeUpozorneni()
      .then((u) => setOtevrene(u.find((x) => x.typ === 'je_mi_zle')?.id ?? null))
      .catch(() => {});
  }, [demo, vyrizeno]);

  // Sestra vyřídila právě naše „Je mi špatně“ (ne odvolání pacientem) → „Sestra už jde k vám“.
  useEffect(() => {
    if (!vyrizeni || vyrizeni.odvolano || vyrizeni.typ !== 'je_mi_zle') return;
    if (otevrene && (otevrene === true || vyrizeni.upozorneni_id === otevrene)) {
      setOtevrene(null);
      setJde(true);
    }
  }, [vyrizeni]); // eslint-disable-line react-hooks/exhaustive-deps

  // Demo bez backendu: sestra „přijme“ po chvíli.
  useEffect(() => {
    if (!demo || otevrene !== true) return undefined;
    const id = setTimeout(() => {
      setOtevrene(null);
      setJde(true);
    }, DEMO_PRIJETI_MS);
    return () => clearTimeout(id);
  }, [demo, otevrene]);

  // „Sestra už jde k vám“ po minutě zmizí a vrátí se tlačítko.
  useEffect(() => {
    if (!jde) return undefined;
    const id = setTimeout(() => setJde(false), JDE_MS);
    return () => clearTimeout(id);
  }, [jde]);

  async function poslat() {
    setChyba(false);
    setJde(false);
    if (demo) return setOtevrene(true);
    try {
      const r = await upozorni('je_mi_zle');
      setOtevrene(r.upozorneni?.id ?? r.id ?? true);
    } catch {
      setChyba(true);
    }
  }

  async function zrusit() {
    if (!demo && typeof otevrene === 'string') await odvolat(otevrene).catch(() => {}); // 409 = už vyřízené
    setOtevrene(null);
  }

  return (
    <div className="spatne-plovouci" ref={ref}>
      <div className="spatne-plovouci-obsah">
        {jde ? (
          <div className="zavolano jde" role="status">
            <p className="zavolano-text">{t('spatne.jde')}</p>
          </div>
        ) : otevrene ? (
          <div className="zavolano" role="status">
            <p className="zavolano-text">{t('spatne.zavolano')}</p>
            <button type="button" className="odvolat" onClick={zrusit}>
              {t('spatne.odvolat')}
            </button>
          </div>
        ) : (
          <>
            {chyba && (
              <p className="parovani-chyba" role="alert">
                {t('spatne.chyba')}
              </p>
            )}
            <button type="button" className="spatne" onClick={poslat}>
              {t('spatne.tlacitko')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
