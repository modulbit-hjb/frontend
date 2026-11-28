// „Je mi špatně“: velké plovoucí tlačítko nad spodní navigací, na všech stránkách pacienta (src/App.jsx).
// Stisk → „Sestra o vás ví“ (jde odvolat). Když sestra v poplachu klikne „Jdu tam“ (upozornění přijme)
// nebo ho rovnou vyřídí, ukáže se na minutu „Sestra už jde k vám“, pak se tlačítko vrátí. Přijaté upozornění
// je u sestry otevřené, dokud ho nevyřídí; nový stisk ji upozorní znovu. V demu sestra „přijme“ po 5 s.
// Tlačítko se musí podržet DRZET_MS (náhodný dotek nic nepošle). Mezi stavy (tlačítko → „Sestra o vás ví“
// → „Sestra už jde“) starý obsah odjede nahoru a nový plynule přijede zespodu (komponenta Prechod).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { jeDite, t } from './i18n/index.js';
import Polstik from './Polstik.jsx';
import { useTablet } from './tablet.jsx';
import { mojeUpozorneni, odvolat, upozorni } from './api.js';
import { useNastaveni } from './nastaveni.js';

const JDE_MS = 60000; // jak dlouho ukazovat „Sestra už jde k vám“
const DEMO_PRIJETI_MS = 5000;
const PRECHOD_MS = 700; // celý přechod: příjezd 140 ms zpoždění + 520 ms (app.css .vrstva.prijezd), pak úklid

/**
 * Přechod mezi stavy: když se změní `klic`, předchozí obsah se ještě chvíli vykreslí a odjede nahoru,
 * nový přijede zespodu. Obě vrstvy leží v jedné buňce gridu přes sebe (app.css .prechod).
 */
function Prechod({ klic, children }) {
  const minule = useRef({ klic, obsah: children });
  const [odjizdi, setOdjizdi] = useState(null);

  // Před vykreslením na obrazovku: změnil se klíč → zapamatovat si, co tu bylo, ať to může odjet.
  useLayoutEffect(() => {
    if (minule.current.klic !== klic) setOdjizdi(minule.current);
    minule.current = { klic, obsah: children };
  });

  // Časovač místo animationend → funguje i s vypnutými animacemi (prefers-reduced-motion).
  useEffect(() => {
    if (!odjizdi) return undefined;
    const id = setTimeout(() => setOdjizdi(null), PRECHOD_MS);
    return () => clearTimeout(id);
  }, [odjizdi]);

  return (
    <div className="prechod">
      {odjizdi && (
        <div key={`pryc-${odjizdi.klic}`} className="vrstva odjezd" inert="" aria-hidden="true">
          {odjizdi.obsah}
        </div>
      )}
      <div key={klic} className={`vrstva ${odjizdi ? 'prijezd' : ''}`}>
        {children}
      </div>
    </div>
  );
}

const DECH_MS = 4000; // nádech i výdech; stejné jako animace .polstik-dycha v app.css

/** Dětský režim: Polštík dýchá a pod ním se střídá „Nádech… / Výdech…“. */
function Dychani() {
  const [nadech, setNadech] = useState(true);
  useEffect(() => {
    const id = setInterval(() => setNadech((x) => !x), DECH_MS);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="dychani">
      <Polstik nalada="dycha" className="dychani-polstik" />
      <p className="dychani-text">
        {t('spatne.dychej')} <strong aria-hidden="true">{t(nadech ? 'spatne.nadech' : 'spatne.vydech')}</strong>
      </p>
    </div>
  );
}

/** Je mi špatně: odešle upozornění sestře, jde odvolat. Po obnovení stránky zůstane „Sestra o vás ví“. */
export default function JeMiSpatne() {
  const { demo, vyrizeno, vyrizeni } = useTablet();
  const { drzet } = useNastaveni(); // jak dlouho držet (vteřiny, Nastavení); délku výplně dostane CSS přes --drzet
  const DRZET_MS = drzet * 1000;
  const [otevrene, setOtevrene] = useState(null); // id otevřeného upozornění (demo: true)
  const [jde, setJde] = useState(false); // sestra upozornění přijala („Jdu tam“)
  const [chyba, setChyba] = useState(false);
  const [drzi, setDrzi] = useState(false); // prst je právě na tlačítku
  const [kratce, setKratce] = useState(false); // pustil dřív → nápověda „držte déle“
  const casovac = useRef(null);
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
      .then((u) => {
        const x = u.find((x) => x.typ === 'je_mi_zle');
        // Přijaté („Jdu tam“) = sestra už jde; čerstvě přijaté ukázat i po obnovení stránky.
        if (x?.prijato_at) {
          setOtevrene(null);
          if (Date.now() - Date.parse(x.prijato_at) < JDE_MS) setJde(true);
        } else {
          setOtevrene(x?.id ?? null);
        }
      })
      .catch(() => {});
  }, [demo, vyrizeno]);

  // Sestra přijala nebo vyřídila právě naše „Je mi špatně“ (ne odvolání pacientem) → „Sestra už jde k vám“.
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

  // Podržení: po DRZET_MS se upozornění odešle. Puštění dřív = nic se neposílá, jen nápověda.
  function zacni() {
    if (casovac.current) return;
    setKratce(false);
    setDrzi(true);
    casovac.current = setTimeout(() => {
      casovac.current = null;
      setDrzi(false);
      navigator.vibrate?.(200);
      poslat();
    }, DRZET_MS);
  }
  function pust() {
    if (!casovac.current) return;
    clearTimeout(casovac.current);
    casovac.current = null;
    setDrzi(false);
    setKratce(true);
  }
  useEffect(() => () => clearTimeout(casovac.current), []);

  const klavesa = (e) => e.key === 'Enter' || e.key === ' ';

  async function zrusit() {
    if (!demo && typeof otevrene === 'string') await odvolat(otevrene).catch(() => {}); // 409 = už vyřízené
    setOtevrene(null);
  }

  const stav = jde ? 'jde' : otevrene ? 'vi' : 'tlacitko';
  const dite = jeDite();

  return (
    <div className="spatne-plovouci" ref={ref}>
      <div className="spatne-plovouci-obsah">
        <Prechod klic={stav}>
          {stav === 'jde' ? (
            <div className="zavolano jde" role="status">
              {dite && <Polstik nalada="mava" className="zavolano-polstik" />}
              <p className="zavolano-text">{t('spatne.jde')}</p>
            </div>
          ) : stav === 'vi' ? (
            <div className="zavolano" role="status">
              <p className="zavolano-text">{t('spatne.zavolano')}</p>
              {/* Dítě: Polštík s ním pomalu dýchá (nádech 4 s, výdech 4 s), do příchodu sestry. */}
              {dite && <Dychani />}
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
              {/* Pointer capture: když prst při držení sklouzne mimo tlačítko, počítá se dál. */}
              <button
                type="button"
                className={`spatne ${drzi ? 'drzi' : ''}`}
                style={{ '--drzet': `${DRZET_MS}ms` }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    /* bez capture se počítá jen nad tlačítkem */
                  }
                  zacni();
                }}
                onPointerUp={pust}
                onPointerCancel={pust}
                onKeyDown={(e) => {
                  if (!klavesa(e)) return;
                  e.preventDefault();
                  if (!e.repeat) zacni();
                }}
                onKeyUp={(e) => {
                  if (!klavesa(e)) return;
                  e.preventDefault();
                  pust();
                }}
                onBlur={pust}
                onContextMenu={(e) => e.preventDefault()}
              >
                <span className="spatne-naplneni" aria-hidden="true" />
                <span className="spatne-text">{t('spatne.tlacitko')}</span>
                <span className="spatne-pod" aria-live="polite">
                  {t(drzi ? 'spatne.drzte' : kratce ? 'spatne.kratce' : 'spatne.podrzte', { kolik: t(`vteriny.${drzet}`) })}
                </span>
              </button>
            </>
          )}
        </Prechod>
      </div>
    </div>
  );
}
