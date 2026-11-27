// Celý plán: všechno, co pacienta čeká, podle času a po dnech.
import { pacient } from '../pacient.js';
import { t } from '../i18n/index.js';
import { Znacka } from '../components.jsx';

export default function CelyPlan() {
  return (
    <>
      <div>
        <h1 className="nadpis">{t('plan.title')}</h1>
        <p className="podnadpis">{t('plan.subtitle')}</p>
      </div>

      {pacient.celyPlan.map((den) => (
        <section key={den.den} className="den" aria-label={den.den}>
          <h2 className="den-nadpis">{den.den}</h2>
          <ol className="den-body">
            {den.body.map((b) => (
              <li key={`${b.cas}-${b.zdroj[0]}`} className={`bod ${b.cas === 'Teď' ? 'ted' : ''}`}>
                <p className="bod-cas">
                  {b.cas}
                  {b.kdy && <span>{b.kdy}</span>}
                </p>
                {b.ano === null ? <span className="bod-tecka" aria-hidden="true" /> : <Znacka ano={b.ano} />}
                <div>
                  <p className="bod-typ">{t(`plan.typ.${b.typ}`)}</p>
                  <p className={b.ano === false ? 'bod-text ne' : 'bod-text'}>{b.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}
