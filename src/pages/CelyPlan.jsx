// Celý plán: všechny věty plánu po oblastech v pevném pořadí, nahoře co se změnilo.
import { t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { OBLASTI, cas, den, rozdel } from '../plan.js';
import { Znacka, smi } from '../components.jsx';

export default function CelyPlan() {
  const { plan, ja } = useTablet();
  const ted = plan?.sim_cas ?? ja?.sim_cas;
  const p = rozdel(plan);

  // Čas u věty: kdy událost proběhne (cas), nebo odkdy pokyn platí (od).
  const kdy = (v) => {
    const iso = v.cas ?? v.od;
    if (!iso) return null;
    const d = den(iso, ted);
    return { cas: cas(iso), den: d === 'dnes' ? null : d === 'zitra' ? t('den.zitra') : d };
  };

  return (
    <>
      <div>
        <h1 className="nadpis">{t('plan.title')}</h1>
        <p className="podnadpis">{t('plan.subtitle')}</p>
      </div>

      {p.upozorneni && (
        <p className="plan-upozorneni" role="status">
          {p.upozorneni}
        </p>
      )}

      {p.zmeny.length > 0 && (
        <section className="zmeny" aria-labelledby="zmeny-plan">
          <h2 id="zmeny-plan">{t('zmeny.nadpis')}</h2>
          <ul>
            {p.zmeny.map((z) => (
              <li key={z.id ?? z.text}>{z.text}</li>
            ))}
          </ul>
        </section>
      )}

      {OBLASTI.map((o) => {
        const vety = p.vse.filter((v) => v.oblast === o);
        if (!vety.length) return null;
        return (
          <section key={o} className="den" aria-label={t(`oblast.${o}`)}>
            <h2 className="den-nadpis">{t(`oblast.${o}`)}</h2>
            <ol className="den-body">
              {vety.map((v) => {
                const k = kdy(v);
                const ano = smi(v.stav);
                return (
                  <li key={v.id ?? v.text} className="bod">
                    <p className="bod-cas">
                      {k?.cas ?? ''}
                      {k?.den && <span>{k.den}</span>}
                    </p>
                    <Znacka ano={ano} />
                    <p className={ano === false ? 'bod-text ne' : 'bod-text'}>{v.text}</p>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </>
  );
}
