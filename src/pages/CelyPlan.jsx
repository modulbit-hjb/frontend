// Celý plán (dospělý): nahoře Teď (src/Ted.jsx: stav jídla, lačnění je bezpečnostní údaj, a všechno,
// co platí v okně ±2 h) a Výsledky, přečtení celého plánu nahlas a co se změnilo; pod tím časová osa
// (src/CasovaOsa.jsx): jen co přijde, karty vedle sebe podle času, šipkami jde listovat. Dole
// Co už proběhlo (src/Ted.jsx).
// U každé věty „Rozumím“ / „Nerozumím“ (src/Reakce.jsx: jednodušší vysvětlení, po 3. pokusu sestra).
import { t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { cas, den, prvniVeta, rozdel } from '../plan.js';
import { Zmeny, nahlasPlanu, oblastiPlanu } from '../components.jsx';
import Ted, { Probehlo, Vysledky } from '../Ted.jsx';
import Prehravac from '../Prehravac.jsx';
import CasovaOsa from '../CasovaOsa.jsx';

export default function CelyPlan() {
  const { plan, ja } = useTablet();
  const ted = plan?.sim_cas ?? ja?.sim_cas;
  const tedMs = Date.parse(ted ?? '') || Date.now();
  const p = rozdel(plan);
  const nahlas = nahlasPlanu(p, oblastiPlanu(p));

  // Stav jídla nahoře; pod ním nejbližší změna („Od 0:00 · Zítra: Nejíst od půlnoci“).
  const pristi = p.jidlo.pokyny.find((v) => v.od && Date.parse(v.od) > tedMs);
  const denText = (iso) => {
    const d = den(iso, ted);
    return d === 'dnes' ? '' : ` · ${d === 'zitra' ? t('den.zitra') : d}`;
  };
  const detailJidla = pristi ? `${t('cas.od', { cas: cas(pristi.od) })}${denText(pristi.od)}: ${pristi.nazev ?? prvniVeta(pristi.text)}` : null;

  return (
    <>
      <div className="plan-hlava">
        <h1 className="nadpis">{t('plan.title')}</h1>
        <p className="podnadpis">{t('plan.subtitle')}</p>
      </div>

      {p.upozorneni && (
        <p className="plan-upozorneni" role="status">
          {p.upozorneni}
        </p>
      )}

      <Ted p={p} ted={ted} detailJidla={detailJidla} />

      <Vysledky p={p} ted={ted} />

      {nahlas.length > 0 && <Prehravac id="plan" nazev={t('plan.title')} polozky={nahlas} upozornit />}

      <Zmeny zmeny={p.zmeny} klic={plan?.schvaleno_at ?? ''} />

      <CasovaOsa p={p} ted={ted} />

      <Probehlo p={p} ted={ted} />
    </>
  );
}
