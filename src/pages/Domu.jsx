// Domů: pozdrav + poslechnout plán → (plán se mění) → co se změnilo → další vás čeká (za kolik,
// + co potom) → plán stravy (velký, vždy otevřený) → na první pohled (dlaždice oblastí, klepnutí
// otevře kartu v Celém plánu) → léky → potřebujete něco (zavolat sestru) → odkaz na celý plán.
// „Je mi špatně“ plave nad navigací na všech stránkách (src/JeMiSpatne.jsx).
// Všechno z GET /api/pacient/plan (src/tablet.jsx). Text vět je od backendu, schválený sestrou.
import { jeDite, t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { cas, den, hodina, jeNoc, prvniVeta, rozdel } from '../plan.js';
import { Ikona, IKONY_OBLASTI, Lek, Menu, PruhJidla, Vice, Zmeny, cilKarty, nahlasPlanu, nejiste, nevimeText, oblastiPlanu, smi } from '../components.jsx';
import Prehravac from '../Prehravac.jsx';
import ZavolatSestru from '../ZavolatSestru.jsx';
import Polstik, { PolstikRika } from '../Polstik.jsx';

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

/** Pozdrav podle hodiny v čase pacienta. */
function pozdrav(ted) {
  const h = hodina(ted);
  if (h >= 5 && h < 10) return t('pozdrav.rano');
  if (h >= 10 && h < 18) return t('pozdrav.den');
  if (h >= 18 && h < 22) return t('pozdrav.vecer');
  return t('pozdrav.noc');
}

/** „Zítra 6:30“ / „6:30“ (dnes). */
const kdyKratce = (iso, ted) => (den(iso, ted) === 'dnes' ? cas(iso) : `${denText(iso, ted)} ${cas(iso)}`);

/** Za jak dlouho (vůči „teď“ pacienta): „45 min“, „10 h 30 min“. Nad 2 dny nic (stačí den). */
function zaKolik(iso, ted) {
  const min = Math.round((Date.parse(iso) - Date.parse(ted)) / 60000);
  if (!(min > 0) || min >= 48 * 60) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

// Na první pohled: oblasti, které nemají vlastní blok na Domů (jídlo, dieta a léky ano).
const BEZ_DLAZDICE = new Set(['jidlo_piti', 'dieta', 'leky']);

/** Dlaždice oblasti: ikona, název a to hlavní (nejbližší věc s časem, jinak první věta). */
function Dlazdice({ o, vety, tedMs, ted }) {
  const jiste = vety.filter((v) => !nejiste(v));
  const kdy = (v) => Date.parse(v.cas ?? v.od ?? '');
  const pozdeji = jiste.filter((v) => kdy(v) > tedMs).sort((a, b) => kdy(a) - kdy(b));
  const hlavni = pozdeji[0] ?? jiste[0] ?? vety[0];
  const sede = !jiste.length;
  const dalsich = vety.length - 1;
  return (
    <li>
      <a className={`dlazdice ${sede ? 'nejiste' : ''}`} href="#/plan" onClick={() => (cilKarty.o = o)}>
        <Ikona className="dlazdice-ikona" d={IKONY_OBLASTI[o]} />
        <span className="dlazdice-nazev">{t(`oblast.${o}`)}</span>
        <span className="dlazdice-co">
          {sede ? (
            <>
              <span className="bod-otaznik" aria-hidden="true">?</span> <strong>{nevimeText(hlavni)}</strong>
              {hlavni.nazev && ` · ${hlavni.nazev}`}
            </>
          ) : pozdeji[0] ? (
            <>
              <strong>{kdyKratce(hlavni.cas ?? hlavni.od, ted)}</strong> · {hlavni.nazev ?? prvniVeta(hlavni.text)}
            </>
          ) : (
            prvniVeta(hlavni.text)
          )}
        </span>
        {dalsich > 0 && <span className="dlazdice-vic">{t('prehled.dalsi', { n: dalsich })}</span>}
      </a>
    </li>
  );
}

export default function Domu() {
  const { plan, setPlan, demo, obnov, ja } = useTablet();
  const ted = plan?.sim_cas ?? ja?.sim_cas;
  const p = rozdel(plan);
  const souhrnSmi = smi(p.jidlo.souhrn?.stav);
  const tedMs = Date.parse(ted ?? '') || Date.now();

  // „Potom“: další věci s časem po té, co je v „Další vás čeká“ (bez jídla a diety, ty jsou níž).
  // Jen stav `ano` (proběhne / vezměte si): u `ne` by samotný název („Ramipril 5 mg“) zněl
  // jako pokyn vzít si lék, který se ve skutečnosti pozastavuje.
  const kdyMs = (v) => Date.parse(v.cas ?? v.od ?? '');
  const potom = p.vse
    .filter((v) => v !== p.dalsi && v.stav === 'ano' && v.oblast !== 'jidlo_piti' && v.oblast !== 'dieta' && kdyMs(v) > tedMs)
    .sort((a, b) => kdyMs(a) - kdyMs(b))
    .slice(0, 3);

  // Léky, které sestra odškrtává: kolik už je vzato (jen věty s `vzato !== null`).
  const kOdskrtnuti = p.skupinyLeku.flatMap((s) => s.vety).filter((v) => v.vzato !== null && v.vzato !== undefined);
  const vzatoLeku = kOdskrtnuti.filter((v) => v.vzato).length;

  // Pokrok z Celého plánu (Rozumím u vět).
  const sReakci = p.vse.filter((v) => v.id);

  // Oblasti plánu (stejné pořadí jako Celý plán) → přehrávač celého plánu a dlaždice.
  const oblasti = oblastiPlanu(p);
  const nahlas = nahlasPlanu(p, oblasti);
  // Příprava k operaci bez premedikace (ta je v Lécích).
  const dlazdice = oblasti
    .filter(({ o }) => !BEZ_DLAZDICE.has(o))
    .map(({ o, vety }) => ({ o, vety: o === 'priprava' ? vety.filter((v) => !v.lek) : vety }))
    .filter(({ vety }) => vety.length);
  const za = p.dalsi && zaKolik(p.dalsi.cas ?? p.dalsi.od, ted);
  const rozumi = sReakci.filter((v) => v.reakce === 'rozumim').length;

  // Pod velkým „Teď smíte / nesmíte“ text souhrnu, jen když neříká totéž („Teď nesmíte jíst.“).
  const souhrnText = p.jidlo.souhrn?.text;
  const detailJidla = souhrnText && !/^teď\b/i.test(souhrnText) ? souhrnText : null;

  // Dětský režim: Polštík dítě přivítá (v noci spí) a ukazuje, co přijde.
  const dite = jeDite();
  const jeNocTed = noc(ted);

  return (
    <>
      {dite ? (
        <PolstikRika nalada={jeNocTed ? 'spi' : 'mava'} className="pozdrav pozdrav-dite">
          <h1 className="nadpis">{pozdrav(ted)}</h1>
          <p className="podnadpis">{t(jeNocTed ? 'domu.podnadpisNoc' : 'domu.podnadpis')}</p>
        </PolstikRika>
      ) : (
        <div className="pozdrav">
          <h1 className="nadpis">{pozdrav(ted)}</h1>
          <p className="podnadpis">{t('domu.podnadpis')}</p>
        </div>
      )}

      {nahlas.length > 0 && (
        <section className="poslech" aria-labelledby="poslech-nadpis">
          <p id="poslech-nadpis" className="poslech-nadpis">
            {t('domu.poslechnout')}
          </p>
          <Prehravac id="domu" nazev={t('domu.poslechnout')} polozky={nahlas} pomaleji />
        </section>
      )}

      {p.upozorneni && (
        <p className="plan-upozorneni" role="status">
          {p.upozorneni}
        </p>
      )}

      <Zmeny zmeny={p.zmeny} klic={plan?.schvaleno_at ?? ''} />

      {/* Sekce je vždy: událost s potvrzeným časem, jinak nejbližší věc z plánu, jinak „nic“. */}
      <section className="dalsi" aria-labelledby="dalsi-label">
        <span className={`nebe ${jeNocTed ? 'mesic' : 'slunce'}`} aria-hidden="true" />
        {dite && p.dalsi && <Polstik nalada="ukazuje" className="dalsi-polstik" />}
        <p id="dalsi-label" className="dalsi-label">
          {t('dalsi.label')}
        </p>
        {p.dalsi ? (
          <>
            <p className="dalsi-cas">
              {cas(p.dalsi.cas ?? p.dalsi.od)}
              <span>{denText(p.dalsi.cas ?? p.dalsi.od, ted)}</span>
            </p>
            {za && <p className="dalsi-za">{t('dalsi.za', { kolik: za })}</p>}
            <p className="dalsi-co">{p.dalsi.nazev ?? p.dalsi.text}</p>
            {p.dalsi.nazev && (
              <Vice className="dalsi-popis">
                {p.dalsi.text}
              </Vice>
            )}
          </>
        ) : (
          <p className="dalsi-co">{t(p.meniSe ? 'dalsi.meniSe' : 'dalsi.nic')}</p>
        )}
        {potom.length > 0 && (
          <div className="potom">
            <p className="potom-label">{t('dalsi.potom')}</p>
            <ol className="potom-seznam">
              {potom.map((v) => (
                <li key={v.id ?? v.text}>
                  <span className="potom-cas">{kdyKratce(v.cas ?? v.od, ted)}</span>
                  <span className="potom-co">{v.nazev ?? prvniVeta(v.text)}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* Plán stravy: vždy otevřený a velký. Lačnění je bezpečnostní údaj, nesmí být schované. */}
      <section className="strava" aria-labelledby="strava-nadpis">
        <h2 id="strava-nadpis" className="strava-nadpis">
          {t('menu.strava')}
        </h2>
        {p.jidlo.souhrn && <PruhJidla ano={souhrnSmi} detail={detailJidla} velky />}
        {p.jidlo.pokyny.length > 0 && (
          <ul className="seznam">
            {p.jidlo.pokyny.map((v) => (
              // Bez značky a bez „Teď … Nesmíte“ (to říká pruh nahoře). Čas jen u pokynu, který začne později.
              <li key={v.id ?? v.text} className={`polozka bez-znacky ${smi(v.stav) === true ? 'ano' : smi(v.stav) === false ? 'ne' : 'nevim'}`}>
                <div className="polozka-text">
                  {v.od && Date.parse(v.od) > tedMs && <p className="radek-nazev">{odKdy(v.od, ted)}</p>}
                  <Vice>{v.text}</Vice>
                </div>
              </li>
            ))}
          </ul>
        )}
        {/* Dieta pod lačněním: vidět je jen „Dieta“, text až po „Zobrazit více“. */}
        {p.strava.map((v) => (
          <div key={v.id ?? v.text} className="dieta">
            <Vice skryte nahled={<p className="radek-nazev">{t('oblast.dieta')}{v.od ? ` · ${odKdy(v.od, ted)}` : ''}</p>}>
              {v.text}
            </Vice>
          </div>
        ))}
        <p className="pozn">{t('zeptejteSe')}</p>
      </section>

      {dlazdice.length > 0 && (
        <section className="prehled" aria-labelledby="prehled-nadpis">
          <h2 id="prehled-nadpis" className="prehled-nadpis">
            {t('prehled.nadpis')}
          </h2>
          <ul className="dlazdice-mrizka">
            {dlazdice.map(({ o, vety }) => (
              <Dlazdice key={o} o={o} vety={vety} tedMs={tedMs} ted={ted} />
            ))}
          </ul>
        </section>
      )}

      <div className="menus">
        <Menu
          nadpis={t('menu.leky')}
          stav={kOdskrtnuti.length > 0 && <span className="menu-pocet">{t('leky.vzato', { n: vzatoLeku, celkem: kOdskrtnuti.length })}</span>}
        >
          {p.skupinyLeku.length ? (
            <ol className="osa">
              {p.skupinyLeku.map((s) => (
                <li key={s.od ?? 'ted'} className={`osa-bod ${s.od ? '' : 'ted'}`}>
                  <p className="osa-cas">
                    {s.od ? cas(s.od) : t('cas.ted')} {s.od && <span>{denText(s.od, ted)}</span>}
                  </p>
                  <ul className="seznam">
                    {s.vety.map((v) => (
                      <Lek key={v.id ?? v.text} veta={v} />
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

      <ZavolatSestru />

      {/* Odkaz na Celý plán s pokrokem „Rozumíte X z Y“ */}
      <a className="na-plan" href="#/plan">
        <span className="na-plan-text">
          <span className="na-plan-nadpis">{t('domu.celyPlan')}</span>
          {sReakci.length > 0 && <span className="na-plan-pokrok">{t('plan.pokrok', { n: rozumi, celkem: sReakci.length })}</span>}
        </span>
        <span className="na-plan-sipka" aria-hidden="true" />
        {sReakci.length > 0 && (
          <span className="pokrok-pruh" aria-hidden="true">
            <span style={{ width: `${(rozumi / sReakci.length) * 100}%` }} />
          </span>
        )}
      </a>
    </>
  );
}
