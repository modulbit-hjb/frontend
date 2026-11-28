// Domů: (plán se mění) → co se změnilo → další vás čeká → plán stravy, léky → Je mi špatně.
// Všechno z GET /api/pacient/plan (src/tablet.jsx). Text vět je od backendu, schválený sestrou.
import { useEffect, useState } from 'react';
import { t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { cas, den, jeNoc, rozdel } from '../plan.js';
import { Lek, Menu, Polozka, Stav, Znacka, smi } from '../components.jsx';
import { mojeUpozorneni, odvolat, upozorni, vzato as apiVzato } from '../api.js';

/** „Dnes“ / „Zítra“ / „Úterý 24. 11.“ */
const denText = (iso, ted) => {
  const d = den(iso, ted);
  return d === 'dnes' ? t('den.dnes') : d === 'zitra' ? t('den.zitra') : d;
};

/** Kdy platí pokyn: „Teď“, nebo „Od 0:00“ (+ den, když není dnes). */
function odKdy(od, ted) {
  if (!od) return t('cas.ted');
  const d = den(od, ted);
  return `${t('cas.od', { cas: cas(od) })}${d === 'dnes' ? '' : ` · ${denText(od, ted)}`}`;
}

// Den/noc podle času pacienta (sim_cas). Pro ukázku jde vynutit ?noc=1 nebo ?noc=0.
function noc(ted) {
  const vynutit = new URLSearchParams(location.search).get('noc');
  return vynutit !== null ? vynutit === '1' : jeNoc(ted);
}

const VIDEL_KEY = 'planno-videl-zmeny';
function videlZmeny(klic) {
  try {
    return localStorage.getItem(VIDEL_KEY) === klic;
  } catch {
    return false;
  }
}

/** „Co se změnilo“ po schválení nového plánu. Zmizí po „Rozumím“ (do dalšího schválení). */
function Zmeny({ zmeny, klic }) {
  const [videl, setVidel] = useState(() => videlZmeny(klic));
  useEffect(() => setVidel(videlZmeny(klic)), [klic]);
  if (!zmeny.length || videl) return null;
  return (
    <section className="zmeny" aria-labelledby="zmeny-nadpis">
      <h2 id="zmeny-nadpis">{t('zmeny.nadpis')}</h2>
      <ul>
        {zmeny.map((z) => (
          <li key={z.id ?? z.text}>{z.text}</li>
        ))}
      </ul>
      <button
        type="button"
        className="odvolat"
        onClick={() => {
          try {
            localStorage.setItem(VIDEL_KEY, klic);
          } catch {
            /* nic */
          }
          setVidel(true);
        }}
      >
        {t('zmeny.rozumim')}
      </button>
    </section>
  );
}

/** Je mi špatně: odešle upozornění sestře, jde odvolat. Po obnovení stránky zůstane „Sestra o vás ví“. */
function JeMiSpatne() {
  const { demo, vyrizeno } = useTablet();
  const [otevrene, setOtevrene] = useState(null); // id otevřeného upozornění (demo: true)
  const [chyba, setChyba] = useState(false);

  useEffect(() => {
    if (demo) return;
    mojeUpozorneni()
      .then((u) => setOtevrene(u.find((x) => x.typ === 'je_mi_zle')?.id ?? null))
      .catch(() => {});
  }, [demo, vyrizeno]);

  async function poslat() {
    setChyba(false);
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

  if (otevrene) {
    return (
      <div className="zavolano" role="status">
        <p className="zavolano-text">{t('spatne.zavolano')}</p>
        <button type="button" className="odvolat" onClick={zrusit}>
          {t('spatne.odvolat')}
        </button>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="spatne" onClick={poslat}>
        {t('spatne.tlacitko')}
      </button>
      {chyba && (
        <p className="parovani-chyba" role="alert">
          {t('spatne.chyba')}
        </p>
      )}
    </>
  );
}

export default function Domu() {
  const { plan, setPlan, demo, obnov, ja } = useTablet();
  const ted = plan?.sim_cas ?? ja?.sim_cas;
  const p = rozdel(plan);
  const souhrnSmi = smi(p.jidlo.souhrn?.stav);

  // Odškrtnutí léku: hned v UI, pak na backend (409 = plán se změnil → načíst znovu).
  async function onVzato(veta, hodnota) {
    setPlan((x) => ({ ...x, vety: x.vety.map((v) => (v.id === veta.id ? { ...v, vzato: hodnota } : v)) }));
    if (demo) return;
    try {
      await apiVzato(veta.id, hodnota);
    } catch {
      obnov();
    }
  }

  return (
    <>
      {p.upozorneni && (
        <p className="plan-upozorneni" role="status">
          {p.upozorneni}
        </p>
      )}

      <Zmeny zmeny={p.zmeny} klic={plan?.schvaleno_at ?? ''} />

      {/* Sekce je vždy: událost s potvrzeným časem, jinak nejbližší věc z plánu, jinak „nic“. */}
      <section className="dalsi" aria-labelledby="dalsi-label">
        <span className={`nebe ${noc(ted) ? 'mesic' : 'slunce'}`} aria-hidden="true" />
        <p id="dalsi-label" className="dalsi-label">
          {t('dalsi.label')}
        </p>
        {p.dalsi ? (
          <>
            <p className="dalsi-cas">
              {cas(p.dalsi.cas ?? p.dalsi.od)}
              <span>{denText(p.dalsi.cas ?? p.dalsi.od, ted)}</span>
            </p>
            <p className="dalsi-co">{p.dalsi.nazev ?? p.dalsi.text}</p>
            {p.dalsi.nazev && <p className="dalsi-popis">{p.dalsi.text}</p>}
          </>
        ) : (
          <p className="dalsi-co">{t(p.meniSe ? 'dalsi.meniSe' : 'dalsi.nic')}</p>
        )}
      </section>

      <div className="menus">
        <Menu
          nadpis={t('menu.strava')}
          stav={p.jidlo.souhrn && <Stav ano={souhrnSmi}>{t(souhrnSmi === true ? 'jidlo.smite' : souhrnSmi === false ? 'jidlo.nesmite' : 'jidlo.zeptejteSe')}</Stav>}
        >
          {p.jidlo.souhrn && (
            <p className={`skupina-ted ${souhrnSmi === true ? 'ano' : souhrnSmi === false ? 'ne' : 'nevim'}`}>
              <Znacka ano={souhrnSmi} />
              {p.jidlo.souhrn.text}
            </p>
          )}
          {p.jidlo.pokyny.length > 0 && (
            <ul className="seznam">
              {p.jidlo.pokyny.map((v) => (
                <Polozka key={v.id ?? v.text} ano={smi(v.stav)} nazev={odKdy(v.od, ted)} stav={t(smi(v.stav) === false ? 'smi.ne' : smi(v.stav) ? 'smi.ano' : 'jidlo.zeptejteSe')}>
                  <p>{v.text}</p>
                </Polozka>
              ))}
            </ul>
          )}
          {p.strava.map((v) => (
            <div key={v.id ?? v.text} className="dieta">
              {v.od && <p className="radek-nazev">{odKdy(v.od, ted)}</p>}
              <p>{v.text}</p>
            </div>
          ))}
          <p className="pozn">{t('zeptejteSe')}</p>
        </Menu>

        <Menu nadpis={t('menu.leky')}>
          {p.skupinyLeku.length ? (
            <ol className="osa">
              {p.skupinyLeku.map((s) => (
                <li key={s.od ?? 'ted'} className={`osa-bod ${s.od ? '' : 'ted'}`}>
                  <p className="osa-cas">
                    {s.od ? cas(s.od) : t('cas.ted')} {s.od && <span>{denText(s.od, ted)}</span>}
                  </p>
                  <ul className="seznam">
                    {s.vety.map((v) => (
                      <Lek key={v.id ?? v.text} veta={v} onVzato={onVzato} />
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          ) : (
            <p className="pozn">{t('leky.zadne')}</p>
          )}
        </Menu>
      </div>

      <JeMiSpatne />
    </>
  );
}
