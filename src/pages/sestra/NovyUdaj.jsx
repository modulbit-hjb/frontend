// Nový údaj (živá změna od garanta): posunutá operace, horečka, nová ordinace…
// Uloží se jako nový záznam s vlastním id (S01, S02…), nic se nepřepisuje.
// Plán se přepočítá a jde znovu ke schválení.
import { useMemo, useState } from 'react';
import { pridatZaznam } from '../../api.js';
import { DIETY } from '../../mock/ciselniky.js';
import { fromLocalInput, toLocalInput } from '../../lib/time.js';

const TYPY_ORDINACE = [
  ['lacneni', 'Lačnění (nejíst / nepít)'],
  ['dieta', 'Dieta'],
  ['lek', 'Lék'],
  ['mobilita', 'Pohyb'],
  ['jine', 'Jiný pokyn'],
];
const TYPY_UDALOSTI = [
  ['operace', 'Operace'],
  ['vysetreni', 'Vyšetření (CT, ultrazvuk…)'],
  ['odber', 'Odběr krve'],
  ['konzilium', 'Konzilium'],
  ['presun', 'Převoz'],
  ['jine', 'Jiné'],
];
const STAVY_UDALOSTI = [
  ['zvazovano', 'Zvažuje se (ještě nevíme)'],
  ['indikovano', 'Naplánováno'],
  ['objednano', 'Objednáno'],
  ['pripravuje_se', 'Připravuje se'],
  ['transport', 'Odvoz'],
  ['probiha', 'Probíhá'],
  ['dokonceno', 'Hotovo'],
  ['odlozeno', 'Odloženo'],
  ['zruseno', 'Zrušeno'],
];
const MOBILITY = [
  ['volny', 'Volně'],
  ['chuze_s_dohledem', 'Chůze s dohledem'],
  ['jen_lezeni', 'Jen ležet'],
  ['informovat_pred_pohybem', 'Před vstáním zavolat sestru'],
];

const Pole = ({ label, children, hint }) => (
  <label className="pole">
    <span>{label}</span>
    {children}
    {hint && <small className="hint">{hint}</small>}
  </label>
);

export default function NovyUdaj({ detail, onDone }) {
  const { pacient, udaje } = detail;
  const [druh, setDruh] = useState('ordinace');
  const [f, setF] = useState({ typ: 'lacneni', stav: 'objednano', lekStav: 'plati', kod: '', mobilita: 'informovat_pred_pohybem' });
  const [od, setOd] = useState(toLocalInput(pacient.sim_cas));
  const [smi, setSmi] = useState(true);
  const [chyba, setChyba] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const udalosti = useMemo(() => Object.values(udaje).filter((u) => Array.isArray(u.historie)), [udaje]);

  async function ulozit(e) {
    e.preventDefault();
    setChyba(null);
    const znamo_od = fromLocalInput(od);
    const casVys = f.casVysetreni ? fromLocalInput(f.casVysetreni) : null;
    let data;
    if (druh === 'ordinace') {
      if (!f.nazev?.trim() && f.typ !== 'mobilita' && f.typ !== 'dieta') return setChyba('Vyplňte název.');
      data = {
        typ: f.typ,
        nazev: f.typ === 'dieta' && f.kod ? DIETY[f.kod].nazev : f.nazev?.trim(),
        detail: f.detail?.trim() || null,
        duvod: f.duvod?.trim() || null,
        platnost_od: znamo_od,
        platnost_do: f.do ? fromLocalInput(f.do) : null,
        ...(f.typ === 'dieta' ? { kod: f.kod || null } : {}),
        ...(f.typ === 'mobilita' ? { kod: f.mobilita } : {}),
        ...(f.typ === 'lek'
          ? { davkovani: f.davkovani?.trim() || null, ucel: f.ucel?.trim() || null, stav: f.lekStav, duvod_stavu: f.duvod?.trim() || null, zarazeni: 'novy' }
          : {}),
      };
    } else if (druh === 'udalost') {
      if (!f.nazev?.trim()) return setChyba('Vyplňte název.');
      data = {
        typ: f.udalostTyp ?? 'operace',
        nazev: f.nazev.trim(),
        historie: [{ stav: f.stav, zapis: f.detail?.trim() || null, duvod: f.duvod?.trim() || null, cas_vysetreni: casVys }],
      };
    } else {
      if (!f.udalost) return setChyba('Vyberte událost.');
      data = { stav: f.stav, zapis: f.detail?.trim() || null, duvod: f.duvod?.trim() || null, cas_vysetreni: casVys };
    }
    setBusy(true);
    try {
      await pridatZaznam(pacient.id, {
        druh,
        udalost_id: druh === 'historie' ? f.udalost : null,
        data,
        znamo_od,
        sdeleni: smi ? 'lze_sdelit' : 'az_po_osobnim_sdeleni',
      });
      setF((x) => ({ ...x, nazev: '', detail: '', duvod: '', davkovani: '', ucel: '', casVysetreni: '' }));
      onDone?.();
    } catch (err) {
      setChyba(`Nepodařilo se uložit (${err.message}).`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel-obsah formular" onSubmit={ulozit}>
      <fieldset className="prepinac">
        <legend>Co přidáváte</legend>
        {[
          ['ordinace', 'Ordinace'],
          ['udalost', 'Novou událost'],
          ['historie', 'Nový stav události'],
        ].map(([k, l]) => (
          <label key={k}>
            <input type="radio" name="druh" value={k} checked={druh === k} onChange={() => setDruh(k)} /> {l}
          </label>
        ))}
      </fieldset>

      {druh === 'ordinace' && (
        <>
          <Pole label="Typ">
            <select value={f.typ} onChange={set('typ')}>
              {TYPY_ORDINACE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Pole>
          {f.typ === 'dieta' && (
            <Pole label="Kód diety">
              <select value={f.kod} onChange={set('kod')}>
                <option value="">— vyberte —</option>
                {Object.entries(DIETY).map(([k, d]) => <option key={k} value={k}>{k} {d.nazev}</option>)}
              </select>
            </Pole>
          )}
          {f.typ === 'mobilita' && (
            <Pole label="Pohyb">
              <select value={f.mobilita} onChange={set('mobilita')}>
                {MOBILITY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Pole>
          )}
          {f.typ !== 'dieta' && f.typ !== 'mobilita' && (
            <Pole label="Název" hint={f.typ === 'lacneni' ? 'Např. „Nejíst a nepít“' : undefined}>
              <input value={f.nazev ?? ''} onChange={set('nazev')} />
            </Pole>
          )}
          {f.typ === 'lek' && (
            <>
              <Pole label="Stav">
                <select value={f.lekStav} onChange={set('lekStav')}>
                  <option value="plati">Dostane</option>
                  <option value="pozastaveno">Nedostane (pozastaveno)</option>
                </select>
              </Pole>
              <Pole label="Dávkování" hint="Jen to, co je v ordinaci. Nic nedomýšlet.">
                <input value={f.davkovani ?? ''} onChange={set('davkovani')} />
              </Pole>
              <Pole label="Na co je">
                <input value={f.ucel ?? ''} onChange={set('ucel')} />
              </Pole>
            </>
          )}
          <Pole label="Podrobnosti">
            <textarea rows={2} value={f.detail ?? ''} onChange={set('detail')} />
          </Pole>
        </>
      )}

      {druh === 'udalost' && (
        <>
          <Pole label="Typ">
            <select value={f.udalostTyp ?? 'operace'} onChange={set('udalostTyp')}>
              {TYPY_UDALOSTI.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Pole>
          <Pole label="Název">
            <input value={f.nazev ?? ''} onChange={set('nazev')} placeholder="Např. Kontrolní odběry krve" />
          </Pole>
        </>
      )}

      {druh === 'historie' && (
        <Pole label="Událost z karty">
          <select value={f.udalost ?? ''} onChange={set('udalost')}>
            <option value="">— vyberte —</option>
            {udalosti.map((u) => <option key={u.id} value={u.id}>{u.id} · {u.nazev}</option>)}
          </select>
        </Pole>
      )}

      {druh !== 'ordinace' && (
        <>
          <Pole label="Stav">
            <select value={f.stav} onChange={set('stav')}>
              {STAVY_UDALOSTI.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Pole>
          <Pole label="Potvrzený čas" hint="Jen potvrzený čas. Odhad nevyplňujte – pacient uvidí „čas ještě nevíme“.">
            <input type="datetime-local" value={f.casVysetreni ?? ''} onChange={set('casVysetreni')} />
          </Pole>
          <Pole label="Zápis">
            <textarea rows={2} value={f.detail ?? ''} onChange={set('detail')} />
          </Pole>
        </>
      )}

      <Pole label="Proč" hint="Pacient se dozví, co se změnilo a proč. Bez diagnózy.">
        <input value={f.duvod ?? ''} onChange={set('duvod')} placeholder="Např. Máte zvýšenou teplotu." />
      </Pole>

      <div className="pole-radek">
        <Pole label="Od kdy platí">
          <input type="datetime-local" value={od} onChange={(e) => setOd(e.target.value)} required />
        </Pole>
        {druh === 'ordinace' && (
          <Pole label="Do kdy (nepovinné)">
            <input type="datetime-local" value={f.do ?? ''} onChange={set('do')} />
          </Pole>
        )}
      </div>

      <label className="zaskrtnout">
        <input type="checkbox" checked={smi} onChange={(e) => setSmi(e.target.checked)} /> Smí se sdělit pacientovi
      </label>

      {chyba && <p className="box tone-lacneni">{chyba}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}>
        Uložit a přepočítat plán
      </button>
    </form>
  );
}
