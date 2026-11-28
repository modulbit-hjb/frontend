// Stránka pro sestru (/sestra). Bez přihlášení – vědomé zjednodušení (mimo zadání).
//   #/              pacienti: Kód pro tablet, Upravit, Archivovat
//   #/archiv        archivovaní pacienti: Obnovit (vrátí se se všemi verzemi karty)
//   #/novy          přidat pacienta (JSON karta → formulář) → pak kód pro tablet
//   #/upravit/{id}  upravit pacienta (uloží novou verzi karty)
//   #/kod/{id}      kód pro tablet (6 číslic, 30 minut, jde vygenerovat znovu)
//
// Archivovaného pacienta jde přidat znovu (stejná karta): vznikne nový pacient s verzí 1
// a archivovaný zůstane v archivu. Obnovit ho pak nejde, dokud je aktivní ten nový.
import { useCallback, useEffect, useState } from 'react';
import { archivovat, nacistKartu, obnovit, seznamPacientu } from './api.js';
import { kratce } from '../cas.js';
import NovyPacient from './NovyPacient.jsx';
import KodTabletu from './KodTabletu.jsx';
import Poplach from './Poplach.jsx';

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
function usePacienti(archiv) {
  const [pacienti, setPacienti] = useState(null);
  const [chyba, setChyba] = useState(null);
  const nacti = useCallback(() => {
    seznamPacientu({ archiv })
      .then((p) => {
        setPacienti(p);
        setChyba(null);
      })
      .catch(setChyba);
  }, [archiv]);
  useEffect(() => {
    nacti();
    const id = setInterval(nacti, 10000);
    return () => clearInterval(id);
  }, [nacti]);
  return { pacienti, chyba, nacti };
}

// --- potvrzení archivace -----------------------------------------------------

function PotvrditArchivaci({ pacient, onAno, onNe }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="s-dialog-pozadi" onClick={onNe}>
      <div className="s-dialog" role="alertdialog" aria-modal="true" aria-labelledby="archiv-nadpis" onClick={(e) => e.stopPropagation()}>
        <h2 id="archiv-nadpis">Archivovat pacienta {pacient.jmeno}?</h2>
        <p>Zmizí ze seznamu a jeho tablet se odpojí. V archivu zůstane i se všemi verzemi karty a jde ho obnovit.</p>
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
            {busy ? 'Archivuji…' : 'Archivovat'}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- tabulka pacientů (aktivní i archiv) ----------------------------------------

function Tabulka({ pacienti, archiv, akce }) {
  return (
    <table className="s-tabulka">
      <thead>
        <tr>
          <th>Pokoj</th>
          <th>Pacient</th>
          {archiv ? <th>Archivováno</th> : <th>Plán</th>}
          {!archiv && <th>Upozornění</th>}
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
                  <span className={`s-stitek ${stav.tone}`}>{stav.text}</span>
                </td>
              )}
              {!archiv && (
                <td className="s-znacky">
                  {up.je_mi_zle > 0 && <span className="s-stitek chyba">Je mu/jí zle</span>}
                  {up.zavolat_sestru > 0 && <span className="s-stitek pozor">Volá sestru</span>}
                  {up.nerozumi > 0 && <span className="s-stitek pozor">Nerozumí ({up.nerozumi})</span>}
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

function Pacienti({ zprava }) {
  const { pacienti, chyba, nacti } = usePacienti(false);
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
      {chyba && (
        <div className="s-box chyba" role="alert">
          Seznam pacientů se nepodařilo načíst: {chyba.message} Běží backend?
        </div>
      )}

      {pacienti && !pacienti.length && <p className="s-prazdno">Zatím tu nikdo není. Přidejte prvního pacienta.</p>}
      {pacienti?.length > 0 && (
        <Tabulka
          pacienti={pacienti}
          akce={(p) => (
            <>
              <a href={`#/kod/${p.id}`} className="s-btn s-btn-sm">
                Kód pro tablet
              </a>
              <a href={`#/upravit/${p.id}`} className="s-btn s-btn-sm">
                Upravit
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
      <p className="s-pozn">Obnovený pacient se vrátí se všemi verzemi karty. Když jeho kartu nahrajete znovu přes „Přidat pacienta“, vznikne nový pacient s verzí 1.</p>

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

      {pacienti && !pacienti.length && <p className="s-prazdno">Archiv je prázdný.</p>}
      {pacienti?.length > 0 && (
        <Tabulka
          archiv
          pacienti={pacienti}
          akce={(p) => (
            <button type="button" className="s-btn s-btn-sm" disabled={busy === p.id} onClick={() => obnov(p)}>
              {busy === p.id ? 'Obnovuji…' : 'Obnovit'}
            </button>
          )}
        />
      )}
    </>
  );
}

// --- úprava (načte kartu z backendu) -------------------------------------------

function Upravit({ id, onUlozeno }) {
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
  if (!data) return <p className="s-pozn">Načítám kartu…</p>;
  return <NovyPacient key={id} upravit={data} simCas={simCas} pacientId={id} onSimCas={setSimCas} onUlozeno={onUlozeno} />;
}

// --- kód pro tablet ------------------------------------------------------------

function Kod({ id, novy, zprava }) {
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
      {pacient ? <KodTabletu pacient={pacient} /> : <p className="s-pozn">Načítám pacienta…</p>}
    </>
  );
}

// --- celá stránka --------------------------------------------------------------

export default function Sestra() {
  const hash = useHash();
  const [zprava, setZprava] = useState(null);
  const [novy, setNovy] = useState(null); // právě přidaný pacient { id, jmeno }
  const [, stranka, id] = hash.split('/');

  // Hláška po uložení platí jen do dalšího přepnutí na jinou stránku než seznam / kód.
  useEffect(() => {
    if (!['', 'kod'].includes(stranka ?? '')) setZprava(null);
  }, [stranka]);

  let obsah;
  if (stranka === 'novy') {
    obsah = (
      <NovyPacient
        onUlozeno={(r) => {
          setZprava(r.zprava);
          if (r.novy) {
            setNovy({ id: r.pacient_id, jmeno: r.jmeno });
            jdi(`#/kod/${r.pacient_id}`);
          } else jdi('#/');
        }}
      />
    );
  } else if (stranka === 'upravit' && id) {
    obsah = (
      <Upravit
        id={id}
        onUlozeno={(r) => {
          setZprava(r.zprava);
          jdi('#/');
        }}
      />
    );
  } else if (stranka === 'kod' && id) {
    obsah = <Kod id={id} novy={novy} zprava={zprava} />;
  } else if (stranka === 'archiv') {
    obsah = <Archiv />;
  } else {
    obsah = <Pacienti zprava={zprava} />;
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
