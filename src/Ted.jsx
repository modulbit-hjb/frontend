// Teď (Celý plán dospělého, src/pages/CelyPlan.jsx): stav jídla (lačnění je bezpečnostní údaj, vždy
// nahoře) a všechno, co platí v okně ±2 h kolem „teď“ pacienta (src/plan.js TED_OKNO_MS, jeTed).
// Každá věta je jeden řádek: značka, krátký název, šedě kdy (začne / do kdy platí); celý text
// a Rozumím / Nerozumím po „Zobrazit více“.
import { t } from './i18n/index.js';
import { cas, den, jeTed, prvniVeta } from './plan.js';
import { PruhJidla, Vice, Znacka, smi } from './components.jsx';
import Reakce from './Reakce.jsx';

/** „Zítra 6:30“ / „6:30“ (dnes). */
function kdyKratce(iso, ted) {
  const d = den(iso, ted);
  return `${d === 'dnes' ? '' : `${d === 'zitra' ? t('den.zitra') : d} `}${cas(iso)}`;
}

function Radek({ v, ted, tedMs }) {
  const hotovo = v.vzato === true;
  const ano = hotovo ? true : smi(v.stav);
  const lek = v.oblast === 'leky' || v.lek;
  const kdy = v.cas ?? v.od;
  // Šedě vedle názvu: kdy to začne, jinak do kdy to platí.
  const kdyText = kdy && Date.parse(kdy) > tedMs ? kdyKratce(kdy, ted) : v.do ? t('cas.do', { cas: kdyKratce(v.do, ted).toLowerCase() }) : null;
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
  // Souhrn jídla je pruh nahoře, v seznamu není.
  const vety = p.vse.filter((v) => v !== p.jidlo.souhrn && jeTed(v, tedMs));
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
