// Domů: další vás čeká (vždy úplně první: za kolik, + co potom) → (plán se mění) → plán stravy (malý:
// teď smíte / nesmíte, pod tím jeden řádek na pokyn) → co se změnilo → poslechnout plán → před operací
// (věty Přípravy k operaci) → na první pohled (dlaždice oblastí, klepnutí otevře kartu v Celém plánu) →
// léky → zeptejte se (otázka vlastními slovy, odpověď = věty schváleného plánu, src/ZeptatSe.jsx) →
// potřebujete něco (zavolat sestru) → odkaz na celý plán. Pozdrav je jen pro čtečku obrazovky (h1).
// Všechno, co platí teď, je pohromadě v Celém plánu (src/Ted.jsx).
// „Je mi špatně“ plave nad navigací na všech stránkách (src/JeMiSpatne.jsx).
// Všechno z GET /api/pacient/plan (src/tablet.jsx). Text vět je od backendu, schválený sestrou.
import { jeDite, t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { cas, den, hodina, jeNoc, prvniVeta, rozdel } from '../plan.js';
import { Ikona, IKONY_OBLASTI, Kratce, Lek, Menu, PruhJidla, Vice, Zmeny, Znacka, cilKarty, nahlasPlanu, nejiste, nevimeText, oblastiPlanu, smi } from '../components.jsx';
import Prehravac from '../Prehravac.jsx';
import ZavolatSestru from '../ZavolatSestru.jsx';
import ZeptatSe from '../ZeptatSe.jsx';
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
  return t(h ? (m ? 'dalsi.hmin' : 'dalsi.h') : 'dalsi.min', { h, m });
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

  const kdyMs = (v) => Date.parse(v.cas ?? v.od ?? '');
  const dalsi = p.dalsi;

  // „Potom“: věci s časem až po „Další vás čeká“ (ať pod 7:30 nestojí 6:30), bez jídla a diety.
  // Jen stav `ano` (proběhne / vezměte si): u `ne` by samotný název („Ramipril 5 mg“) zněl
  // jako pokyn vzít si lék, který se ve skutečnosti pozastavuje.
  const potomOd = dalsi ? kdyMs(dalsi) : tedMs;
  const potom = p.vse
    .filter((v) => v !== dalsi && v.stav === 'ano' && v.oblast !== 'jidlo_piti' && v.oblast !== 'dieta' && kdyMs(v) > potomOd)
    .sort((a, b) => kdyMs(a) - kdyMs(b))
    .slice(0, 3);

  // Léky, které sestra odškrtává: kolik už je vzato (jen věty s `vzato !== null`).
  const { skupinyLeku } = p;
  const kOdskrtnuti = skupinyLeku.flatMap((s) => s.vety).filter((v) => v.vzato !== null && v.vzato !== undefined);
  const vzatoLeku = kOdskrtnuti.filter((v) => v.vzato).length;

  // Oblasti plánu (stejné pořadí jako Celý plán) → přehrávač celého plánu a dlaždice.
  const oblasti = oblastiPlanu(p);
  const nahlas = nahlasPlanu(p, oblasti);
  // Před operací: celá oblast Příprava k operaci (i premedikace, ta je navíc v Lécích), seřazená podle času.
  const priprava = p.vse.filter((v) => v.oblast === 'priprava').sort((a, b) => (kdyMs(a) || Infinity) - (kdyMs(b) || Infinity));
  // Dlaždice: Příprava k operaci má vlastní blok „Před operací“.
  const dlazdice = oblasti
    .filter(({ o }) => !BEZ_DLAZDICE.has(o) && o !== 'priprava')
    .filter(({ vety }) => vety.length);
  const za = dalsi && zaKolik(dalsi.cas ?? dalsi.od, ted);

  // Pod „Teď smíte / nesmíte“ text souhrnu, jen když neříká totéž („Teď nesmíte jíst.“).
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
        <div className="pozdrav sr-only">
          <h1 className="nadpis">{pozdrav(ted)}</h1>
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

      {/* Sekce je vždy: událost s potvrzeným časem, jinak nejbližší věc z plánu, jinak „nic“. */}
      <section className="dalsi" aria-labelledby="dalsi-label">
        <span className={`nebe ${jeNocTed ? 'mesic' : 'slunce'}`} aria-hidden="true" />
        {dite && dalsi && <Polstik nalada="ukazuje" className="dalsi-polstik" />}
        <p id="dalsi-label" className="dalsi-label">
          {t('dalsi.label')}
        </p>
        {dalsi ? (
          <>
            <p className="dalsi-cas">
              {cas(dalsi.cas ?? dalsi.od)}
              <span>{denText(dalsi.cas ?? dalsi.od, ted)}</span>
            </p>
            {za && <p className="dalsi-za">{t('dalsi.za', { kolik: za })}</p>}
            <Kratce v={dalsi} className="dalsi-co" />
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

      {p.upozorneni && (
        <p className="plan-upozorneni" role="status">
          {p.upozorneni}
        </p>
      )}

      {/* Plán stravy: malý. „Teď smíte / nesmíte“ (lačnění je bezpečnostní údaj, nesmí být schované),
          pod tím jeden řádek na pokyn, celý text po „Zobrazit více“. */}
      <section className="strava" aria-labelledby="strava-nadpis">
        <h2 id="strava-nadpis" className="strava-nadpis">
          {t('menu.strava')}
        </h2>
        {p.jidlo.souhrn && <PruhJidla ano={souhrnSmi} detail={detailJidla} />}
        {(p.jidlo.pokyny.length > 0 || p.strava.length > 0) && (
          <ul className="seznam">
            {p.jidlo.pokyny.map((v) => (
              <li key={v.id ?? v.text} className={`polozka bez-znacky ${smi(v.stav) === true ? 'ano' : smi(v.stav) === false ? 'ne' : 'nevim'}`}>
                {/* Pokyn, který začne později: „Od 0:00 · Zítra · Nejíst od půlnoci“; co platí už teď, jen název. */}
                <Vice skryte nahled={<p className="radek-nazev">{v.od && Date.parse(v.od) > tedMs ? `${odKdy(v.od, ted)} · ` : ''}{v.nazev ?? prvniVeta(v.text)}</p>}>
                  {v.text}
                </Vice>
              </li>
            ))}
            {p.strava.map((v) => (
              <li key={v.id ?? v.text} className="polozka bez-znacky">
                <Vice skryte nahled={<p className="radek-nazev">{t('oblast.dieta')}{v.od ? ` · ${odKdy(v.od, ted)}` : ''}{v.nazev ? ` · ${v.nazev}` : ''}</p>}>
                  {v.text}
                </Vice>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Zmeny zmeny={p.zmeny} klic={plan?.schvaleno_at ?? ''} />

      {nahlas.length > 0 && (
        <section className="poslech" aria-labelledby="poslech-nadpis">
          <p id="poslech-nadpis" className="poslech-nadpis">
            {t('domu.poslechnout')}
          </p>
          <Prehravac id="domu" nazev={t('domu.poslechnout')} polozky={nahlas} pomaleji />
        </section>
      )}

      {/* Před operací (#13): věty oblasti Příprava k operaci (příprava, cennosti, souhlas, premedikace)
          jako jeden seznam. Jen z plánu, nic nepřidává; značka podle `stav` od backendu. */}
      {priprava.length > 0 && (
        <section className="pred-operaci" aria-labelledby="pred-operaci-nadpis">
          <h2 id="pred-operaci-nadpis" className="pred-operaci-nadpis">
            <Ikona className="pred-operaci-ikona" d={IKONY_OBLASTI.priprava} />
            {t('predOperaci.nadpis')}
          </h2>
          <ul className="seznam">
            {priprava.map((v) => (
              <li key={v.id ?? v.text} className={`polozka ${smi(v.stav) === true ? 'ano' : smi(v.stav) === false ? 'ne' : 'nevim'}`}>
                <Znacka ano={smi(v.stav)} male />
                <Vice
                  skryte
                  nahled={
                    <p className="radek-nazev">
                      {(v.cas ?? v.od) && Date.parse(v.cas ?? v.od) > tedMs ? `${kdyKratce(v.cas ?? v.od, ted)} · ` : ''}
                      {v.nazev ?? prvniVeta(v.text)}
                    </p>
                  }
                >
                  {v.text}
                </Vice>
              </li>
            ))}
          </ul>
        </section>
      )}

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
          {skupinyLeku.length ? (
            <ol className="osa">
              {skupinyLeku.map((s) => (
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

      <ZeptatSe />

      <ZavolatSestru />
    </>
  );
}
