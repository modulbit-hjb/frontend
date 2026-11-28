// Domů v dětském režimu (pacient je dítě, src/App.jsx místo Domu.jsx). Polštík dítě provede dnem:
// pozdrav → poslech → (plán se mění) → co se změnilo → jídlo a pití (velký obrázek, vždy nahoře) →
// cesta dne (zastávky s časem od „teď“ dál, mezi dny noc) → co ještě nevíme → hvězdičky za Rozumím →
// potřebuješ něco. Texty vět jsou od backendu (schválený dětský text), tady se jen řadí podle cas/od.
import { t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { cas, den, jeNoc, rozdel } from '../plan.js';
import { Menu, Zmeny, cilKarty, nahlasPlanu, nejiste, oblastiPlanu, smi } from '../components.jsx';
import CestaDne from '../CestaDne.jsx';
import Prehravac from '../Prehravac.jsx';
import ZavolatSestru from '../ZavolatSestru.jsx';
import Polstik, { PolstikRika } from '../Polstik.jsx';

function noc(ted) {
  const vynutit = new URLSearchParams(location.search).get('noc');
  return vynutit !== null ? vynutit === '1' : jeNoc(ted);
}

function pozdrav(ted, jeNocTed) {
  if (jeNocTed) return t('pozdrav.noc');
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ted ?? Date.now())));
  return t(h < 10 ? 'pozdrav.rano' : h < 18 ? 'pozdrav.den' : 'pozdrav.vecer');
}

// Talíř a hrnek s fajfkou / křížkem / otazníkem (význam nese i slovo vedle).
const ZNAK = { true: 'M7 12.5l3.2 3.2L17 9', false: 'M8 8l8 8M16 8l-8 8', null: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01' };

function JidloObrazek({ ano }) {
  return (
    <span className={`jidlo-obrazek ${ano === true ? 'ano' : ano === false ? 'ne' : 'nevim'}`} aria-hidden="true">
      <svg viewBox="0 0 64 48" className="jidlo-talir">
        <ellipse cx="24" cy="30" rx="20" ry="13" />
        <ellipse cx="24" cy="30" rx="12" ry="7.5" className="jidlo-talir-stred" />
        <path d="M50 17h10v14a5 5 0 0 1-5 5h0a5 5 0 0 1-5-5z" className="jidlo-hrnek" />
        <path d="M60 21h2a3 3 0 0 1 0 6h-2" className="jidlo-ucho" />
      </svg>
      <svg viewBox="0 0 24 24" className="jidlo-znak">
        <circle cx="12" cy="12" r="11" />
        <path d={ZNAK[ano]} />
      </svg>
    </span>
  );
}

/** Jídlo a pití: bezpečnostní údaj, vždy nahoře a velký. Nahoře jen „Teď můžeš / nemůžeš jíst“,
 *  podrobnosti (souhrn a pokyny na později) v rozbalovacím seznamu; v hlavičce kdy přijde změna. */
function Jidlo({ p, tedMs, ted }) {
  const souhrn = p.jidlo.souhrn;
  if (!souhrn) return null;
  const ano = smi(souhrn.stav);
  const pristi = p.jidlo.pokyny.find((v) => v.od && Date.parse(v.od) > tedMs);
  const kdyText = (iso) => {
    const d = den(iso, ted);
    return `${d === 'dnes' ? '' : `${d === 'zitra' ? t('den.zitra') : d} `}${cas(iso)}`;
  };
  return (
    <section className={`dite-jidlo ${ano === true ? 'ano' : ano === false ? 'ne' : 'nevim'}`} aria-labelledby="dite-jidlo-nadpis">
      <h2 id="dite-jidlo-nadpis" className="dite-nadpis-maly">
        {t('oblast.jidlo_piti')}
      </h2>
      <div className="dite-jidlo-hlavni">
        <JidloObrazek ano={ano} />
        <p className="dite-jidlo-slovo">{t(ano === true ? 'jidloDite.ano' : ano === false ? 'jidloDite.ne' : 'jidloDite.nevim')}</p>
      </div>
      <div className="dite-jidlo-vic">
        <Menu nadpis={t('jidloDite.vic')} stav={pristi && <span className="menu-pocet">{t('jidloDite.zmena', { kdy: kdyText(pristi.od).replace(/^\p{Lu}/u, (c) => c.toLowerCase()) })}</span>}>
          <ul className="dite-jidlo-pokyny">
            <li>
              <span>{souhrn.text}</span>
            </li>
            {p.jidlo.pokyny.map((v) => (
              <li key={v.id ?? v.text}>
                {v.od && Date.parse(v.od) > tedMs && <strong>{kdyText(v.od)}</strong>}
                <span>{v.text}</span>
              </li>
            ))}
          </ul>
        </Menu>
      </div>
    </section>
  );
}

/** Co ještě nevíme: obláčky s otazníkem. */
function Nevime({ vety }) {
  if (!vety.length) return null;
  return (
    <section className="dite-nevime" aria-labelledby="dite-nevime-nadpis">
      <h2 id="dite-nevime-nadpis" className="dite-nadpis-maly">
        {t('nevimeDite.nadpis')}
      </h2>
      <ul>
        {vety.map((v) => (
          <li key={v.id ?? v.text}>
            <a href="#/plan" onClick={() => (cilKarty.o = v.oblast)}>
              <span className="dite-otaznik" aria-hidden="true">
                ?
              </span>
              <span>{v.text}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Hvězdičky za „Rozumím“ u vět v Celém plánu. */
function Hvezdicky({ vety }) {
  const celkem = vety.length;
  if (!celkem) return null;
  const rozumi = vety.filter((v) => v.reakce === 'rozumim').length;
  const hotovo = rozumi === celkem;
  return (
    <a className={`hvezdicky ${hotovo ? 'hotovo' : ''}`} href="#/plan">
      <Polstik nalada={hotovo ? 'raduje' : 'stoji'} className="hvezdicky-polstik" />
      <span className="hvezdicky-text">
        <span className="hvezdicky-nadpis">{t(hotovo ? 'hvezdicky.hotovo' : 'hvezdicky.nadpis')}</span>
        <span className="hvezdicky-rada" aria-label={t('hvezdicky.pocet', { n: rozumi, celkem })}>
          {vety.map((v, i) => (
            <svg key={v.id} viewBox="0 0 24 24" className={i < rozumi ? 'plna' : ''} aria-hidden="true">
              <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9z" />
            </svg>
          ))}
        </span>
        {!hotovo && <span className="hvezdicky-popis">{t('hvezdicky.popis')}</span>}
      </span>
    </a>
  );
}

export default function DomuDite() {
  const { plan, ja } = useTablet();
  const ted = plan?.sim_cas ?? ja?.sim_cas;
  const tedMs = Date.parse(ted ?? '') || Date.now();
  const jeNocTed = noc(ted);
  const p = rozdel(plan);
  const nahlas = nahlasPlanu(p, oblastiPlanu(p));
  const sReakci = p.vse.filter((v) => v.id);
  const nevime = p.vse.filter((v) => nejiste(v) && v.oblast !== 'jidlo_piti');

  return (
    <>
      <PolstikRika nalada={jeNocTed ? 'spi' : 'mava'} className="pozdrav pozdrav-dite">
        <h1 className="nadpis">{pozdrav(ted, jeNocTed)}</h1>
        <p className="podnadpis">{t(jeNocTed ? 'domu.podnadpisNoc' : 'domu.podnadpis')}</p>
      </PolstikRika>

      {nahlas.length > 0 && (
        <section className="poslech poslech-dite" aria-labelledby="poslech-nadpis">
          <p id="poslech-nadpis" className="poslech-nadpis">
            {t('domu.poslechnout')}
          </p>
          <Prehravac id="domu" nazev={t('domu.poslechnout')} polozky={nahlas} />
        </section>
      )}

      {p.upozorneni && (
        <PolstikRika nalada="premysli" className="dite-upozorneni">
          <p role="status">{p.upozorneni}</p>
        </PolstikRika>
      )}

      <Zmeny zmeny={p.zmeny} klic={plan?.schvaleno_at ?? ''} />

      <Jidlo p={p} tedMs={tedMs} ted={ted} />

      <CestaDne p={p} ted={ted} dite jeNocTed={jeNocTed} />

      <Nevime vety={nevime} />

      <Hvezdicky vety={sReakci} />

      <ZavolatSestru />
    </>
  );
}
