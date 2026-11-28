// Celý plán (dospělý): nahoře stav jídla (lačnění je bezpečnostní údaj, vždy vidět), přečtení celého
// plánu nahlas a co se změnilo; pod tím časová osa (src/CasovaOsa.jsx): karty vět vedle sebe podle
// času, pás se sám nastaví na „Teď“, šipkami jde listovat. U každé karty celá věta a „Rozumím“ /
// „Nerozumím“ (src/Reakce.jsx: jednodušší vysvětlení, po 3. pokusu „Zavolat sestru“).
import { t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { cas, den, prvniVeta, rozdel } from '../plan.js';
import { PruhJidla, Zmeny, nahlasPlanu, oblastiPlanu, smi } from '../components.jsx';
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

      {p.jidlo.souhrn && <PruhJidla ano={smi(p.jidlo.souhrn.stav)} detail={detailJidla} />}

      {nahlas.length > 0 && <Prehravac id="plan" nazev={t('plan.title')} polozky={nahlas} upozornit />}

      <Zmeny zmeny={p.zmeny} klic={plan?.schvaleno_at ?? ''} />

      <CasovaOsa p={p} ted={ted} />
    </>
  );
}
