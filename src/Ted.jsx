// Seznamy na Celém plánu dospělého (src/pages/CelyPlan.jsx), Výsledky a Co už proběhlo i u dítěte
// (src/pages/CelyPlanDite.jsx):
//  - Teď: stav jídla (lačnění je bezpečnostní údaj, vždy nahoře) a všechno, co platí v okně ±2 h
//    kolem „teď“ pacienta (src/plan.js TED_OKNO_MS, jeTed), kromě výsledků,
//  - Výsledky: všechny výsledky, nejnovější nahoře, co ještě nevíme na konci,
//  - Co už proběhlo (dole pod osou): co skončilo dřív než okno Teď, nejnovější nahoře.
// Každá věta je jeden řádek: značka, krátký název, šedě kdy; celý text a Rozumím / Nerozumím
// po „Zobrazit více“.
import { t } from './i18n/index.js';
import { cas, den, jeTed, nejiste, prvniVeta } from './plan.js';
import { PruhJidla, StitekZmeny, Vice, Znacka, smi } from './components.jsx';
import Reakce from './Reakce.jsx';

/** „Zítra 6:30“ / „6:30“ (dnes). */
function kdyKratce(iso, ted) {
  const d = den(iso, ted);
  return `${d === 'dnes' ? '' : `${d === 'zitra' ? t('den.zitra') : d} `}${cas(iso)}`;
}

function Radek({ v, ted, tedMs, probehlo = false }) {
  const hotovo = v.vzato === true;
  const ano = hotovo ? true : smi(v.stav);
  const lek = v.oblast === 'leky' || v.lek;
  const kdy = v.cas ?? v.od;
  // Šedě vedle názvu: u výsledku kdy je, u proběhlého kdy to bylo, jinak kdy to začne,
  // jinak do kdy to platí.
  const kdyText =
    v.oblast === 'vysledky' ? v.kdy && kdyKratce(v.kdy, ted)
    : probehlo ? (v.kdy ?? v.cas ?? v.do) && kdyKratce(v.kdy ?? v.cas ?? v.do, ted)
    : kdy && Date.parse(kdy) > tedMs ? kdyKratce(kdy, ted)
    : v.do ? t('cas.do', { cas: kdyKratce(v.do, ted).toLowerCase() })
    : null;
  // U léku jen „Neberte“ / „Zeptejte se“ / „Vzato“; fajfka sama říká, že platí.
  const stav = hotovo ? t('lek.vzato') : lek && ano !== true ? t(ano === false ? 'lek.neberte' : 'lek.zeptejteSe') : null;
  const kratky = v.nazev ?? prvniVeta(v.text);
  return (
    <li className={`ted-radek ${hotovo ? 'hotovo' : ''}`} id={v.id ? `veta-${v.id}` : undefined}>
      <Znacka ano={ano} male />
      <Vice
        skryte
        nahled={
          <p className="radek-hlava">
            <span className="radek-nazev">
              <StitekZmeny v={v} />
              {v.oblast === 'dieta' ? `${t('oblast.dieta')}: ${kratky}` : kratky}
              {kdyText && <span className="ted-cas"> {kdyText}</span>}
            </span>
            {stav && <span className={ano === false ? 'stav-ne' : 'stav-nevim'}>{stav}</span>}
          </p>
        }
      >
        {kratky !== v.text && <p>{v.text}</p>}
        {v.id && <Reakce veta={v} />}
      </Vice>
    </li>
  );
}

/**
 * @param p   rozdel(plan)
 * @param ted „teď“ pacienta (sim_cas)
 * @param detailJidla text pod „Teď smíte / nesmíte“ (nejbližší změna jídla)
 */
export default function Ted({ p, ted, detailJidla }) {
  const tedMs = Date.parse(ted ?? '') || Date.now();
  // Souhrn jídla je pruh nahoře, v seznamu není. Výsledky mají vlastní blok (Vysledky).
  const vety = p.vse.filter((v) => v !== p.jidlo.souhrn && v.oblast !== 'vysledky' && jeTed(v, tedMs));
  return (
    <section className="ted" aria-labelledby="ted-nadpis">
      <h2 id="ted-nadpis" className="ted-nadpis">
        {t('cas.ted')}
      </h2>
      {p.jidlo.souhrn && <PruhJidla ano={smi(p.jidlo.souhrn.stav)} detail={detailJidla} />}
      {vety.length > 0 && (
        <ul className="ted-seznam">
          {vety.map((v) => (
            <Radek key={v.id ?? v.text} v={v} ted={ted} tedMs={tedMs} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Výsledky: nejnovější nahoře, co ještě nevíme na konci. Bez výsledků se blok neukáže. */
export function Vysledky({ p, ted }) {
  const tedMs = Date.parse(ted ?? '') || Date.now();
  const kdy = (v) => Date.parse(v.kdy ?? '') || 0;
  const vysledky = p.vse.filter((v) => v.oblast === 'vysledky');
  const vety = [...vysledky.filter((v) => !nejiste(v)).sort((a, b) => kdy(b) - kdy(a)), ...vysledky.filter(nejiste)];
  if (!vety.length) return null;
  return (
    <section className="ted vysledky" aria-labelledby="vysledky-nadpis">
      <h2 id="vysledky-nadpis" className="ted-nadpis">
        {t('oblast.vysledky')}
      </h2>
      <ul className="ted-seznam">
        {vety.map((v) => (
          <Radek key={v.id ?? v.text} v={v} ted={ted} tedMs={tedMs} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Co už proběhlo: věty, které nejsou teď (okno ±2 h), nezačnou později a víme o nich (bez výsledků,
 * ty mají vlastní blok). Nejnovější nahoře. Bez nich se blok neukáže.
 */
export function Probehlo({ p, ted }) {
  const tedMs = Date.parse(ted ?? '') || Date.now();
  const kdy = (v) => Date.parse(v.kdy ?? v.cas ?? v.do ?? '') || 0;
  const vety = p.vse
    .filter((v) => v.oblast !== 'vysledky' && !nejiste(v) && !jeTed(v, tedMs) && !(Date.parse(v.cas ?? v.od ?? '') > tedMs))
    .sort((a, b) => kdy(b) - kdy(a));
  if (!vety.length) return null;
  return (
    <section className="ted probehlo" aria-labelledby="probehlo-nadpis">
      <h2 id="probehlo-nadpis" className="ted-nadpis">
        {t('plan.probehlo')}
      </h2>
      <ul className="ted-seznam">
        {vety.map((v) => (
          <Radek key={v.id ?? v.text} v={v} ted={ted} tedMs={tedMs} probehlo />
        ))}
      </ul>
    </section>
  );
}
