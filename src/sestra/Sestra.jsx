// Stránka pro sestru (/sestra): seznam pacientů a vpravo nahoře „Přidat pacienta“.
// Formulář nového pacienta je na /sestra#/novy (tlačítko Zpět v prohlížeči funguje).
// Bez přihlášení – vědomé zjednodušení, přihlášení je mimo zadání.
import { useCallback, useEffect, useState } from 'react';
import { seznamPacientu } from './api.js';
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

function Seznam({ zprava }) {
  const [pacienti, setPacienti] = useState(null);
  const [chyba, setChyba] = useState(null);

  const nacti = useCallback(() => {
    seznamPacientu()
      .then((p) => {
        setPacienti(p);
        setChyba(null);
      })
      .catch((e) => setChyba(e));
  }, []);

  useEffect(() => {
    nacti();
    const id = setInterval(nacti, 10000);
    return () => clearInterval(id);
  }, [nacti]);

  return (
    <>
      <div className="s-hlava">
        <h1>Pacienti</h1>
        <a href="#/novy" className="s-btn s-btn-primary">
          <span aria-hidden="true">+</span> Přidat pacienta
        </a>
      </div>

      {zprava && (
        <div className="s-box ok" role="status">
          {zprava}
        </div>
      )}

      {chyba && (
        <div className="s-box chyba" role="alert">
          Seznam pacientů se nepodařilo načíst: {chyba.message} Běží backend?
        </div>
      )}

      {pacienti && !pacienti.length && <p className="s-prazdno">Zatím tu nikdo není. Přidejte prvního pacienta.</p>}

      {pacienti?.length > 0 && (
        <table className="s-tabulka">
          <thead>
            <tr>
              <th>Pokoj</th>
              <th>Pacient</th>
              <th>Plán</th>
              <th>Upozornění</th>
              <th>Simulovaný čas</th>
            </tr>
          </thead>
          <tbody>
            {pacienti.map((p) => {
              const stav = STAV_PLANU[p.stav_planu] ?? STAV_PLANU.zadny;
              const up = p.upozorneni ?? {};
              return (
                <tr key={p.id}>
                  <td className="s-pokoj">{p.pokoj ?? '–'}</td>
                  <td>
                    <strong>{p.jmeno}</strong>
                    <div className="s-pozn">
                      {p.karta_id} · karta v{p.verze_karty}
                    </div>
                  </td>
                  <td>
                    <span className={`s-stitek ${stav.tone}`}>{stav.text}</span>
                  </td>
                  <td className="s-znacky">
                    {up.je_mi_zle > 0 && <span className="s-stitek chyba">Je mu/jí zle</span>}
                    {up.zavolat_sestru > 0 && <span className="s-stitek pozor">Volá sestru</span>}
                    {up.nerozumi > 0 && <span className="s-stitek pozor">Nerozumí ({up.nerozumi})</span>}
                  </td>
                  <td className="s-pozn">{kratce(p.sim_cas)}</td>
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
          <Seznam zprava={zprava} />
        )}
      </main>
    </div>
  );
}
