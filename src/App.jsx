// Aplikace pacienta: stránky Domů / Celý plán / Nastavení přes #hash, dole navigace.
import { useEffect, useState } from 'react';
import { pacient } from './pacient.js';

// Rozbalovací menu s animací (výška přes grid 0fr → 1fr).
function Menu({ nadpis, stav, children }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`menu ${open ? 'open' : ''}`}>
      <button type="button" className="menu-hlava" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="menu-nadpis">{nadpis}</span>
        {stav}
        <span className="menu-sipka" aria-hidden="true" />
      </button>
      <div className="menu-telo" inert={open ? undefined : ''}>
        <div className="menu-obsah">{children}</div>
      </div>
    </section>
  );
}

// Značka smí / nesmí: fajfka nebo křížek v kruhu.
const Znacka = ({ ano, male }) => (
  <svg className={`znacka ${ano ? 'ano' : 'ne'} ${male ? 'male' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="12" />
    <path d={ano ? 'M7 12.5l3.2 3.2L17 9' : 'M8 8l8 8M16 8l-8 8'} />
  </svg>
);

// Stav značkou, slovem a barvou (barva nikdy sama).
const Stav = ({ ano, children }) => (
  <span className={ano ? 'stav-ano' : 'stav-ne'}>
    <Znacka ano={ano} male />
    {children}
  </span>
);

// Řádek seznamu podbarvený podle toho, jestli pacient smí.
const Polozka = ({ ano, nazev, stav, children }) => (
  <li className={`polozka ${ano ? 'ano' : 'ne'}`}>
    <Znacka ano={ano} />
    <div className="polozka-text">
      <p className="radek-hlava">
        <span className="radek-nazev">{nazev}</span>
        <span className={ano ? 'stav-ano' : 'stav-ne'}>{stav}</span>
      </p>
      {children}
    </div>
  </li>
);

// Je noc (20:00–6:00 podle hodin tabletu)? Pro ukázku jde vynutit ?noc=1 nebo ?noc=0.
function jeNoc() {
  const vynutit = new URLSearchParams(location.search).get('noc');
  if (vynutit !== null) return vynutit === '1';
  const h = new Date().getHours();
  return h >= 20 || h < 6;
}

function useNoc() {
  const [noc, setNoc] = useState(jeNoc);
  useEffect(() => {
    const t = setInterval(() => setNoc(jeNoc()), 60000);
    return () => clearInterval(t);
  }, []);
  return noc;
}

function Domu() {
  const { dalsi, jidlo, strava, leky } = pacient;
  const [zavolano, setZavolano] = useState(false);
  const noc = useNoc();

  return (
    <>
      <section className="dalsi" aria-labelledby="dalsi-label">
        <span className={`nebe ${noc ? 'mesic' : 'slunce'}`} aria-hidden="true" />
        <p id="dalsi-label" className="dalsi-label">
          Další vás čeká
        </p>
        <p className="dalsi-cas">
          {dalsi.cas}
          <span>{dalsi.kdy}</span>
        </p>
        <p className="dalsi-co">{dalsi.co}</p>
        <p className="dalsi-popis">{dalsi.popis}</p>
      </section>

      <div className="menus">
        <Menu nadpis="Plán stravy">
          <p className="radek-nazev">{strava.dieta}</p>
          <p>{strava.text}</p>
        </Menu>

        <Menu nadpis="Léky">
          <ul className="seznam">
            {leky.map((l) => (
              <Polozka
                key={l.zdroj[0]}
                ano={l.vzit}
                stav={l.vzit ? 'Vezměte si' : 'Neberte'}
                nazev={
                  <>
                    {l.nazev}
                    {l.novy && <span className="pozn"> · nový lék</span>}
                  </>
                }
              >
                <p>{l.kdy}</p>
                <p className="pozn">Na co: {l.naCo}</p>
                {l.proc && <p className="pozn">Proč: {l.proc}</p>}
              </Polozka>
            ))}
          </ul>
        </Menu>

        <Menu nadpis="Smím jíst a pít?" stav={<Stav ano={jidlo.ted.smi}>{jidlo.ted.smi ? 'Teď ano' : 'Teď ne'}</Stav>}>
          <ul className="seznam">
            {jidlo.pravidla.map((p) => (
              <Polozka key={p.cas} ano={p.smi} nazev={p.cas} stav={p.smi ? 'Smíte' : 'Nesmíte'}>
                <p>{p.text}</p>
              </Polozka>
            ))}
          </ul>
          <p className="pozn">
            Proč: {jidlo.proc} Když si nejste jistí, zeptejte se sestry.
          </p>
        </Menu>
      </div>

      {/* TODO backend: POST /api/pacient/upozorneni { typ: 'je_mi_zle' }, odvolání DELETE téhož upozornění */}
      {zavolano ? (
        <div className="zavolano" role="status">
          <p className="zavolano-text">Sestra o vás ví a přijde za vámi.</p>
          <button type="button" className="odvolat" onClick={() => setZavolano(false)}>
            Odvolat, byl to omyl
          </button>
        </div>
      ) : (
        <button type="button" className="spatne" onClick={() => setZavolano(true)}>
          Je mi špatně
        </button>
      )}
    </>
  );
}

// Prázdné stránky – obsah zatím není.
const Prazdna = ({ nadpis }) => <h1 className="nadpis">{nadpis}</h1>;

const STRANKY = {
  '#/': { nazev: 'Domů', obsah: <Domu /> },
  '#/plan': { nazev: 'Celý plán', obsah: <Prazdna nadpis="Celý plán" /> },
  '#/nastaveni': { nazev: 'Nastavení', obsah: <Prazdna nadpis="Nastavení" /> },
};

const IKONY = {
  '#/': <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  '#/plan': <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 9h6M9 13h6M9 17h4" /></>,
  // ozubené kolečko (Feather Icons, MIT)
  '#/nastaveni': <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>,
};

function useHash() {
  const [hash, setHash] = useState(() => (STRANKY[location.hash] ? location.hash : '#/'));
  useEffect(() => {
    const on = () => {
      setHash(STRANKY[location.hash] ? location.hash : '#/');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHash();

  return (
    <>
      <div className="app">
        <header className="hlavicka">
          <img src="/logo/planno.svg" alt="planno" height="32" />
          <span>
            {pacient.jmeno}, pokoj {pacient.pokoj}
          </span>
        </header>
        <main className="obsah">{STRANKY[hash].obsah}</main>
      </div>

      <nav className="navigace" aria-label="Hlavní">
        <div className="navigace-obsah">
          {Object.entries(STRANKY).map(([h, s]) => (
            <a key={h} href={h} aria-current={h === hash ? 'page' : undefined}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {IKONY[h]}
              </svg>
              {s.nazev}
            </a>
          ))}
        </div>
      </nav>
    </>
  );
}
