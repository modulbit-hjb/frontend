// Celý plán v dětském režimu („Celý můj den“, src/App.jsx místo CelyPlan.jsx): stejná cesta dne jako
// v Můj den, jen rozšířená (src/CestaDne.jsx `rozsirena`): u Polštíka co je teď (okno ±2 h), pak věci
// s časem, na konci co ještě nevíme; u každé zastávky krátký název, celá věta po „Zobrazit více“
// a Rozumím / Nerozumím (hvězdička). Pod cestou Výsledky a Co už máš za sebou (src/Ted.jsx).
// Texty vět jsou od backendu (schválený dětský text).
import { t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { jeNoc, rozdel } from '../plan.js';
import { Zmeny, nahlasPlanu, oblastiPlanu } from '../components.jsx';
import Prehravac from '../Prehravac.jsx';
import { PolstikRika } from '../Polstik.jsx';
import CestaDne, { useCilCesty } from '../CestaDne.jsx';
import { Probehlo, Vysledky } from '../Ted.jsx';

const HVEZDA = 'M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9z';

function noc(ted) {
  const vynutit = new URLSearchParams(location.search).get('noc');
  return vynutit !== null ? vynutit === '1' : jeNoc(ted);
}

export default function CelyPlanDite() {
  const { plan, ja } = useTablet();
  const ted = plan?.sim_cas ?? ja?.sim_cas;
  const p = rozdel(plan);
  const nahlas = nahlasPlanu(p, oblastiPlanu(p));
  const sReakci = p.vse.filter((v) => v.id);
  const rozumi = sReakci.filter((v) => v.reakce === 'rozumim').length;

  useCilCesty(p); // klepnutí na zastávku v Můj den → dojet k té větě

  return (
    <>
      <PolstikRika nalada={rozumi && rozumi === sReakci.length ? 'raduje' : 'mava'} className="pozdrav pozdrav-dite">
        <h1 className="nadpis">{t('plan.title')}</h1>
        <p className="podnadpis">{t('plan.subtitle')}</p>
      </PolstikRika>

      {sReakci.length > 0 && (
        <div className="dite-pokrok" role="status" aria-label={t('hvezdicky.pocet', { n: rozumi, celkem: sReakci.length })}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={HVEZDA} />
          </svg>
          <span>
            {rozumi === sReakci.length ? t('hvezdicky.hotovo') : t('hvezdicky.pocet', { n: rozumi, celkem: sReakci.length })}
          </span>
        </div>
      )}

      {nahlas.length > 0 && <Prehravac id="plan" nazev={t('plan.title')} polozky={nahlas} upozornit />}

      {p.upozorneni && (
        <PolstikRika nalada="premysli" className="dite-upozorneni">
          <p role="status">{p.upozorneni}</p>
        </PolstikRika>
      )}

      <Zmeny zmeny={p.zmeny} klic={plan?.schvaleno_at ?? ''} />

      <CestaDne p={p} ted={ted} dite rozsirena jeNocTed={noc(ted)} />

      <Vysledky p={p} ted={ted} />

      <Probehlo p={p} ted={ted} />
    </>
  );
}
