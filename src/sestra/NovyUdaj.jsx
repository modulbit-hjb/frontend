// Nový údaj (živá změna od garanta): POST /api/pacienti/{id}/doplneny.
import { useEffect, useState } from 'react';
import CasVyber, { CasPacientaContext } from './CasVyber.jsx';
import { doplnit, kdo, nacistKartu, seznamPacientu } from './api.js';
import { STAVY_UDALOSTI_SEZNAM, TYPY_ORDINACI, TYPY_UDALOSTI } from './schema.js';
import { Hodiny } from './Nacitani.jsx';

export default function NovyUdaj({ id, onHotovo }) {
  const [udalosti, setUdalosti] = useState([]); // události z karty pro výběr
  const [ted, setTed] = useState(null); // „teď“ pacienta

  const [druh, setDruh] = useState('historie');
  const [udalostId, setUdalostId] = useState('');
  const [typ, setTyp] = useState('');
  const [stav, setStav] = useState('');
  const [nazev, setNazev] = useState('');
  const [detail, setDetail] = useState('');
  const [duvod, setDuvod] = useState('');
  const [znamoOd, setZnamoOd] = useState(null);
  const [sdeleni, setSdeleni] = useState('lze_sdelit');
  const [chyba, setChyba] = useState(null);
  const [odesilam, setOdesilam] = useState(false);

  // Po otevření: události z karty a čas pacienta (ten předvyplní „Od kdy to víme“).
  useEffect(() => {
    nacistKartu(id).then((d) => setUdalosti(d.karta.udalosti ?? []));
    seznamPacientu().then((p) => {
      const cas = p.find((x) => x.id === id)?.sim_cas ?? null;
      setTed(cas);
      setZnamoOd(cas);
    });
  }, [id]);

  async function odeslat(e) {
    e.preventDefault(); // formulář jinak obnoví stránku
    setChyba(null);
    setOdesilam(true);

    // Podle druhu poskládáme `data`. Prázdná pole neposíláme (undefined JSON vynechá).
    let data;
    if (druh === 'historie') data = { stav, duvod: duvod || undefined };
    if (druh === 'ordinace') data = { typ, nazev, detail: detail || undefined, duvod: duvod || undefined };
    if (druh === 'udalost') data = { typ, nazev, historie: [{ stav }] };

    try {
      const r = await doplnit(id, {
        druh,
        udalost_id: druh === 'historie' ? udalostId : undefined,
        data,
        znamo_od: znamoOd,
        sdeleni,
        zadal: kdo(),
      });
      onHotovo(r);
    } catch (err) {
      setChyba(err.message);
    } finally {
      setOdesilam(false);
    }
  }

  return (
    <CasPacientaContext.Provider value={ted}>
      <div className="s-hlava">
        <h1>Nový údaj</h1>
        <a href="#/" className="s-btn">Zpět na seznam</a>
      </div>
      {chyba && <div className="s-box chyba">{chyba}</div>}

      <form className="s-sekce" onSubmit={odeslat}>
        <div className="s-mrizka">
          <div className="s-pole">
            <label htmlFor="nu-druh">Co se stalo</label>
            <select id="nu-druh" value={druh} onChange={(e) => setDruh(e.target.value)}>
              <option value="historie">Změna u události z karty (posunutí, zrušení…)</option>
              <option value="ordinace">Nová ordinace (lék, lačnění, sledování…)</option>
              <option value="udalost">Nová událost (vyšetření, které v kartě není)</option>
            </select>
          </div>

          {/* --- změna u existující události --- */}
          {druh === 'historie' && (
            <div className="s-pole">
              <label htmlFor="nu-udalost">Která událost</label>
              <select id="nu-udalost" value={udalostId} onChange={(e) => setUdalostId(e.target.value)} required>
                <option value="">—</option>
                {udalosti.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.id} · {u.nazev}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* --- typ: u ordinace typy ordinací, u události typy událostí --- */}
          {druh !== 'historie' && (
            <div className="s-pole">
              <label htmlFor="nu-typ">Typ</label>
              <select id="nu-typ" value={typ} onChange={(e) => setTyp(e.target.value)} required>
                <option value="">—</option>
                {(druh === 'ordinace' ? TYPY_ORDINACI : TYPY_UDALOSTI).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          )}

          {druh !== 'ordinace' && (
            <div className="s-pole">
              <label htmlFor="nu-stav">Nový stav</label>
              <select id="nu-stav" value={stav} onChange={(e) => setStav(e.target.value)} required>
                <option value="">—</option>
                {STAVY_UDALOSTI_SEZNAM.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          )}

          {druh !== 'historie' && (
            <div className="s-pole">
              <label htmlFor="nu-nazev">Název</label>
              <input id="nu-nazev" value={nazev} onChange={(e) => setNazev(e.target.value)} required />
            </div>
          )}

          <div className="s-pole">
            <label htmlFor="nu-znamo">Od kdy to víme</label>
            <CasVyber id="nu-znamo" value={znamoOd} prazdne={false} onChange={setZnamoOd} />
          </div>

          <div className="s-pole">
            <label htmlFor="nu-sdeleni">Smí to pacient vidět?</label>
            <select id="nu-sdeleni" value={sdeleni} onChange={(e) => setSdeleni(e.target.value)}>
              <option value="lze_sdelit">Ano</option>
              <option value="az_po_osobnim_sdeleni">Ne, řekne mu to lékař osobně</option>
            </select>
          </div>

          {druh === 'ordinace' && (
            <div className="s-pole siroke">
              <label htmlFor="nu-detail">Podrobnosti</label>
              <textarea id="nu-detail" rows={2} value={detail} onChange={(e) => setDetail(e.target.value)} />
            </div>
          )}

          {druh !== 'udalost' && (
            <div className="s-pole siroke">
              <label htmlFor="nu-duvod">Důvod (pacient ho uvidí)</label>
              <textarea id="nu-duvod" rows={2} value={duvod} onChange={(e) => setDuvod(e.target.value)} />
            </div>
          )}
        </div>

        <button type="submit" className="s-btn s-btn-primary" disabled={odesilam}>
          {odesilam ? <><Hodiny /> Ukládám…</> : 'Uložit a přepočítat plán'}
        </button>
      </form>
    </CasPacientaContext.Provider>
  );
}