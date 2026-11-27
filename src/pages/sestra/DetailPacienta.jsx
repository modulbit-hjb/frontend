// Detail pacienta pro sestru/lékaře:
//   - náhled plánu přesně tak, jak ho uvidí pacient (koncept, jinak schválený),
//   - klik na větu → údaj z karty, ze kterého vychází, + úprava textu (zdroj zůstane),
//   - Schválit, porovnání s poslední schválenou verzí,
//   - simulovaný čas, nový údaj, nová verze karty, párování tabletu, archivace.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { archivovat, detailPacienta, nastavitCas, schvalit, upravitSchvaleny, upravitVetu } from '../../api.js';
import { useLive } from '../../live.js';
import { OBLASTI, STAVY, oblastKarty } from '../../plan.js';
import { HlavniObrazovka } from '../../components/plan/PlanKarty.jsx';
import CelyPlan from '../../components/plan/CelyPlan.jsx';
import Icon from '../../components/Icon.jsx';
import CasOvladani from './CasOvladani.jsx';
import NovyUdaj from './NovyUdaj.jsx';
import Parovani from './Parovani.jsx';
import NahratKartu from './NahratKartu.jsx';
import { jmenoSestry } from './SestraLayout.jsx';
import { dateTimeText } from '../../lib/time.js';

const POPIS_POLI = {
  typ: 'Typ', nazev: 'Název', kod: 'Kód', detail: 'Detail', duvod: 'Proč', davkovani: 'Dávkování', ucel: 'Účel', stav: 'Stav',
  duvod_stavu: 'Důvod stavu', cesta: 'Cesta podání', zarazeni: 'Zařazení', platnost_od: 'Platí od', platnost_do: 'Platí do',
  znamo_od: 'Známo od', sdeleni: 'Sdělení', uvolneno_od: 'Uvolněno od', zaver_lekare: 'Závěr lékaře', text: 'Text',
  ordinoval: 'Ordinoval', kontrast: 'Kontrast', sdeleno_pacientovi: 'Sděleno pacientovi', nesdeleno_pacientovi: 'NEsděleno pacientovi',
};

/** Údaj z karty, ze kterého věta vychází. */
function Zdroj({ udaj, simCas }) {
  if (!udaj) return <p className="hint">Údaj nenalezen.</p>;
  const pole = Object.entries(udaj).filter(([k, v]) => POPIS_POLI[k] && v !== null && v !== undefined && v !== '');
  return (
    <div className="zdroj">
      <p className="zdroj-head">
        <code>{udaj.id}</code> {udaj.druh}
      </p>
      <dl>
        {pole.map(([k, v]) => (
          <div key={k}>
            <dt>{POPIS_POLI[k]}</dt>
            <dd>{Array.isArray(v) ? v.join('; ') : /_od$|_do$/.test(k) && typeof v === 'string' && v.includes('T') ? dateTimeText(v) : String(v)}</dd>
          </div>
        ))}
      </dl>
      {Array.isArray(udaj.historie) && (
        <ol className="historie">
          {udaj.historie.map((h, i) => {
            const budouci = Date.parse(h.cas) > Date.parse(simCas);
            return (
              <li key={i} className={budouci ? 'budouci' : ''}>
                <strong>{h.stav}</strong> · {h.cas ? dateTimeText(h.cas) : '–'}
                {budouci && <em> (v simulaci ještě nezapsáno)</em>}
                {h.cas_vysetreni !== undefined && <> · potvrzený čas: {h.cas_vysetreni ? dateTimeText(h.cas_vysetreni) : 'nevíme'}</>}
                {h.zapis && <div>{h.zapis}</div>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** Panel vybrané věty: zdroje, reakce pacienta, úprava textu. */
function VetaPanel({ veta, detail, upravitelne, onSaved, onEditApproved }) {
  const [text, setText] = useState(veta.text);
  const [podrobnosti, setPodrobnosti] = useState(veta.podrobnosti ?? '');
  const [busy, setBusy] = useState(false);
  const reakce = detail.reakce?.[veta.id];

  async function ulozit() {
    setBusy(true);
    await upravitVetu(veta.id, { text, podrobnosti });
    setBusy(false);
    onSaved();
  }

  return (
    <div className="panel-obsah">
      <p className="hint">
        Oblast: {veta.oblast === 'zmena' ? 'co se změnilo' : OBLASTI.find((o) => o.key === oblastKarty(veta.oblast))?.nazev}
        {veta.stav && <> · stav: {STAVY[veta.stav]?.slovo}</>}
      </p>
      {reakce && (
        <p className={`stitek ${reakce.typ === 'rozumim' ? 'tone-ok' : 'tone-pozor'}`}>
          <Icon name={reakce.typ === 'rozumim' ? 'check' : 'otaznik'} size={18} />
          {reakce.typ === 'rozumim' ? 'Pacient rozumí' : `Pacient nerozumí (${reakce.pokus}×)`}
        </p>
      )}

      {upravitelne ? (
        <>
          <label className="pole">
            <span>Text pro pacienta</span>
            <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <label className="pole">
            <span>Víc informací (po rozkliknutí)</span>
            <textarea rows={3} value={podrobnosti} onChange={(e) => setPodrobnosti(e.target.value)} />
          </label>
          {veta.text_puvodni && veta.text_puvodni !== veta.text && <p className="hint">Původně ze šablony: „{veta.text_puvodni}“</p>}
          <div className="tlacitka">
            <button type="button" className="btn btn-primary" onClick={ulozit} disabled={busy || (text === veta.text && podrobnosti === (veta.podrobnosti ?? ''))}>
              Uložit úpravu
            </button>
            <button type="button" className="btn btn-text" onClick={() => { setText(veta.text); setPodrobnosti(veta.podrobnosti ?? ''); }}>
              Vrátit
            </button>
          </div>
        </>
      ) : (
        <>
          <blockquote className="veta-citace">{veta.text}</blockquote>
          {veta.podrobnosti && <p className="hint">{veta.podrobnosti}</p>}
          <button type="button" className="btn btn-secondary" onClick={onEditApproved}>
            <Icon name="upravit" /> Upravit text (nová verze ke schválení)
          </button>
        </>
      )}

      {veta.jednodussi?.length > 0 && (
        <details className="jednodussi">
          <summary>Jednodušší varianty pro „Nerozumím“ ({veta.jednodussi.length})</summary>
          <ol>{veta.jednodussi.map((j) => <li key={j}>{j}</li>)}</ol>
        </details>
      )}

      <h3 className="panel-podnadpis">
        <Icon name="zdroj" size={20} /> Z čeho věta vychází
      </h3>
      {veta.zdroje.length ? (
        veta.zdroje.map((id) => <Zdroj key={id} udaj={detail.udaje[id]} simCas={detail.pacient.sim_cas} />)
      ) : (
        <p className="hint">Žádný údaj v kartě – proto „zeptejte se sestry“.</p>
      )}
    </div>
  );
}

/** Porovnání konceptu s posledním schváleným plánem (podle klíče položky). */
function Porovnani({ koncept, schvaleny }) {
  if (!koncept) return <p className="panel-obsah hint">Žádný nový koncept – pacient vidí schválený plán.</p>;
  if (!schvaleny) return <p className="panel-obsah hint">První plán pacienta – zatím není s čím porovnat.</p>;
  const stare = new Map(schvaleny.vety.filter((v) => v.oblast !== 'zmena').map((v) => [v.klic, v]));
  const nove = koncept.vety.filter((v) => v.oblast !== 'zmena');
  const radky = [];
  for (const v of nove) {
    const s = stare.get(v.klic);
    if (!s) radky.push({ k: v.klic, typ: 'nove', novy: v.text });
    else if (s.text !== v.text || s.stav !== v.stav) radky.push({ k: v.klic, typ: 'zmena', stary: s.text, novy: v.text });
    stare.delete(v.klic);
  }
  for (const s of stare.values()) radky.push({ k: s.klic, typ: 'pryc', stary: s.text });

  if (!radky.length) return <p className="panel-obsah hint">Obsah je stejný jako u schváleného plánu.</p>;
  return (
    <div className="panel-obsah">
      <p className="hint">
        Proti plánu schválenému {dateTimeText(schvaleny.schvaleno_at)} ({schvaleny.schvalil}):
      </p>
      <ul className="diff">
        {radky.map((r) => (
          <li key={r.k} className={`diff-${r.typ}`}>
            <span className="diff-typ">{{ nove: 'Nové', zmena: 'Změna', pryc: 'Už není' }[r.typ]}</span>
            {r.stary && <del>{r.stary}</del>}
            {r.novy && <ins>{r.novy}</ins>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const PANELY = [
  ['veta', 'Věta'],
  ['porovnani', 'Porovnání'],
  ['udaj', 'Nový údaj'],
  ['tablet', 'Tablet'],
  ['karta', 'Karta'],
];

export default function DetailPacienta() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: detail, error, reload, setData } = useLive(() => detailPacienta(id), { interval: 5000, ws: true, deps: [id] });
  const [vybrana, setVybrana] = useState(null);
  const [panel, setPanel] = useState('veta');
  const [pohled, setPohled] = useState('hlavni');
  const [busy, setBusy] = useState(false);

  if (error) return <p className="stranka box tone-lacneni">Pacienta se nepodařilo načíst ({error.message}).</p>;
  if (!detail) return <p className="stranka hint">Načítám…</p>;

  const { pacient, koncept, schvaleny } = detail;
  const plan = koncept ?? schvaleny;
  const veta = plan?.vety.find((v) => v.id === vybrana?.id) ?? null;

  async function zmenCas(iso) {
    setBusy(true);
    setData(await nastavitCas(id, iso));
    setBusy(false);
  }

  async function schvalitPlan() {
    setBusy(true);
    setData(await schvalit(koncept.id, { schvalil: jmenoSestry() || 'sestra' }));
    setVybrana(null);
    setBusy(false);
  }

  async function upravitSchvalenyPlan() {
    const d = await upravitSchvaleny(id);
    setData(d);
    // Vybereme stejnou větu v novém konceptu (podle klíče).
    const nova = d.koncept?.vety.find((v) => v.klic === veta?.klic);
    if (nova) setVybrana(nova);
  }

  async function archivovatPacienta() {
    if (!confirm(`Archivovat pacienta ${pacient.jmeno}? Tablet se odpojí.`)) return;
    await archivovat(id, true);
    navigate('/sestra');
  }

  return (
    <div className="stranka detail">
      <div className="detail-head">
        <div>
          <h1>{pacient.jmeno}</h1>
          <p className="hint">
            {pacient.pokoj && <>Pokoj {pacient.pokoj} · </>}
            {pacient.karta_id} · karta v{pacient.karta_verze}
          </p>
        </div>
        <button type="button" className="btn btn-text" onClick={archivovatPacienta}>
          <Icon name="archiv" /> Archivovat
        </button>
      </div>

      <section className="box cas-box" aria-label="Simulovaný čas">
        <CasOvladani simCas={pacient.sim_cas} body={detail.casove_body} onChange={zmenCas} busy={busy} />
      </section>

      <div className="detail-grid">
        <section className="nahled" aria-label="Náhled plánu pro pacienta">
          <div className={`schvaleni ${koncept ? 'tone-pozor' : 'tone-ok'}`}>
            {koncept ? (
              <>
                <div>
                  <strong>Nový plán čeká na schválení.</strong>
                  <div className="hint">Pacient zatím vidí {schvaleny ? 'předchozí schválený plán' : 'jen „zeptejte se sestry“'} a u jídla „zeptejte se sestry“.</div>
                </div>
                <button type="button" className="btn btn-primary btn-lg" onClick={schvalitPlan} disabled={busy}>
                  <Icon name="check" /> Schválit
                </button>
              </>
            ) : schvaleny ? (
              <div>
                <strong>Schváleno.</strong>{' '}
                <span className="hint">
                  {schvaleny.schvalil}, {dateTimeText(schvaleny.schvaleno_at)}. Pacient vidí tento plán.
                </span>
              </div>
            ) : (
              <span>Plán zatím není.</span>
            )}
          </div>

          <div className="nahled-prepinac" role="tablist">
            <button type="button" role="tab" aria-selected={pohled === 'hlavni'} onClick={() => setPohled('hlavni')}>
              Hlavní obrazovka
            </button>
            <button type="button" role="tab" aria-selected={pohled === 'cely'} onClick={() => setPohled('cely')}>
              Celý plán dne
            </button>
          </div>

          <div className="tablet-ram" data-font="normal">
            {plan &&
              (pohled === 'hlavni' ? (
                <HlavniObrazovka vety={plan.vety} cekaZmena={false} reakce={detail.reakce} onSelect={(v) => { setVybrana(v); setPanel('veta'); }} selectedId={veta?.id} />
              ) : (
                <CelyPlan vety={plan.vety} cekaZmena={false} reakce={detail.reakce} onSelect={(v) => { setVybrana(v); setPanel('veta'); }} selectedId={veta?.id} />
              ))}
          </div>
          <p className="hint">Klikněte na větu: uvidíte, z čeho vychází, a můžete ji upravit.</p>
        </section>

        <aside className="panel" aria-label="Nástroje">
          <div className="panel-taby" role="tablist">
            {PANELY.map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={panel === k} onClick={() => setPanel(k)}>
                {l}
                {k === 'porovnani' && koncept && schvaleny && <span className="tecka" aria-label="je co porovnat" />}
              </button>
            ))}
          </div>

          {panel === 'veta' &&
            (veta ? (
              <VetaPanel key={veta.id} veta={veta} detail={detail} upravitelne={Boolean(koncept)} onSaved={reload} onEditApproved={upravitSchvalenyPlan} />
            ) : (
              <p className="panel-obsah hint">Vyberte větu v náhledu vlevo.</p>
            ))}
          {panel === 'porovnani' && <Porovnani koncept={koncept} schvaleny={schvaleny} />}
          {panel === 'udaj' && <NovyUdaj detail={detail} onDone={() => { reload(); setPanel('porovnani'); }} />}
          {panel === 'tablet' && <Parovani pacient={pacient} parovani={detail.parovani} onChange={reload} />}
          {panel === 'karta' && (
            <div className="panel-obsah">
              <NahratKartu onDone={reload} label="Nahrát novou verzi karty" className="btn btn-secondary" />
              <h3 className="panel-podnadpis">Verze karty</h3>
              <ul className="verze">
                {detail.karta_verze.map((k) => (
                  <li key={k.id}>
                    v{k.verze} · nahráno {dateTimeText(k.nahrano_at)}
                    {k.varianta && <> · {k.varianta}</>}
                    {k.verze === pacient.karta_verze && <span className="stitek tone-info">platí</span>}
                  </li>
                ))}
              </ul>
              {detail.doplnene.length > 0 && (
                <>
                  <h3 className="panel-podnadpis">Doplněno sestrou</h3>
                  <ul className="verze">
                    {detail.doplnene.map((z) => (
                      <li key={z.id}>
                        <code>{z.id}</code> {z.druh} · {z.data.nazev ?? z.data.stav} · od {dateTimeText(z.znamo_od)}
                        {z.sdeleni !== 'lze_sdelit' && <span className="stitek tone-neutral">nesdělovat</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
