// Stránka pro sestru (/sestra). Bez přihlášení – vědomé zjednodušení (mimo zadání).
//   #/              pacienti: Kód pro tablet, Upravit, Archivovat
//   #/archiv        archivovaní pacienti: Obnovit (vrátí se se všemi verzemi karty)
//   #/novy          přidat pacienta (JSON karta → formulář) → pak kód pro tablet
//   #/upravit/{id}  upravit pacienta (uloží novou verzi karty)
//   #/kod/{id}      kód pro tablet (6 číslic, 30 minut, jde vygenerovat znovu)
//   #/udaj/{id}     nový údaj (živá změna od garanta)
//   #/nahled/{id}   náhled změn → Poslat pacientovi (až pak je pacient uvidí); /novy = pak kód
//
// Archivovaného pacienta jde přidat znovu (stejná karta): vznikne nový pacient s verzí 1
// a archivovaný zůstane v archivu. Obnovit ho pak nejde, dokud je aktivní ten nový.
import { useCallback, useEffect, useState } from 'react';
import { archivovat, nacistKartu, obnovit, otevrenaUpozorneni, plany, seznamPacientu } from './api.js';
import { kratce } from '../cas.js';
import NovyPacient from './NovyPacient.jsx';
import KodTabletu from './KodTabletu.jsx';
import Poplach from './Poplach.jsx';
import NovyUdaj from './NovyUdaj.jsx';
import Nacitani, { Hodiny } from './Nacitani.jsx';
import Nahled from './Nahled.jsx';
import { StavNis } from './Nis.jsx';

const STAV_PLANU = {
  ceka_na_schvaleni: { text: 'Čeká na schválení', tone: 'pozor' },
  schvaleno: { text: 'Schváleno', tone: 'ok' },
  zadny: { text: 'Bez plánu', tone: 'neutral' },
};

function useHash() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => setHash(location.hash || '#/');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

const jdi = (h) => (location.hash = h);

/** Seznam pacientů (aktivní nebo archiv), obnovuje se každých 10 s. */
/** Seznam pacientů (aktivní nebo archiv) + věty, kterým aktivní pacienti nerozumí.
 *  Obnovuje se hned po události z backendu (Poplach.jsx pošle „planno-zmena“) a každých 10 s. */
function usePacienti(archiv) {
  const [pacienti, setPacienti] = useState(null);
  const [nerozumi, setNerozumi] = useState({}); // pacient_id → [{ veta_text, vytvoreno_at }, …]
  const [chyba, setChyba] = useState(null);
  const nacti = useCallback(() => {
    seznamPacientu({ archiv })
      .then((p) => {
        setPacienti(p);
        setChyba(null);
      })
      .catch(setChyba);
    if (!archiv) {
      otevrenaUpozorneni()
        .then((u) => {
          const m = {};
          for (const x of u.filter((x) => x.typ === 'nerozumi')) (m[x.pacient_id] ??= []).push(x);
          setNerozumi(m);
        })
        .catch(() => {});
    }
  }, [archiv]);
  useEffect(() => {
    nacti();
    const id = setInterval(nacti, 10000);
    window.addEventListener('planno-zmena', nacti);
    return () => {
      clearInterval(id);
      window.removeEventListener('planno-zmena', nacti);
    };
  }, [nacti]);
  return { pacienti, nerozumi, chyba, nacti };
}

// --- potvrzení archivace -----------------------------------------------------

function PotvrditArchivaci({ pacient, onAno, onNe }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="s-dialog-pozadi" onClick={onNe}>
      <div className="s-dialog" role="alertdialog" aria-modal="true" aria-labelledby="archiv-nadpis" onClick={(e) => e.stopPropagation()}>
        <h2 id="archiv-nadpis">Archivovat pacienta {pacient.jmeno}?</h2>
        <p>Zmizí ze seznamu a tablet se odpojí. Z archivu jde kdykoli obnovit.</p>
        <div className="s-dialog-akce">
          <button type="button" className="s-btn" onClick={onNe} autoFocus>
            Zrušit
          </button>
          <button
            type="button"
            className="s-btn s-btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onAno();
            }}
          >
            {busy ? <><Hodiny /> Archivuji…</> : 'Archivovat'}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- ikona „nerozumí“: po kliknutí ukáže, čemu konkrétně -------------------------

const hodiny = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', hour: 'numeric', minute: '2-digit' });

/**
 * Otevře úpravu pacienta rovnou na údaji karty, ze kterého věta vychází (věta má `zdroje`,
 * např. ["O05"]). Když zdroj nejde zjistit, otevře úpravu pacienta bez výběru.
 */
async function upravitVetu(pacientId, vetaId) {
  let zdroj = '';
  try {
    const { schvaleny, koncept } = await plany(pacientId);
    const veta = [...(schvaleny?.vety ?? []), ...(koncept?.vety ?? [])].find((x) => x.id === vetaId);
    zdroj = veta?.zdroje?.find((z) => /^[OUVP]\d+$/.test(z)) ?? '';
  } catch {
    // bez zdroje – otevře se aspoň úprava pacienta
  }
  jdi(`#/upravit/${pacientId}${zdroj ? `/${zdroj}` : ''}`);
}

function Nerozumi({ pacient, pocet, vety }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="s-nerozumi-obal">
      <button type="button" className="s-ikona-nerozumi" aria-expanded={open} onClick={() => setOpen(!open)} title="Čemu pacient nerozumí">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="11" />
          <path d="M9.3 9.3a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.2.9-1.2 1.7M12 17.2h.01" />
        </svg>
        Nerozumí {pocet}
      </button>
      {open && (
        <div className="s-nerozumi-panel" role="dialog" aria-label={`Čemu ${pacient.jmeno} nerozumí`}>
          <div className="s-nerozumi-hlava">
            <strong>{pacient.jmeno} nerozumí:</strong>
            <button type="button" className="s-btn s-btn-text" onClick={() => setOpen(false)}>
              Zavřít
            </button>
          </div>
          {vety.length ? (
            <ul>
              {vety.map((v) => (
                <li key={v.id}>
                  <p>„{v.veta_text}“</p>
                  <div className="s-nerozumi-radek">
                    <small>od {hodiny.format(new Date(v.vytvoreno_at))}</small>
                    <button type="button" className="s-btn s-btn-sm" onClick={() => upravitVetu(pacient.id, v.veta_id)}>
                      Upravit v kartě
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Nacitani />
          )}
          <p className="s-pozn">Zmizí, až pacient u věty dá „Rozumím“.</p>
        </div>
      )}
    </span>
  );
}

// --- tabulka pacientů (aktivní i archiv) ----------------------------------------

function Tabulka({ pacienti, archiv, akce, nerozumi = {} }) {
  return (
    <table className="s-tabulka">
      <thead>
        <tr>
          <th>Pokoj</th>
          <th>Pacient</th>
          {archiv ? <th>Archivováno</th> : <th>Plán</th>}
          {!archiv && <th className="s-stred">Upozornění</th>}
          <th>Simulovaný čas</th>
          <th>
            <span className="sr-only">Akce</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {pacienti.map((p) => {
          const stav = STAV_PLANU[p.stav_planu] ?? STAV_PLANU.zadny;
          const up = p.upozorneni ?? {};
          return (
            <tr key={p.id} className={up.je_mi_zle > 0 ? 's-radek-zle' : undefined}>
              <td className="s-pokoj">{p.pokoj ?? '–'}</td>
              <td>
                <strong>{p.jmeno}</strong>
                <div className="s-pozn">
                  {p.karta_id} · karta v{p.verze_karty}
                  {!archiv && p.sparovano > 0 && ' · tablet spárovaný'}
                </div>
              </td>
              {archiv ? (
                <td className="s-pozn">{kratce(p.archivovan_at)}</td>
              ) : (
                <td>
                  {p.stav_planu === 'ceka_na_schvaleni' ? (
                    <a href={`#/nahled/${p.id}`} className={`s-stitek ${stav.tone} s-stitek-odkaz`}>
                      {stav.text}
                    </a>
                  ) : (
                    <span className={`s-stitek ${stav.tone}`}>{stav.text}</span>
                  )}
                </td>
              )}
              {!archiv && (
                <td className="s-stred">
                  <div className="s-znacky">
                    {up.je_mi_zle > 0 && <span className="s-stitek chyba">Je mu/jí zle</span>}
                    {up.zavolat_sestru > 0 && <span className="s-stitek pozor">Volá sestru</span>}
                    {up.nerozumi > 0 && <Nerozumi pacient={p} pocet={up.nerozumi} vety={nerozumi[p.id] ?? []} />}
                  </div>
                </td>
              )}
              <td className="s-pozn">{kratce(p.sim_cas)}</td>
              <td className="s-akce">{akce(p)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// --- aktivní pacienti -----------------------------------------------------------

/** @param odeslano  id pacienta, kterému sestra právě poslala plán → pod hláškou stav zápisu do NIS */
function Pacienti({ zprava, odeslano }) {
  const { pacienti, nerozumi, chyba, nacti } = usePacienti(false);
  const [archivovany, setArchivovany] = useState(null);
  const [hlaska, setHlaska] = useState(null);

  return (
    <>
      <div className="s-hlava">
        <h1>Pacienti</h1>
        <a href="#/novy" className="s-btn s-btn-primary">
          <span aria-hidden="true">+</span> Přidat pacienta
        </a>
      </div>

      {(hlaska ?? zprava) && (
        <div className={`s-box ${hlaska?.chyba ? 'chyba' : 'ok'}`} role="status">
          {hlaska?.text ?? zprava}
        </div>
      )}
      {!hlaska && zprava && odeslano && <StavNis id={odeslano} />}
      {chyba && (
        <div className="s-box chyba" role="alert">
          Seznam pacientů se nepodařilo načíst: {chyba.message} Běží backend?
        </div>
      )}

      {!pacienti && !chyba && <Nacitani text="Načítám pacienty…" />}
      {pacienti && !pacienti.length && <p className="s-prazdno">Zatím tu nikdo není. Přidejte prvního pacienta.</p>}
      {pacienti?.length > 0 && (
        <Tabulka
          pacienti={pacienti}
          nerozumi={nerozumi}
          akce={(p) => (
            <>
              {p.stav_planu === 'ceka_na_schvaleni' && (
                <a href={`#/nahled/${p.id}`} className="s-btn s-btn-sm s-btn-primary">
                  Náhled a odeslání
                </a>
              )}
              <a href={`#/kod/${p.id}`} className="s-btn s-btn-sm">
                Kód pro tablet
              </a>
              <a href={`#/upravit/${p.id}`} className="s-btn s-btn-sm">
                Upravit
              </a>
              <a href={`#/udaj/${p.id}`} className="s-btn s-btn-sm">
                Nový údaj
              </a>
              <button type="button" className="s-btn s-btn-sm" onClick={() => setArchivovany(p)}>
                Archivovat
              </button>
            </>
          )}
        />
      )}

      {archivovany && (
        <PotvrditArchivaci
          pacient={archivovany}
          onNe={() => setArchivovany(null)}
          onAno={async () => {
            try {
              await archivovat(archivovany.id);
              setHlaska({ text: `${archivovany.jmeno} je v archivu.` });
            } catch (e) {
              setHlaska({ chyba: true, text: `${archivovany.jmeno} se nepodařilo archivovat: ${e.message}` });
            }
            setArchivovany(null);
            nacti();
          }}
        />
      )}
    </>
  );
}

// --- archiv --------------------------------------------------------------------

function Archiv() {
  const { pacienti, chyba, nacti } = usePacienti(true);
  const [hlaska, setHlaska] = useState(null);
  const [busy, setBusy] = useState(null);

  async function obnov(p) {
    setBusy(p.id);
    try {
      await obnovit(p.id);
      setHlaska({ text: `${p.jmeno} je zpět mezi pacienty (karta v${p.verze_karty}).` });
    } catch (e) {
      setHlaska({
        chyba: true,
        text:
          e.status === 409
            ? `${p.jmeno} už je mezi aktivními pacienty (karta byla nahraná znovu). Nejdřív archivujte toho aktivního.`
            : `${p.jmeno} se nepodařilo obnovit: ${e.message}`,
      });
    } finally {
      setBusy(null);
      nacti();
    }
  }

  return (
    <>
      <div className="s-hlava">
        <h1>Archiv</h1>
      </div>
      <p className="s-pozn">Obnovený pacient se vrátí se všemi verzemi karty. Znovu nahraná karta založí nového pacienta.</p>

      {hlaska && (
        <div className={`s-box ${hlaska.chyba ? 'chyba' : 'ok'}`} role="status">
          {hlaska.text}
        </div>
      )}
      {chyba && (
        <div className="s-box chyba" role="alert">
          Archiv se nepodařilo načíst: {chyba.message} Běží backend?
        </div>
      )}

      {!pacienti && !chyba && <Nacitani text="Načítám archiv…" />}
      {pacienti && !pacienti.length && <p className="s-prazdno">Archiv je prázdný.</p>}
      {pacienti?.length > 0 && (
        <Tabulka
          archiv
          pacienti={pacienti}
          akce={(p) => (
            <button type="button" className="s-btn s-btn-sm" disabled={busy === p.id} onClick={() => obnov(p)}>
              {busy === p.id ? <><Hodiny /> Obnovuji…</> : 'Obnovit'}
            </button>
          )}
        />
      )}
    </>
  );
}

// --- úprava (načte kartu z backendu) -------------------------------------------

function Upravit({ id, zvyraznit, onUlozeno }) {
  const [data, setData] = useState(null);
  const [simCas, setSimCas] = useState(null); // „teď“ pacienta – předvyplní časy nových položek
  const [chyba, setChyba] = useState(null);
  useEffect(() => {
    nacistKartu(id).then(setData).catch(setChyba);
    seznamPacientu()
      .then((p) => setSimCas(p.find((x) => x.id === id)?.sim_cas ?? null))
      .catch(() => {});
  }, [id]);

  if (chyba) {
    return (
      <div className="s-box chyba" role="alert">
        Kartu se nepodařilo načíst: {chyba.message} <a href="#/">Zpět na seznam</a>
      </div>
    );
  }
  if (!data) return <Nacitani text="Načítám kartu…" />;
  return (
    <NovyPacient
      key={id}
      upravit={data}
      simCas={simCas}
      pacientId={id}
      onSimCas={setSimCas}
      zvyraznit={zvyraznit}
      onUlozeno={onUlozeno}
      // Nová verze karty z NIS → náhled změn → Poslat pacientovi.
      onAktualizovanoZNis={(r) => onUlozeno({ zmena: true, zprava: `Karta načtená z nemocničního systému, verze ${r.verze}.` })}
    />
  );
}

// --- kód pro tablet ------------------------------------------------------------

function Kod({ id, novy, zprava, odeslano }) {
  const { pacienti } = usePacienti(false);
  const pacient = pacienti?.find((p) => p.id === id) ?? (novy?.id === id ? novy : null);
  return (
    <>
      <div className="s-hlava">
        <h1>Kód pro tablet</h1>
        <a href="#/" className="s-btn">
          Hotovo, zpět na seznam
        </a>
      </div>
      {zprava && novy?.id === id && (
        <div className="s-box ok" role="status">
          {zprava}
        </div>
      )}
      {odeslano === id && <StavNis id={id} />}
      {pacient ? <KodTabletu pacient={pacient} /> : <Nacitani text="Načítám pacienta…" />}
    </>
  );
}

// --- celá stránka --------------------------------------------------------------

export default function Sestra() {
  const hash = useHash();
  const [zprava, setZprava] = useState(null);
  const [novy, setNovy] = useState(null); // právě přidaný pacient { id, jmeno }
  const [odeslano, setOdeslano] = useState(null); // id pacienta, kterému právě odešel plán → stav zápisu do NIS
  const [, stranka, id, zdroj] = hash.split('/');

  // Hláška po uložení platí jen do dalšího přepnutí na jinou stránku než seznam / kód.
  useEffect(() => {
    if (!['', 'kod', 'nahled'].includes(stranka ?? '')) {
      setZprava(null);
      setOdeslano(null);
    }
  }, [stranka]);

  let obsah;
  if (stranka === 'novy') {
    obsah = (
      <NovyPacient
        onUlozeno={(r) => {
          setZprava(r.zprava);
          if (r.novy) setNovy({ id: r.pacient_id, jmeno: r.jmeno });
          // Změněný plán nejdřív do náhledu; pacient ho uvidí až po „Poslat pacientovi“.
          if (r.zmena) jdi(`#/nahled/${r.pacient_id}${r.novy ? '/novy' : ''}`);
          else jdi(r.novy ? `#/kod/${r.pacient_id}` : '#/');
        }}
      />
    );
  } else if (stranka === 'upravit' && id) {
    obsah = (
      <Upravit
        id={id}
        zvyraznit={zdroj}
        onUlozeno={(r) => {
          setZprava(r.zprava);
          jdi(r.zmena ? `#/nahled/${id}` : '#/');
        }}
      />
    );
  } else if (stranka === 'kod' && id) {
    obsah = <Kod id={id} novy={novy} zprava={zprava} odeslano={odeslano} />;
  } else if (stranka === 'nahled' && id) {
    obsah = (
      <Nahled
        key={id}
        id={id}
        novy={zdroj === 'novy'}
        onPoslano={({ jmeno }) => {
          setZprava(`Změny jsou odeslané. ${jmeno} je uvidí na tabletu.`);
          setOdeslano(id);
          jdi(zdroj === 'novy' ? `#/kod/${id}` : '#/');
        }}
      />
    );
  } else if (stranka === 'archiv') {
    obsah = <Archiv />;
  } else if (stranka === 'udaj' && id) {
    obsah = (
      <NovyUdaj
        id={id}
        onHotovo={(r) => {
          const zmena = r.prepocet?.vysledek && r.prepocet.vysledek !== 'beze_zmeny';
          setZprava(`Údaj ${r.id} uložen. ${zmena ? 'Plán se změnil a čeká na odeslání pacientovi.' : 'Plán se nezměnil.'}`);
          jdi(zmena ? `#/nahled/${id}` : '#/');
        }}
      />
    );
  } else {
    obsah = <Pacienti zprava={zprava} odeslano={odeslano} />;
  }

  const vArchivu = stranka === 'archiv';
  return (
    <div className="s-app">
      <header className="s-header">
        <a href="/sestra#/" aria-label="planno – seznam pacientů">
          <img src="/logo/planno.svg" alt="planno" height="30" />
        </a>
        <span className="s-role">Sestra</span>
        <nav className="s-nav" aria-label="Sekce">
          <a href="#/" aria-current={!vArchivu ? 'page' : undefined}>
            Pacienti
          </a>
          <a href="#/archiv" aria-current={vArchivu ? 'page' : undefined}>
            Archiv
          </a>
        </nav>
      </header>
      <main className="s-main">{obsah}</main>
      {/* „Je mi špatně“ přes celou obrazovku, na každé stránce sestry */}
      <Poplach />
    </div>
  );
}
