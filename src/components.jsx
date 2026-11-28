// Sdílené kousky UI tabletu: rozbalovací menu, „Zobrazit více“, značka smí/nesmí, řádky seznamů, lék.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from './i18n/index.js';

// „Co se změnilo“ po schválení nového plánu (Domů i Celý plán). Zmizí po „Rozumím“ až do
// dalšího schválení; klíč je `schvaleno_at` plánu, takže odkliknutí platí na obou stránkách.
const VIDEL_KEY = 'planno-videl-zmeny';
function videlZmeny(klic) {
  try {
    return localStorage.getItem(VIDEL_KEY) === klic;
  } catch {
    return false;
  }
}

export function Zmeny({ zmeny, klic }) {
  const [videl, setVidel] = useState(() => videlZmeny(klic));
  useEffect(() => setVidel(videlZmeny(klic)), [klic]);
  if (!zmeny.length || videl) return null;
  return (
    <section className="zmeny" aria-labelledby="zmeny-nadpis">
      <h2 id="zmeny-nadpis">{t('zmeny.nadpis')}</h2>
      <ul>
        {zmeny.map((z) => (
          <li key={z.id ?? z.text}>
            <Vice>{z.text}</Vice>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="odvolat"
        onClick={() => {
          try {
            localStorage.setItem(VIDEL_KEY, klic);
          } catch {
            /* nic */
          }
          setVidel(true);
        }}
      >
        {t('zmeny.rozumim')}
      </button>
    </section>
  );
}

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

/**
 * Dlouhý text zkrácený, zbytek pod „Zobrazit více“.
 *  - výchozí: text se ořízne na `radku` řádků; tlačítko jen když se opravdu nevejde,
 *  - `skryte`: text (`children`) je celý schovaný, vidět je jen `nahled` (např. název věty).
 */
export function Vice({ skryte = false, nahled = null, radku = 2, className = '', children }) {
  const [open, setOpen] = useState(false);
  const [dlouhy, setDlouhy] = useState(skryte);
  const ref = useRef(null);

  useLayoutEffect(() => {
    if (skryte || open || !ref.current) return;
    const el = ref.current;
    const zmer = () => setDlouhy(el.scrollHeight > el.clientHeight + 1);
    zmer();
    const ro = new ResizeObserver(zmer); // změna písma / šířky
    ro.observe(el);
    return () => ro.disconnect();
  }, [skryte, open, children]);

  return (
    <div className="vice">
      {nahled}
      {(!skryte || open) && (
        <div ref={ref} className={`vice-text ${className} ${!skryte && !open ? 'orez' : ''}`} style={{ '--radku': radku }}>
          {children}
        </div>
      )}
      {dlouhy && (
        <button type="button" className="vice-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t(open ? 'vice.mene' : 'vice.vice')}
          <span className={`vice-sipka ${open ? 'nahoru' : ''}`} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Stav věty z backendu → true (ano), false (ne), null (nevíme / zeptejte se sestry). */
export const smi = (stav) => (stav === 'ano' ? true : stav === 'ne' ? false : null);

// Značka: fajfka (ano), křížek (ne), otazník (nevíme / zeptejte se sestry).
const ZNACKY = { true: 'M7 12.5l3.2 3.2L17 9', false: 'M8 8l8 8M16 8l-8 8', null: 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5M12 17h.01' };
export const Znacka = ({ ano, male }) => (
  <svg className={`znacka ${ano === true ? 'ano' : ano === false ? 'ne' : 'nevim'} ${male ? 'male' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="12" />
    <path d={ZNACKY[ano]} />
  </svg>
);

const tridaStavu = (ano) => (ano === true ? 'stav-ano' : ano === false ? 'stav-ne' : 'stav-nevim');

// Stav značkou, slovem a barvou (barva nikdy sama).
export const Stav = ({ ano, children }) => (
  <span className={tridaStavu(ano)}>
    <Znacka ano={ano} male />
    {children}
  </span>
);

// Řádek seznamu podle toho, jestli pacient smí (plain = bez podbarvení).
export const Polozka = ({ ano, nazev, stav, plain, children }) => (
  <li className={`polozka ${ano === true ? 'ano' : ano === false ? 'ne' : 'nevim'} ${plain ? 'plain' : ''}`}>
    <Znacka ano={ano} />
    <div className="polozka-text">
      <p className="radek-hlava">
        <span className="radek-nazev">{nazev}</span>
        <span className={tridaStavu(ano)}>{stav}</span>
      </p>
      {children}
    </div>
  </li>
);

/**
 * Lék z plánu (věta `leky`, nebo premedikace v `priprava`). Struktura je v `veta.lek`
 * (z karty), odškrtnout jde jen věta s `vzato !== null`.
 */
export function Lek({ veta, onVzato }) {
  const ano = smi(veta.stav);
  const lzeOdskrtnout = veta.vzato !== null && veta.vzato !== undefined;
  const hotovo = lzeOdskrtnout && veta.vzato;
  const nazev = veta.nazev ?? veta.text;
  const stavText = hotovo ? t('lek.vzato') : ano === true ? t('lek.vezmete') : ano === false ? t('lek.neberte') : t('lek.zeptejteSe');
  return (
    <li className={`polozka plain lek ${ano === true ? 'ano' : ano === false ? 'ne' : 'nevim'} ${hotovo ? 'hotovo' : ''}`}>
      {lzeOdskrtnout ? (
        <button
          type="button"
          className="odskrtnout"
          aria-pressed={hotovo}
          aria-label={t(hotovo ? 'lek.zrusit' : 'lek.odskrtnout', { nazev })}
          onClick={() => onVzato(veta, !hotovo)}
        >
          {hotovo ? <Znacka ano /> : <span className="kolecko" aria-hidden="true" />}
        </button>
      ) : (
        <Znacka ano={ano} />
      )}
      <div className="polozka-text">
        <p className="radek-hlava">
          <span className="radek-nazev">
            {nazev}
            {veta.lek?.novy && <span className="pozn"> · {t('lek.novy')}</span>}
          </span>
          <span className={tridaStavu(hotovo ? true : ano)}>{stavText}</span>
        </p>
        {veta.lek ? (
          <>
            {veta.lek.davkovani && <p>{veta.lek.davkovani}</p>}
            {(veta.lek.ucel || veta.lek.duvod_stavu) && (
              <Vice skryte>
                {veta.lek.ucel && <p className="pozn">{t('lek.naCo', { text: veta.lek.ucel })}</p>}
                {veta.lek.duvod_stavu && <p className="pozn">{veta.lek.duvod_stavu}</p>}
              </Vice>
            )}
          </>
        ) : (
          veta.nazev && <Vice>{veta.text}</Vice>
        )}
      </div>
    </li>
  );
}
