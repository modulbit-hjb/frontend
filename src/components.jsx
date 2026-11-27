// Sdílené kousky UI: rozbalovací menu, značka smí/nesmí, řádky seznamů, lék.
import { useState } from 'react';
import { t } from './i18n/index.js';

// Rozbalovací menu s animací (výška přes grid 0fr → 1fr).
export function Menu({ nadpis, stav, children }) {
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
export const Znacka = ({ ano, male }) => (
  <svg className={`znacka ${ano ? 'ano' : 'ne'} ${male ? 'male' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="12" />
    <path d={ano ? 'M7 12.5l3.2 3.2L17 9' : 'M8 8l8 8M16 8l-8 8'} />
  </svg>
);

// Stav značkou, slovem a barvou (barva nikdy sama).
export const Stav = ({ ano, children }) => (
  <span className={ano ? 'stav-ano' : 'stav-ne'}>
    <Znacka ano={ano} male />
    {children}
  </span>
);

// Řádek seznamu podle toho, jestli pacient smí (plain = bez podbarvení).
export const Polozka = ({ ano, nazev, stav, plain, children }) => (
  <li className={`polozka ${ano ? 'ano' : 'ne'} ${plain ? 'plain' : ''}`}>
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

// Jídlo nebo pití: velký stav „teď“ a pod ním časy.
export const Skupina = ({ sloveso, data }) => (
  <section className="skupina">
    <p className={`skupina-ted ${data.ted ? 'ano' : 'ne'}`}>
      <Znacka ano={data.ted} />
      {t(data.ted ? 'skupina.tedSmite' : 'skupina.tedNesmite', { co: sloveso })}
    </p>
    <ul className="seznam">
      {data.pravidla.map((p) => (
        <Polozka key={p.cas} ano={p.smi} nazev={p.cas} stav={t(p.smi ? 'smi.ano' : 'smi.ne')}>
          <p>{p.text}</p>
        </Polozka>
      ))}
    </ul>
  </section>
);

// Odškrtnuté léky (id údaje z karty). Pamatuje si je jen tento tablet.
// TODO backend: posílat, že si pacient lék vzal.
const VZATO_KEY = 'planno-vzato';

export function useVzato() {
  const [vzato, setVzato] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(VZATO_KEY) || '[]'));
    } catch {
      return new Set();
    }
  });
  const prepnout = (id) =>
    setVzato((stare) => {
      const nove = new Set(stare);
      nove.has(id) ? nove.delete(id) : nove.add(id);
      try {
        localStorage.setItem(VZATO_KEY, JSON.stringify([...nove]));
      } catch {
        // bez localStorage platí odškrtnutí jen do zavření
      }
      return nove;
    });
  return [vzato, prepnout];
}

// Lék: kolečko k odškrtnutí (jen u léků, které si má vzít), název, stav, detail.
export function Lek({ lek, vzato, onPrepnout }) {
  const hotovo = lek.vzit && vzato;
  return (
    <li className={`polozka plain lek ${lek.vzit ? 'ano' : 'ne'} ${hotovo ? 'hotovo' : ''}`}>
      {lek.vzit ? (
        <button
          type="button"
          className="odskrtnout"
          aria-pressed={hotovo}
          aria-label={t(hotovo ? 'lek.zrusit' : 'lek.odskrtnout', { nazev: lek.nazev })}
          onClick={onPrepnout}
        >
          {hotovo ? <Znacka ano /> : <span className="kolecko" aria-hidden="true" />}
        </button>
      ) : (
        <Znacka ano={false} />
      )}
      <div className="polozka-text">
        <p className="radek-hlava">
          <span className="radek-nazev">
            {lek.nazev}
            {lek.novy && <span className="pozn"> · {t('lek.novy')}</span>}
          </span>
          <span className={lek.vzit ? 'stav-ano' : 'stav-ne'}>{t(hotovo ? 'lek.vzato' : lek.vzit ? 'lek.vezmete' : 'lek.neberte')}</span>
        </p>
        <p>{lek.jak}</p>
        <p className="pozn">{t('lek.naCo', { text: lek.naCo })}</p>
        {lek.proc && <p className="pozn">{t('proc', { text: lek.proc })}</p>}
      </div>
    </li>
  );
}
