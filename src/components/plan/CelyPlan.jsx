// Celý plán dne: devět oblastí v pevném pořadí (dieta, mobilita, operace, příprava,
// konzilia, odběry, CT a ultrazvuk, léky, výsledky). Oblast bez údajů se ukáže
// s „ověřte u personálu“ – nic se nedomýšlí.
import { OBLASTI } from '../../plan.js';
import { JidloKarta, OblastKarta, podleOblasti } from './PlanKarty.jsx';

export default function CelyPlan({ vety, cekaZmena, reakce, onOpen, onSelect, selectedId }) {
  const m = podleOblasti(vety);
  return (
    <div className="cely-plan">
      {OBLASTI.map((o) =>
        o.key === 'dieta' ? (
          <JidloKarta key="dieta" vety={m.get('dieta')} cekaZmena={cekaZmena} reakce={reakce} onOpen={onOpen && (() => onOpen('dieta'))} onSelect={onSelect} selectedId={selectedId} />
        ) : (
          <OblastKarta
            key={o.key}
            oblast={o.key}
            vety={m.get(o.key)}
            reakce={reakce}
            onOpen={onOpen && m.get(o.key).length ? () => onOpen(o.key) : undefined}
            onSelect={onSelect}
            selectedId={selectedId}
            prazdna={o.key === 'vysledky' ? 'Žádný výsledek zatím lékař neuvolnil.' : 'Zatím bez údajů. Když si nejste jistí, ověřte to u personálu.'}
          />
        ),
      )}
    </div>
  );
}
