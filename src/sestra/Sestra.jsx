// Stránka pro sestru (/sestra): seznam pacientů a vpravo nahoře „Přidat pacienta“.
// Formulář nového pacienta je na /sestra#/novy, archiv na /sestra#/archiv
// (tlačítko Zpět v prohlížeči funguje).
// Bez přihlášení – vědomé zjednodušení, přihlášení je mimo zadání.
import { useCallback, useEffect, useState } from 'react';
import { archivovat, obnovit, seznamPacientu } from './api.js';
import { kratce } from '../cas.js';
import NovyPacient from './NovyPacient.jsx';

const STAV_PLANU = {
  ceka_na_schvaleni: { text: 'Čeká na schválení', tone: 'pozor' },
  schvaleno: { text: 'Schváleno', tone: 'ok' },
  zadny: { text: 'Bez plánu', tone: 'neutral' },
};

function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

function Seznam({ zprava, archiv }) {
  const [pacienti, setPacienti] = useState(null);
  const [chyba, setChyba] = useState(null);
  const [info, setInfo] = useState(null);
  const [potvrdit, setPotvrdit] = useState(null); // id pacienta, u kterého se ptáme „Opravdu archivovat?“
  const [pracuji, setPracuji] = useState(null);

  const nacti = useCallback(() => {
    seznamPacientu(archiv)
      .then((p) => {
        setPacienti(p);
        setChyba(null);
      })
      .catch((e) => setChyba(e));
  }, [archiv]);

  useEffect(() => {
    setPacienti(null);
    setInfo(null);
    setPotvrdit(null);
    nacti();
    const id = setInterval(nacti, 10000);
    return () => clearInterval(id);
  }, [nacti]);

  const akce = async (p, fn, hotovo) => {
    setPracuji(p.id);
    setInfo(null);
    try {
      await fn(p.id);
      setInfo({ tone: 'ok', text: hotovo });
    } catch (e) {
      // 409 = mezitím to udělal někdo jiný, seznam se jen obnoví.
      if (e.status !== 409) setInfo({ tone: 'chyba', text: `Nepodařilo se: ${e.message}` });
    } finally {
      setPracuji(null);
      setPotvrdit(null);
      nacti();
    }
  };

  return (
    <>
      <div className="s-hlava">
        <h1>{archiv ? 'Archiv pacientů' : 'Pacienti'}</h1>
        <div className="s-hlava-akce">
          <nav className="s-prepinac" aria-label="Zobrazit">
            <a href="#/" aria-current={archiv ? undefined : 'page'}>
              Aktivní
            </a>
            <a href="#/archiv" aria-current={archiv ? 'page' : undefined}>
              Archiv
            </a>
          </nav>
          {!archiv && (
            <a href="#/novy" className="s-btn s-btn-primary">
              <span aria-hidden="true">+</span> Přidat pacienta
            </a>
          )}
        </div>
      </div>

      {zprava && !archiv && (
        <div className="s-box ok" role="status">
          {zprava}
        </div>
      )}

      {info && (
        <div className={`s-box ${info.tone}`} role={info.tone === 'chyba' ? 'alert' : 'status'}>
          {info.text}
        </div>
      )}

      {chyba && (
        <div className="s-box chyba" role="alert">
          Seznam pacientů se nepodařilo načíst: {chyba.message} Běží backend?
        </div>
      )}

      {pacienti && !pacienti.length && (
        <p className="s-prazdno">
          {archiv ? 'V archivu zatím nikdo není.' : 'Zatím tu nikdo není. Přidejte prvního pacienta.'}
        </p>
      )}

      {pacienti?.length > 0 && (
        <table className="s-tabulka">
          <thead>
            <tr>
              <th>Pokoj</th>
              <th>Pacient</th>
              {archiv ? (
                <th>Archivováno</th>
              ) : (
                <>
                  <th>Plán</th>
                  <th>Upozornění</th>
                  <th>Simulovaný čas</th>
                </>
              )}
              <th>
                <span className="s-skryte">Akce</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {pacienti.map((p) => {
              const stav = STAV_PLANU[p.stav_planu] ?? STAV_PLANU.zadny;
              const up = p.upozorneni ?? {};
              const nerozumi = !archiv && up.nerozumi > 0;
              return (
                <tr key={p.id} className={nerozumi ? 's-radek-nerozumi' : undefined}>
                  <td className="s-pokoj">{p.pokoj ?? '–'}</td>
                  <td>
                    <strong>{p.jmeno}</strong>
                    <div className="s-pozn">
                      {p.karta_id} · karta v{p.verze_karty}
                    </div>
                  </td>
                  {archiv ? (
                    <td className="s-pozn">{kratce(p.archivovan_at)}</td>
                  ) : (
                    <>
                      <td>
                        <span className={`s-stitek ${stav.tone}`}>{stav.text}</span>
                      </td>
                      <td>
                        <div className="s-znacky">
                          {up.je_mi_zle > 0 && <span className="s-stitek chyba">Je mu/jí zle</span>}
                          {up.zavolat_sestru > 0 && <span className="s-stitek pozor">Volá sestru</span>}
                          {nerozumi && (
                            <span className="s-stitek pozor">
                              <span className="s-ikona" aria-hidden="true">
                                ?
                              </span>{' '}
                              Nerozumí ({up.nerozumi})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="s-pozn">{kratce(p.sim_cas)}</td>
                    </>
                  )}
                  <td className="s-akce">
                    {archiv ? (
                      <button
                        type="button"
                        className="s-btn"
                        disabled={pracuji === p.id}
                        onClick={() =>
                          akce(p, obnovit, `${p.jmeno} je zpět mezi aktivními. Tablet je potřeba znovu spárovat.`)
                        }
                      >
                        Obnovit
                      </button>
                    ) : potvrdit === p.id ? (
                      <div className="s-potvrdit" role="group" aria-label={`Archivovat ${p.jmeno}?`}>
                        <span>Odpojí se i tablet. Archivovat?</span>
                        <button
                          type="button"
                          className="s-btn s-btn-primary"
                          disabled={pracuji === p.id}
                          onClick={() => akce(p, archivovat, `${p.jmeno} je v archivu.`)}
                        >
                          Ano
                        </button>
                        <button type="button" className="s-btn" onClick={() => setPotvrdit(null)}>
                          Ne
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="s-btn s-btn-text" onClick={() => setPotvrdit(p.id)}>
                        Archivovat
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

export default function Sestra() {
  const hash = useHash();
  const [zprava, setZprava] = useState(null);

  return (
    <div className="s-app">
      <header className="s-header">
        <a href="/sestra#/" aria-label="planno – seznam pacientů">
          <img src="/logo/planno.svg" alt="planno" height="30" />
        </a>
        <span className="s-role">Sestra</span>
      </header>
      <main className="s-main">
        {hash === '#/novy' ? (
          <NovyPacient
            onHotovo={(text) => {
              setZprava(text);
              location.hash = '#/';
            }}
          />
        ) : (
          <Seznam zprava={zprava} archiv={hash === '#/archiv'} />
        )}
      </main>
    </div>
  );
}
