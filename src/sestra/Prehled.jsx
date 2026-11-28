// Přehled oddělení (#/prehled): všichni aktivní pacienti na jedné obrazovce, seřazení podle
// naléhavosti: „je mi špatně“ → volá sestru → nerozumí → plán čeká na odeslání → nejbližší výkon.
// Jídlo a pití a další výkon jsou z toho, co pacient právě vidí na tabletu
// (GET /api/pacienti/{id}/plan-pacienta: souhrnná věta jidlo_piti a věta `dalsi`).
// Obnovuje se sám po každé události z backendu (planno-zmena z Poplach.jsx), pro jistotu i každých 30 s.
import { useCallback, useEffect, useState } from 'react';
import { planPacienta, seznamPacientu } from './api.js';
import { kratce } from '../cas.js';
import Nacitani from './Nacitani.jsx';

const JIDLO = {
  ano: { text: 'Smí jíst', tone: 'ok' },
  ne: { text: 'Nalačno', tone: 'chyba' },
  nevime: { text: 'Zatím nevíme', tone: 'pozor' },
  zeptat_se: { text: 'Zeptat se sestry', tone: 'pozor' },
};

const PLAN = {
  ceka_na_schvaleni: { text: 'Čeká na odeslání', tone: 'pozor' },
  schvaleno: { text: 'Odesláno', tone: 'ok' },
  zadny: { text: 'Bez plánu', tone: 'neutral' },
};

/** „za 2 h 15 min“ vůči simulovanému „teď“ pacienta. */
function za(cas, ted) {
  const min = Math.round((Date.parse(cas) - Date.parse(ted)) / 60000);
  if (Number.isNaN(min) || min < 0) return null;
  if (min < 60) return `za ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `za ${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
  const dny = Math.floor(h / 24);
  return `za ${dny} ${dny < 5 ? 'dny' : 'dní'}`;
}

/** Co z plánu pacienta potřebuje přehled: jídlo (souhrn + nejbližší začátek lačnění) a další výkon. */
function zPlanu(plan) {
  const vety = plan?.vety ?? [];
  const jidlo = vety.filter((v) => v.oblast === 'jidlo_piti');
  const souhrn = jidlo[0] ?? null;
  const ted = Date.parse(plan?.sim_cas);
  const lacneniOd = jidlo
    .filter((v) => v.stav === 'ne' && v.od && Date.parse(v.od) > ted)
    .sort((a, b) => Date.parse(a.od) - Date.parse(b.od))[0];
  const dalsi = vety.find((v) => v.id === plan?.dalsi) ?? null;
  return { souhrn, lacneniOd: lacneniOd?.od ?? null, dalsi, meniSe: Boolean(plan?.meni_se) };
}

/** Menší číslo = naléhavější. */
function poradi(p) {
  const u = p.upozorneni ?? {};
  if (u.je_mi_zle > 0) return 0;
  if (u.zavolat_sestru > 0) return 1;
  if (u.nerozumi > 0) return 2;
  if (p.stav_planu === 'ceka_na_schvaleni') return 3;
  return 4;
}

function serad(a, b) {
  const r = poradi(a) - poradi(b);
  if (r) return r;
  // pak podle toho, kdo má výkon nejdřív (vůči vlastnímu „teď“), bez výkonu na konec
  const doVykonu = (p) => (p.plan?.dalsi?.cas ? Date.parse(p.plan.dalsi.cas) - Date.parse(p.sim_cas) : Infinity);
  const d = doVykonu(a) - doVykonu(b);
  if (d) return d;
  return String(a.pokoj ?? '').localeCompare(String(b.pokoj ?? ''), 'cs', { numeric: true });
}

function Upozorneni({ u = {} }) {
  const polozky = [
    u.je_mi_zle > 0 && { text: 'Je mi špatně', pocet: u.je_mi_zle, tone: 'chyba' },
    u.zavolat_sestru > 0 && { text: 'Volá sestru', pocet: u.zavolat_sestru, tone: 'pozor' },
    u.nerozumi > 0 && { text: 'Nerozumí', pocet: u.nerozumi, tone: 'pozor' },
  ].filter(Boolean);
  if (!polozky.length) return <span className="s-pozn">Nic</span>;
  return (
    <div className="s-prehled-stitky">
      {polozky.map((x) => (
        <span key={x.text} className={`s-stitek ${x.tone}`}>
          {x.text}
          {x.pocet > 1 && ` ×${x.pocet}`}
        </span>
      ))}
    </div>
  );
}

function Jidlo({ plan }) {
  if (!plan) return <span className="s-pozn">–</span>;
  const stav = JIDLO[plan.souhrn?.stav];
  return (
    <div className="s-prehled-bunka">
      {stav ? <span className={`s-stitek ${stav.tone}`}>{stav.text}</span> : <span className="s-pozn">–</span>}
      {plan.lacneniOd && <small>Nalačno od {kratce(plan.lacneniOd)}</small>}
      {plan.meniSe && <small>Plán se mění, pacient má zatím „zeptat se sestry“</small>}
    </div>
  );
}

function Vykon({ plan, simCas }) {
  if (!plan) return <span className="s-pozn">–</span>;
  const v = plan.dalsi;
  if (!v) return <span className="s-pozn">{plan.meniSe ? 'Ukáže se po odeslání plánu' : 'Nic potvrzeného'}</span>;
  const kdy = za(v.cas, simCas);
  return (
    <div className="s-prehled-bunka">
      <strong>{v.nazev ?? v.text}</strong>
      <small>
        {kratce(v.cas)}
        {kdy && ` · ${kdy}`}
      </small>
    </div>
  );
}

export default function Prehled() {
  const [pacienti, setPacienti] = useState(null);
  const [chyba, setChyba] = useState(null);

  const nacti = useCallback(async () => {
    try {
      const seznam = await seznamPacientu();
      const plany = await Promise.all(seznam.map((p) => planPacienta(p.id).then(zPlanu, () => null)));
      setPacienti(seznam.map((p, i) => ({ ...p, plan: plany[i] })).sort(serad));
      setChyba(null);
    } catch (e) {
      setChyba(e);
    }
  }, []);

  useEffect(() => {
    nacti();
    const id = setInterval(nacti, 30000);
    window.addEventListener('planno-zmena', nacti);
    return () => {
      clearInterval(id);
      window.removeEventListener('planno-zmena', nacti);
    };
  }, [nacti]);

  const pocet = (f) => pacienti?.filter(f).length ?? 0;
  const souhrn = pacienti && [
    { text: 'Je mi špatně', n: pocet((p) => p.upozorneni?.je_mi_zle > 0), tone: 'chyba' },
    { text: 'Volá sestru nebo nerozumí', n: pocet((p) => p.upozorneni?.zavolat_sestru > 0 || p.upozorneni?.nerozumi > 0), tone: 'pozor' },
    { text: 'Plán čeká na odeslání', n: pocet((p) => p.stav_planu === 'ceka_na_schvaleni'), tone: 'pozor' },
    { text: 'Nalačno', n: pocet((p) => p.plan?.souhrn?.stav === 'ne'), tone: 'neutral' },
  ];

  return (
    <>
      <div className="s-hlava">
        <h1>Přehled oddělení</h1>
      </div>
      <p className="s-pozn">
        Nahoře, kdo potřebuje sestru nebo čeká na odeslání plánu, pak podle nejbližšího výkonu. Jídlo a výkon jsou tak, jak je
        pacient vidí na tabletu, časy v jeho simulovaném čase.
      </p>

      {chyba && (
        <div className="s-box chyba" role="alert">
          Přehled se nepodařilo načíst: {chyba.message} Běží backend?
        </div>
      )}
      {!pacienti && !chyba && <Nacitani text="Načítám přehled…" />}
      {pacienti && !pacienti.length && <p className="s-prazdno">Zatím tu nikdo není.</p>}

      {pacienti?.length > 0 && (
        <>
          <ul className="s-prehled-souhrn" aria-label="Souhrn">
            {souhrn.map((s) => (
              <li key={s.text} className={s.n ? `s-prehled-souhrn-${s.tone}` : undefined}>
                <strong>{s.n}</strong> {s.text}
              </li>
            ))}
          </ul>

          <table className="s-prehled">
            <thead>
              <tr>
                <th>Pokoj</th>
                <th>Pacient</th>
                <th>Upozornění</th>
                <th>Jídlo a pití</th>
                <th>Další výkon</th>
                <th>Plán</th>
                <th>
                  <span className="sr-only">Akce</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pacienti.map((p) => {
                const plan = PLAN[p.stav_planu] ?? PLAN.zadny;
                return (
                  <tr key={p.id} className={p.upozorneni?.je_mi_zle > 0 ? 's-radek-zle' : undefined}>
                    <td className="s-pokoj" data-popis="Pokoj">
                      {p.pokoj ?? '–'}
                    </td>
                    <td data-popis="Pacient">
                      <strong>{p.jmeno}</strong>
                      <div className="s-pozn">
                        {p.karta_id} · teď {kratce(p.sim_cas)}
                      </div>
                    </td>
                    <td data-popis="Upozornění">
                      <Upozorneni u={p.upozorneni} />
                    </td>
                    <td data-popis="Jídlo a pití">
                      <Jidlo plan={p.plan} />
                    </td>
                    <td data-popis="Další výkon">
                      <Vykon plan={p.plan} simCas={p.sim_cas} />
                    </td>
                    <td data-popis="Plán">
                      {p.stav_planu === 'ceka_na_schvaleni' ? (
                        <a href={`#/nahled/${p.id}`} className={`s-stitek ${plan.tone} s-stitek-odkaz`}>
                          {plan.text}
                        </a>
                      ) : (
                        <span className={`s-stitek ${plan.tone}`}>{plan.text}</span>
                      )}
                    </td>
                    <td className="s-akce">
                      <a href={`#/historie/${p.id}`} className="s-btn s-btn-sm">
                        Historie
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
