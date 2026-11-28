// Nemocniční systém (NIS = InterSystems IRIS přes FHIR R4), viz ../backend/API.md „Pacienti z IRIS (NIS)“.
//   VyberZNis  „Přidat pacienta“: hospitalizovaní z NIS + hledání → import
//   StavNis    řádek „V nemocničním systému od …“ / chyba zápisu + „Zkusit znovu“
//   NisLista   na úpravě pacienta: stav zápisu + „Aktualizovat z NIS“
// Když backend běží bez IRIS (503), nic z toho se nevykreslí a sestra pracuje se souborem jako dřív.
import { useCallback, useEffect, useRef, useState } from 'react';
import { aktualizovatZNis, bezNis, odeslatDoNis, pacientiZNis, stavNis } from './api.js';
import { kratce } from '../cas.js';
import { Hodiny } from './Nacitani.jsx';

const hodiny = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', hour: 'numeric', minute: '2-digit' });
const den = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric' });
/** Skutečný čas zápisu: dnes „14:05“, jindy „27. 11. 14:05“. */
function kdy(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return den.format(d) === den.format(new Date()) ? hodiny.format(d) : `${den.format(d)} ${hodiny.format(d)}`;
}

/** Oddělení a pokoj: „Chirurgie B, pokoj 12“ už pokoj obsahuje, jinak ho přidat. */
function kdeLezi(h) {
  if (!h) return null;
  const pokoj = h.pokoj && !(h.oddeleni ?? '').includes(h.pokoj) ? `pokoj ${h.pokoj}` : null;
  return [h.oddeleni, pokoj].filter(Boolean).join(', ') || null;
}

// --- výběr pacienta z NIS ------------------------------------------------------

/**
 * @param onVybrano (pacient z /api/iris/pacienti) → import dělá NovyPacient (stejná větev jako FHIR Bundle)
 * @param busy  import právě běží
 */
export function VyberZNis({ onVybrano, busy }) {
  const [q, setQ] = useState('');
  const [pacienti, setPacienti] = useState(null);
  const [stav, setStav] = useState('nacitam'); // nacitam | ok | vypnuto | chyba
  const [chyba, setChyba] = useState(null);
  const [vybrany, setVybrany] = useState(null); // fhir_id, u kterého běží import
  const posledni = useRef(0); // starší odpověď hledání nesmí přepsat novější

  useEffect(() => {
    const cislo = ++posledni.current;
    const hledat = q.trim();
    const t = setTimeout(
      () => {
        setStav((s) => (s === 'vypnuto' ? s : 'nacitam'));
        pacientiZNis(hledat)
          .then((p) => {
            if (cislo !== posledni.current) return;
            setPacienti(p);
            setStav('ok');
          })
          .catch((e) => {
            if (cislo !== posledni.current) return;
            setChyba(e);
            setStav(bezNis(e) ? 'vypnuto' : 'chyba');
          });
      },
      hledat ? 300 : 0,
    );
    return () => clearTimeout(t);
  }, [q]);

  if (stav === 'vypnuto') return null;

  return (
    <section className="s-sekce s-nis" aria-labelledby="nis-nadpis">
      <div>
        <h2 id="nis-nadpis">Pacient z nemocničního systému</h2>
        <p className="s-pozn">Bez hledání jsou tu všichni, kdo teď leží v nemocnici. Výběr pacienta převezme jeho kartu a vyplní formulář.</p>
      </div>

      <div className="s-pole">
        <label htmlFor="nis-hledat">Hledat podle jména nebo identifikátoru</label>
        <input id="nis-hledat" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="např. Novák nebo FIKT-001" autoComplete="off" />
      </div>

      {stav === 'chyba' && (
        <div className="s-box chyba" role="alert">
          <strong>Nemocniční systém neodpovídá.</strong> {chyba?.status === 502 && chyba.message} Kartu můžete nahrát ze souboru níž.
        </div>
      )}
      {stav === 'nacitam' && !pacienti && (
        <p className="s-pozn s-nis-nacitam">
          <Hodiny /> Načítám pacienty z nemocničního systému…
        </p>
      )}
      {stav !== 'chyba' && pacienti && !pacienti.length && (
        <p className="s-prazdno">{q.trim() ? 'Nikoho takového nemocniční systém nezná.' : 'V nemocnici teď podle systému nikdo neleží. Zkuste pacienta vyhledat.'}</p>
      )}

      {stav !== 'chyba' && pacienti?.length > 0 && (
        <ul className={`s-nis-seznam ${stav === 'nacitam' ? 'obnovuje' : ''}`} aria-busy={stav === 'nacitam'}>
          {pacienti.map((p) => {
            const vAplikaci = p.v_aplikaci && !p.v_aplikaci.archivovany ? p.v_aplikaci : null;
            const kde = kdeLezi(p.hospitalizace);
            return (
              <li key={p.fhir_id}>
                <div className="s-nis-kdo">
                  <strong>{p.jmeno}</strong>
                  <span className="s-pozn">
                    {[p.rocnik && `ročník ${p.rocnik}`, p.karta_id].filter(Boolean).join(' · ')}
                  </span>
                </div>
                <div className="s-nis-kde">
                  {p.hospitalizace ? (
                    <>
                      <span>{kde ?? 'Leží v nemocnici'}</span>
                      {p.hospitalizace.od && <span className="s-pozn">od {kratce(p.hospitalizace.od)}</span>}
                    </>
                  ) : (
                    <span className="s-pozn">Teď neleží v nemocnici</span>
                  )}
                </div>
                <div className="s-nis-akce">
                  {vAplikaci ? (
                    <>
                      <span className="s-stitek neutral">Už v aplikaci (verze {vAplikaci.verze_karty})</span>
                      <a href={`#/upravit/${vAplikaci.pacient_id}`} className="s-btn s-btn-sm">
                        Upravit
                      </a>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="s-btn s-btn-sm s-btn-primary"
                      disabled={busy}
                      onClick={async () => {
                        setVybrany(p.fhir_id);
                        try {
                          await onVybrano(p);
                        } finally {
                          setVybrany(null);
                        }
                      }}
                    >
                      {busy && vybrany === p.fhir_id ? <><Hodiny /> Načítám…</> : 'Vybrat'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// --- stav zápisu do NIS ----------------------------------------------------------

/** Poslední zápis do NIS. Obnoví se po SSE „iris“ (Poplach.jsx → „planno-zmena“), a dokud zápis běží, i každé 2 s.
 *  → { stav: null | { fhir_id, souhrn, chyba, cas, probiha }, vypnuto, nacti } */
function useStavNis(id) {
  const [stav, setStav] = useState(null);
  const [vypnuto, setVypnuto] = useState(false);
  const nacti = useCallback(
    () =>
      stavNis(id)
        .then((s) => {
          setStav(s);
          setVypnuto(false);
        })
        .catch((e) => {
          // Bez IRIS nic neukazovat. Jiná chyba (backend na chvíli neodpovídá) = nechat poslední známý stav.
          if (bezNis(e)) setVypnuto(true);
        }),
    [id],
  );
  useEffect(() => {
    nacti();
    window.addEventListener('planno-zmena', nacti);
    return () => window.removeEventListener('planno-zmena', nacti);
  }, [nacti]);
  useEffect(() => {
    if (!(stav?.probiha > 0)) return undefined;
    const t = setInterval(nacti, 2000);
    return () => clearInterval(t);
  }, [stav?.probiha, nacti]);
  return { stav, vypnuto, nacti };
}

function StavText({ id, stav, nacti }) {
  const [posilam, setPosilam] = useState(false);
  const [chybaZnovu, setChybaZnovu] = useState(null);

  async function znovu() {
    setPosilam(true);
    setChybaZnovu(null);
    try {
      await odeslatDoNis(id);
    } catch (e) {
      setChybaZnovu(e.message);
    } finally {
      setPosilam(false);
      nacti();
    }
  }

  if (!stav) return null;
  if (stav.probiha > 0) {
    return (
      <p className="s-nis-stav" role="status">
        <Hodiny /> Zapisuje se do nemocničního systému…
      </p>
    );
  }
  if (stav.chyba) {
    return (
      <div className="s-nis-stav chyba" role="alert">
        <span>
          <strong>Zápis do nemocničního systému selhal:</strong> {chybaZnovu ?? stav.chyba}
        </span>
        <button type="button" className="s-btn s-btn-sm" onClick={znovu} disabled={posilam}>
          {posilam ? <><Hodiny /> Zapisuji…</> : 'Zkusit znovu'}
        </button>
      </div>
    );
  }
  if (stav.souhrn) {
    return (
      <p className="s-nis-stav ok" role="status">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="s-nis-ikona">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        V nemocničním systému{stav.cas ? ` od ${kdy(stav.cas)}` : ''}
      </p>
    );
  }
  return null;
}

/** Řádek se stavem zápisu do NIS (náhled, seznam po odeslání). Bez IRIS nebo bez zápisu nic. */
export function StavNis({ id }) {
  const { stav, vypnuto, nacti } = useStavNis(id);
  if (vypnuto) return null;
  return <StavText id={id} stav={stav} nacti={nacti} />;
}

// --- úprava pacienta: stav + „Aktualizovat z NIS“ ----------------------------------

/**
 * @param onAktualizovano ({ verze }) nová verze karty z NIS → náhled změn (dělá Upravit v Sestra.jsx)
 */
export function NisLista({ id, onAktualizovano }) {
  const { stav, vypnuto, nacti } = useStavNis(id);
  const [busy, setBusy] = useState(false);
  const [hlaska, setHlaska] = useState(null); // { text, chyba, chyby }

  async function aktualizovat() {
    setBusy(true);
    setHlaska(null);
    try {
      const r = await aktualizovatZNis(id);
      if (r.zmena === false) setHlaska({ text: 'V nemocničním systému není nic nového.' });
      else await onAktualizovano(r);
    } catch (e) {
      setHlaska({
        chyba: true,
        chyby: e.chyby,
        text:
          e.status === 404
            ? 'Tohoto pacienta nemocniční systém nezná (např. byl nahraný ze souboru).'
            : e.status === 422
              ? 'Z údajů v nemocničním systému nejde složit kartu:'
              : `Nemocniční systém neodpovídá. ${e.message}`,
      });
    } finally {
      setBusy(false);
    }
  }

  if (vypnuto || !stav) return null;
  const neniCoUkazat = !(stav.probiha > 0 || stav.chyba || stav.souhrn);
  return (
    <>
      <div className="s-nis-lista">
        <div className="s-nis-lista-stav">
          <span className="s-cas-label">Nemocniční systém</span>
          {neniCoUkazat ? <span className="s-pozn">Od spuštění serveru se nic nezapisovalo.</span> : <StavText id={id} stav={stav} nacti={nacti} />}
        </div>
        <button type="button" className="s-btn s-btn-sm" onClick={aktualizovat} disabled={busy}>
          {busy ? <><Hodiny /> Načítám z NIS…</> : 'Aktualizovat z NIS'}
        </button>
      </div>
      {hlaska && (
        <div className={`s-box ${hlaska.chyba ? 'chyba' : 'ok'}`} role={hlaska.chyba ? 'alert' : 'status'}>
          {hlaska.text}
          {hlaska.chyby?.length > 0 && (
            <ul>
              {hlaska.chyby.map((c) => (
                <li key={c}>
                  <code>{c}</code>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
