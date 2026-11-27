// Hlavní obrazovka pacienta: jídlo a pití nahoře, nejbližší zákrok, léky,
// oznámení „Co se změnilo“, přečtení celého plánu nahlas.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePacient } from './PacientLayout.jsx';
import { HlavniObrazovka, vetyZmen } from '../../components/plan/PlanKarty.jsx';
import KartaDetail from './KartaDetail.jsx';
import Hlas from '../../components/Hlas.jsx';
import Icon from '../../components/Icon.jsx';
import { JIDLO_CEKA_ZMENA } from '../../plan.js';

const VIDEL_KEY = 'planno-videl-zmeny';

function videlZmeny(planId) {
  try {
    return localStorage.getItem(VIDEL_KEY) === planId;
  } catch {
    return false;
  }
}

/** Texty k přečtení celé obrazovky (při čekající změně se stav jídla nečte). */
export function textyPlanu(vety, cekaZmena) {
  return vety
    .filter((v) => v.oblast !== 'zmena')
    .map((v) => (cekaZmena && (v.oblast === 'jidlo_piti' || v.oblast === 'dieta') ? null : v.text))
    .filter(Boolean)
    .concat(cekaZmena ? [JIDLO_CEKA_ZMENA] : []);
}

export default function PacientDomu() {
  const { data, reload } = usePacient();
  const [otevrena, setOtevrena] = useState(null);
  const [, prekreslit] = useState(0);
  const plan = data.plan;

  if (!plan) {
    return (
      <div className="hlavni">
        <div className="box tone-pozor velky-text">
          <p>Váš plán na dnešek ještě připravujeme.</p>
          <p>
            <strong>{JIDLO_CEKA_ZMENA}</strong>
          </p>
        </div>
      </div>
    );
  }

  const zmenyVidet = vetyZmen(plan.vety).length > 0 && !videlZmeny(plan.id);

  function schovatZmeny() {
    try {
      localStorage.setItem(VIDEL_KEY, plan.id);
    } catch {
      /* nic */
    }
    prekreslit((x) => x + 1);
  }

  return (
    <>
      <div className="pacient-akce">
        <Hlas text={textyPlanu(plan.vety, data.ceka_zmena)} label="Přečíst celý plán" />
      </div>
      <HlavniObrazovka
        vety={plan.vety}
        cekaZmena={data.ceka_zmena}
        reakce={data.reakce}
        onOpen={setOtevrena}
        zmenyVidet={zmenyVidet}
        onDismissZmeny={schovatZmeny}
      />
      <Link to="/pacient/plan" className="btn btn-secondary btn-xl btn-cely-plan">
        Celý plán dne <Icon name="dal" />
      </Link>
      {otevrena && (
        <KartaDetail oblast={otevrena} vety={plan.vety} cekaZmena={data.ceka_zmena} reakce={data.reakce} onClose={() => setOtevrena(null)} onChanged={reload} />
      )}
    </>
  );
}
