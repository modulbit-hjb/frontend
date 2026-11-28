// Co sestra v kartě změnila (pro náhled po uložení): porovná kartu před úpravou a po ní.
// Popisky polí bere ze schema.js, takže změny čte stejně jako formulář.
// → [{ skupina, co, z, na }]  (z / na jsou texty pro zobrazení; u přidání chybí z, u odebrání na)
import { kratce } from '../cas.js';
import { DIAGNOZA, HOSPITALIZACE, PACIENT, SEZNAMY, STAVY_UDALOSTI_SEZNAM, TYPY_ORDINACI, TYPY_UDALOSTI, TYPY_VYSLEDKU, popisek } from './schema.js';

const prazdne = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
const stejne = (a, b) => (prazdne(a) && prazdne(b)) || JSON.stringify(a) === JSON.stringify(b);

/** Hodnota pole jako text („—“ = nevyplněno). */
function text(def, v) {
  if (prazdne(v)) return '—';
  const [, , typ, volby = {}] = def;
  if (typ === 'datetime') return kratce(v);
  if (typ === 'select') return popisek(volby.moznosti, v);
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

/** Změněná pole jednoho objektu. */
function pole(defs, stary, novy, skupina, predpona = '') {
  return defs
    .filter(([k]) => !stejne(stary?.[k], novy?.[k]))
    .map((def) => ({ skupina, co: predpona + def[1], z: text(def, stary?.[def[0]]), na: text(def, novy?.[def[0]]) }));
}

const TYPY = { ordinace: TYPY_ORDINACI, udalosti: TYPY_UDALOSTI, vysledky: TYPY_VYSLEDKU };

/** „Paralen 500 mg (O12)“, bez názvu podle typu („Lék (O12)“). */
const nazevPolozky = (seznam, p) => `${p.nazev || (TYPY[seznam] && p.typ ? popisek(TYPY[seznam], p.typ) : '') || 'Bez názvu'} (${p.id})`;

/** Průběh události krátce: „Odloženo (3 kroky)“. */
function prubeh(u) {
  const h = u?.historie ?? [];
  if (!h.length) return '—';
  const posledni = popisek(STAVY_UDALOSTI_SEZNAM, h[h.length - 1].stav);
  return h.length === 1 ? posledni : `${posledni} (${h.length} kroky)`;
}

export function rozdilKarty(stara, nova) {
  if (!stara || !nova) return [];
  const zmeny = [
    ...pole(PACIENT, stara.pacient, nova.pacient, 'Pacient'),
    ...pole(HOSPITALIZACE, stara.hospitalizace, nova.hospitalizace, 'Hospitalizace'),
    ...pole(DIAGNOZA, stara.hospitalizace?.pracovni_diagnoza, nova.hospitalizace?.pracovni_diagnoza, 'Hospitalizace', 'Diagnóza – '),
  ];

  for (const s of SEZNAMY) {
    const stare = new Map((stara[s.klic] ?? []).map((p) => [p.id, p]));
    const nove = new Map((nova[s.klic] ?? []).map((p) => [p.id, p]));
    for (const [id, p] of nove) {
      const st = stare.get(id);
      if (!st) {
        zmeny.push({ skupina: s.nadpis, co: 'Přidáno', na: nazevPolozky(s.klic, p) });
        continue;
      }
      // Pole jen pro určitý typ (např. dávkování u léku) porovnat, když k položce patří.
      const defs = s.pole.filter(([, , , v]) => !v?.pro || v.pro.includes(p.typ) || v.pro.includes(st.typ));
      zmeny.push(...pole(defs, st, p, s.nadpis, `${nazevPolozky(s.klic, p)} – `));
      if (s.klic === 'udalosti' && !stejne(st.historie, p.historie)) {
        zmeny.push({ skupina: s.nadpis, co: `${nazevPolozky(s.klic, p)} – Průběh`, z: prubeh(st), na: prubeh(p) });
      }
    }
    for (const [id, p] of stare) {
      if (!nove.has(id)) zmeny.push({ skupina: s.nadpis, co: 'Odebráno', z: nazevPolozky(s.klic, p) });
    }
  }
  return zmeny;
}
