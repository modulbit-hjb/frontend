// Léky pacienta (#/leky/{id}): sestra tu odškrtává, že si pacient lék vzal.
// Pacient na tabletu odškrtávat nemůže, jen vidí „Vzato“. Platí pro simulovaný den
// pacienta, druhý den je lék zase neodškrtnutý. Odškrtnout jde jen věta schváleného
// plánu s `vzato !== null` (lék, který teď platí); ostatní léky jsou jen pro přehled.
import { useCallback, useEffect, useState } from 'react';
import { plany, seznamPacientu, vzato } from './api.js';
import { kratce } from '../cas.js';
import Nacitani, { Hodiny } from './Nacitani.jsx';

const jeLek = (v) => v.oblast === 'leky' || (v.oblast === 'priprava' && v.lek);
const lzeOdskrtnout = (v) => v.vzato !== null && v.vzato !== undefined;

/** Proč u léku teď není co odškrtnout (jen z dat věty, nic se nedomýšlí). */
function proc(v, ted) {
  if (v.stav === 'ne') return 'Neberte (pozastavený)';
  if (v.stav === 'ano' && v.od && ted && Date.parse(v.od) > Date.parse(ted)) return `Od ${kratce(v.od)}`;
  return null;
}

export default function Leky({ id }) {
  const [pacient, setPacient] = useState(null);
  const [vety, setVety] = useState(null);
  const [chyba, setChyba] = useState(null);
  const [busy, setBusy] = useState(null); // id věty, která se právě ukládá
  const [hlaska, setHlaska] = useState(null);

  const nacti = useCallback(() => {
    plany(id)
      .then(({ schvaleny }) => {
        setVety((schvaleny?.vety ?? []).filter(jeLek));
        setChyba(null);
      })
      .catch(setChyba);
    seznamPacientu()
      .then((p) => setPacient(p.find((x) => x.id === id) ?? null))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    nacti();
    window.addEventListener('planno-zmena', nacti);
    return () => window.removeEventListener('planno-zmena', nacti);
  }, [nacti]);

  async function nastav(v, hodnota) {
    setBusy(v.id);
    setHlaska(null);
    try {
      await vzato(v.id, hodnota);
      setVety((x) => x.map((y) => (y.id === v.id ? { ...y, vzato: hodnota } : y)));
    } catch (e) {
      setHlaska(
        e.status === 409
          ? 'Plán se mezitím změnil nebo lék začíná později. Seznam je načtený znovu.'
          : `Nepodařilo se uložit: ${e.message}`,
      );
      nacti();
    } finally {
      setBusy(null);
    }
  }

  const hlava = (
    <div className="s-hlava">
      <div>
        <h1>Léky</h1>
        {pacient && (
          <p className="s-pozn">
            {pacient.jmeno} · pokoj {pacient.pokoj ?? '–'} · čas pacienta {kratce(pacient.sim_cas)}
          </p>
        )}
      </div>
      <a href="#/" className="s-btn">
        Zpět na seznam
      </a>
    </div>
  );

  if (chyba) {
    return (
      <>
        {hlava}
        <div className="s-box chyba" role="alert">
          Léky se nepodařilo načíst: {chyba.message}
        </div>
      </>
    );
  }
  if (!vety) return <Nacitani text="Načítám léky…" />;

  const kOdskrtnuti = vety.filter(lzeOdskrtnout);
  const vzatych = kOdskrtnuti.filter((v) => v.vzato).length;

  return (
    <>
      {hlava}
      <p className="s-pozn">
        Odškrtněte lék, až si ho pacient vezme. Pacient to uvidí na tabletu jako „Vzato“, sám odškrtávat nemůže. Platí pro dnešní den pacienta.
      </p>
      {hlaska && (
        <div className="s-box chyba" role="alert">
          {hlaska}
        </div>
      )}

      <section className="s-sekce">
        <div className="s-sekce-hlava">
          <h2>
            Schválený plán
            {kOdskrtnuti.length > 0 && (
              <span className="s-pocet">
                · vzato {vzatych} z {kOdskrtnuti.length}
              </span>
            )}
          </h2>
        </div>
        {vety.length ? (
          <ul className="s-leky">
            {vety.map((v) => {
              const nazev = v.nazev ?? v.text;
              const pozn = !lzeOdskrtnout(v) && proc(v, pacient?.sim_cas);
              return (
                <li key={v.id} className="s-lek">
                  <div className="s-lek-text">
                    <strong>{nazev}</strong>
                    {v.lek?.davkovani && <div>{v.lek.davkovani}</div>}
                    {v.lek?.ucel && <div className="s-pozn">Na co: {v.lek.ucel}</div>}
                  </div>
                  <div className="s-lek-akce">
                    {lzeOdskrtnout(v) ? (
                      v.vzato ? (
                        <>
                          <span className="s-stitek ok">✓ Vzato</span>
                          <button type="button" className="s-btn s-btn-sm" disabled={busy === v.id} onClick={() => nastav(v, false)}>
                            {busy === v.id ? <Hodiny /> : 'Zrušit'}
                          </button>
                        </>
                      ) : (
                        <button type="button" className="s-btn s-btn-primary" disabled={busy === v.id} onClick={() => nastav(v, true)}>
                          {busy === v.id ? <><Hodiny /> Ukládám…</> : 'Vzal(a) si'}
                        </button>
                      )
                    ) : (
                      pozn && <span className="s-stitek neutral">{pozn}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="s-prazdno">Ve schváleném plánu teď nejsou žádné léky.</p>
        )}
      </section>
    </>
  );
}
