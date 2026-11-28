// Dětský režim pacienta u sestry: štítek v seznamu a profil dítěte (PUT /api/pacienti/{id}/dite).
// Dítě = věk z karty pod 18 let, nebo sestra přepne ručně. Profil říká AI, jak má věty plánu
// přepsat (../backend/API.md „Dětský režim“). Dětské texty pak sestra schvaluje v náhledu.
import { useEffect, useState } from 'react';
import { nastavitDite, plany } from './api.js';
import { Hodiny } from './Nacitani.jsx';

/** Příznaky profilu: klíč backendu, název a co to dělá s textem (pro sestru). */
export const PRIZNAKY = [
  { klic: 'strach_krev', nazev: 'Bojí se krve a jehel', popis: 'Text neříká „krev“, „jehla“ ani „píchnutí“. Řekne pravdivě a klidně, co se stane, a že se smí dívat jinam.' },
  { klic: 'citlivy', nazev: 'Citlivé, úzkostné dítě', popis: 'Klidný a laskavý tón, bez strašidelných slov. Nic se nezamlčí.' },
  { klic: 'autismus', nazev: 'Autismus (PAS)', popis: 'Doslovně a krok za krokem, bez přirovnání a nadsázky. „Možná“ jen tam, kde se opravdu ještě neví.' },
];

const nazevPriznaku = (k) => PRIZNAKY.find((p) => p.klic === k)?.nazev ?? k;

/** „8 let“, „1 rok“, „3 roky“ */
export function vekSlovy(vek) {
  if (vek == null) return null;
  if (vek === 1) return '1 rok';
  return `${vek} ${vek >= 2 && vek <= 4 ? 'roky' : 'let'}`;
}

/** Štítek „Dítě · 8 let“ do seznamu pacientů (u dospělého nic). */
export function DiteStitek({ dite }) {
  if (!dite?.je) return null;
  const vek = vekSlovy(dite.vek);
  return (
    <span className="s-dite-stitky">
      <span className="s-stitek dite">
        <MalyPolstik /> Dítě{vek && ` · ${vek}`}
      </span>
      {dite.profil?.map((k) => (
        <span key={k} className="s-stitek neutral">
          {nazevPriznaku(k)}
        </span>
      ))}
    </span>
  );
}

/** Malý maskot Polštík jako ikona štítku (velký je na tabletu, src/Polstik.jsx). */
function MalyPolstik() {
  return (
    <svg className="s-dite-ikona" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 5.5C4 4 5 3.4 6.4 3.9 10 5 14 5 17.6 3.9 19 3.4 20 4 20 5.5c-.8 4.3-.8 8.7 0 13 0 1.5-1 2.1-2.4 1.6-3.6-1.1-7.6-1.1-11.2 0C5 20.6 4 20 4 18.5c.8-4.3.8-8.7 0-13z" />
      <circle cx="9.3" cy="11" r="1.1" />
      <circle cx="14.7" cy="11" r="1.1" />
      <path d="M9.5 14.3c1.4 1.2 3.6 1.2 5 0" fill="none" />
    </svg>
  );
}

/**
 * Profil dítěte: dětský režim (podle věku / ano / ne) a příznaky. Uloží se zvlášť od karty.
 * @param id       pacient
 * @param dite     { je, vek, rucne, profil } z backendu, nebo null → načte se z /plany
 * @param onUlozeno ({ dite, plan_id }) po uložení
 * @param sbalene  v náhledu: jen souhrn, formulář po rozbalení
 */
export function ProfilDitete({ id, dite: zvenku = null, onUlozeno, sbalene = false }) {
  const [dite, setDite] = useState(zvenku);
  const [rucne, setRucne] = useState(zvenku?.rucne ?? null);
  const [profil, setProfil] = useState(zvenku?.profil ?? []);
  const [ukladam, setUkladam] = useState(false);
  const [hlaska, setHlaska] = useState(null);

  useEffect(() => {
    if (zvenku) return;
    plany(id)
      .then((d) => {
        if (!d.dite) return;
        setDite(d.dite);
        setRucne(d.dite.rucne);
        setProfil(d.dite.profil ?? []);
      })
      .catch(() => {});
  }, [id, zvenku]);

  if (!dite) return null;

  const podleVeku = dite.vek != null && dite.vek < 18;
  const je = rucne ?? podleVeku;
  const zmeneno = rucne !== dite.rucne || [...profil].sort().join() !== [...(dite.profil ?? [])].sort().join();
  const prepni = (k) => setProfil((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  async function ulozit() {
    setUkladam(true);
    setHlaska(null);
    try {
      const r = await nastavitDite(id, { rucne, profil });
      setDite(r.dite);
      setRucne(r.dite.rucne);
      setProfil(r.dite.profil);
      setHlaska({
        text: r.dite.je
          ? r.plan_id
            ? 'Uloženo. Dětské texty se připravují, schválíte je v náhledu.'
            : 'Uloženo. Dětské texty vzniknou s prvním plánem.'
          : 'Uloženo. Pacient uvidí plán pro dospělé.',
        planId: r.dite.je && r.plan_id,
      });
      onUlozeno?.(r);
    } catch (e) {
      setHlaska({ chyba: true, text: `Nepodařilo se uložit: ${e.message}` });
    } finally {
      setUkladam(false);
    }
  }

  const hlava = (
    <div className="s-dite-hlava">
      <MalyPolstik />
      <div>
        <h2>Dětský režim</h2>
        {sbalene ? (
          <DiteStitek dite={dite} />
        ) : (
          <p className="s-pozn">
            Dítě uvidí plán s maskotem Polštíkem a věty přepsané pro děti. Dětské texty schvalujete v náhledu spolu s plánem.
          </p>
        )}
      </div>
    </div>
  );
  const Obal = sbalene ? 'details' : 'section';

  return (
    <Obal className="s-sekce s-dite">
      {sbalene ? <summary>{hlava}</summary> : hlava}

      <fieldset className="s-dite-volba">
        <legend>Je pacient dítě?</legend>
        <label>
          <input type="radio" name={`dite-${id}`} checked={rucne === null} onChange={() => setRucne(null)} />
          Podle věku z karty{dite.vek != null ? ` (${vekSlovy(dite.vek)}: ${podleVeku ? 'dítě' : 'dospělý'})` : ' (věk v kartě chybí)'}
        </label>
        <label>
          <input type="radio" name={`dite-${id}`} checked={rucne === true} onChange={() => setRucne(true)} />
          Ano, dítě
        </label>
        <label>
          <input type="radio" name={`dite-${id}`} checked={rucne === false} onChange={() => setRucne(false)} />
          Ne, dospělý
        </label>
      </fieldset>

      {je && (
        <fieldset className="s-dite-profil">
          <legend>Na co dát pozor v textu</legend>
          {PRIZNAKY.map((p) => (
            <label key={p.klic} className="s-dite-priznak">
              <input type="checkbox" checked={profil.includes(p.klic)} onChange={() => prepni(p.klic)} />
              <span>
                <strong>{p.nazev}</strong>
                <span className="s-pozn">{p.popis}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="s-dite-ulozit">
        {hlaska && (
          <span className={hlaska.chyba ? 's-cas-chyba' : 's-pozn'} role="status">
            {hlaska.text} {hlaska.planId && <a href={`#/nahled/${id}`}>Otevřít náhled</a>}
          </span>
        )}
        <button type="button" className="s-btn s-btn-sm s-btn-primary" onClick={ulozit} disabled={ukladam || !zmeneno}>
          {ukladam ? <><Hodiny /> Ukládám…</> : 'Uložit dětský režim'}
        </button>
      </div>
    </Obal>
  );
}
