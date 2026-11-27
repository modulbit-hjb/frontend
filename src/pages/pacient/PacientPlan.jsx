// Celý plán dne: devět oblastí v pevném pořadí.
import { useState } from 'react';
import { usePacient } from './PacientLayout.jsx';
import CelyPlan from '../../components/plan/CelyPlan.jsx';
import KartaDetail from './KartaDetail.jsx';
import Hlas from '../../components/Hlas.jsx';
import { textyPlanu } from './PacientDomu.jsx';

export default function PacientPlan() {
  const { data, reload } = usePacient();
  const [otevrena, setOtevrena] = useState(null);
  const vety = data.plan?.vety ?? [];

  return (
    <>
      <h1 className="pacient-nadpis">Celý plán dne</h1>
      <div className="pacient-akce">
        <Hlas text={textyPlanu(vety, data.ceka_zmena)} label="Přečíst celý plán" />
      </div>
      <CelyPlan vety={vety} cekaZmena={data.ceka_zmena || !data.plan} reakce={data.reakce} onOpen={setOtevrena} />
      {otevrena && <KartaDetail oblast={otevrena} vety={vety} cekaZmena={data.ceka_zmena} reakce={data.reakce} onClose={() => setOtevrena(null)} onChanged={reload} />}
    </>
  );
}
