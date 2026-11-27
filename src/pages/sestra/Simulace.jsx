// Simulace pro demo a porotu: výběr pacienta, posuvník času, krokování po událostech.
// Čas se ukládá na serveru u pacienta, takže tablet pacienta ho hned dožene.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { detailPacienta, nastavitCas, seznamPacientu } from '../../api.js';
import { useLive } from '../../live.js';
import CasOvladani from './CasOvladani.jsx';
import { HlavniObrazovka } from '../../components/plan/PlanKarty.jsx';
import Icon from '../../components/Icon.jsx';

export default function Simulace() {
  const { data: pacienti = [] } = useLive(() => seznamPacientu(), { interval: 10000 });
  const [vybrany, setVybrany] = useState('');
  const id = vybrany || pacienti[0]?.id;
  const { data: detail, setData } = useLive(() => (id ? detailPacienta(id) : Promise.resolve(null)), { interval: 5000, ws: true, deps: [id] });
  const [busy, setBusy] = useState(false);

  if (!pacienti.length) {
    return (
      <div className="stranka">
        <h1>Simulace</h1>
        <p>
          Nejdřív nahrajte pacienty v <Link to="/sestra">seznamu</Link>.
        </p>
      </div>
    );
  }

  async function zmen(iso) {
    setBusy(true);
    setData(await nastavitCas(id, iso));
    setBusy(false);
  }

  const plan = detail?.koncept ?? detail?.schvaleny;

  return (
    <div className="stranka">
      <div className="stranka-head">
        <h1>Simulace času</h1>
        <label className="pole pole-inline">
          <span>Pacient</span>
          <select value={id} onChange={(e) => setVybrany(e.target.value)}>
            {pacienti.map((p) => (
              <option key={p.id} value={p.id}>
                {p.pokoj ? `${p.pokoj} · ` : ''}
                {p.jmeno}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="hint">Aplikace v čase T zná jen údaje zapsané do T. Posuňte čas a sledujte, jak se plán mění.</p>

      {detail && (
        <>
          <section className="box cas-box">
            <CasOvladani simCas={detail.pacient.sim_cas} body={detail.casove_body} onChange={zmen} busy={busy} />
          </section>
          <div className={`schvaleni ${detail.koncept ? 'tone-pozor' : 'tone-ok'}`}>
            <span>
              {detail.koncept ? 'Plán se změnil a čeká na schválení.' : 'Beze změny – pacient vidí schválený plán.'}
            </span>
            <Link to={`/sestra/pacient/${id}`} className="btn btn-secondary">
              Otevřít detail <Icon name="dal" />
            </Link>
          </div>
          <div className="tablet-ram tablet-ram-wide">{plan && <HlavniObrazovka vety={plan.vety} cekaZmena={false} reakce={detail.reakce} />}</div>
        </>
      )}
    </div>
  );
}
