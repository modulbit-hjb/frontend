// Sdílené kousky UI tabletu: rozbalovací menu, „Zobrazit více“, značka smí/nesmí, řádky seznamů, lék,
// ikony oblastí a oblasti plánu v pořadí (Domů i Celý plán).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from './i18n/index.js';
import { OBLASTI, druhZmeny, nejiste, prvniVeta } from './plan.js';
import Prehravac from './Prehravac.jsx';

export { nejiste };

/** Štítek u věty, která je od minulého schváleného plánu nová nebo změněná (`zmena` z rozdel()). */
export const StitekZmeny = ({ v }) =>
  v.zmena ? <span className={`stitek-zmeny ${v.zmena}`}>{t(`zmeny.stitek.${v.zmena}`)}</span> : null;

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
      {/* Přečíst jen změny (GET /api/pacient/hlas?oblast=zmena), ne celý plán. */}
      <Prehravac id="zmeny" oblast="zmena" nazev={t('zmeny.nadpis')} polozky={zmeny.map((z) => ({ text: z.text, veta: z.id }))} />
      <ul>
        {zmeny.map((z) => {
          // Druh změny štítkem nahoře, pod ním krátce co (celý text po „Zobrazit více“).
          const { druh, text } = druhZmeny(z);
          return (
            <li key={z.id ?? z.text} className={druh ? `zmena-${druh}` : undefined}>
              {druh && <span className={`zmena-druh ${druh}`}>{t(`zmeny.druh.${druh}`)}</span>}
              <Kratce v={{ ...z, text }} />
            </li>
          );
        })}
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

// Rozbalené je vždy jen jedno („Zobrazit více“ i karta na časové ose): otevření zavře to,
// které bylo otevřené předtím. → [open, prepni]
let zavritOtevrene = null;
export function useJednoOtevrene() {
  const [open, setOpen] = useState(false);
  const zavrit = useRef(() => setOpen(false)).current;
  useEffect(() => () => zavritOtevrene === zavrit && (zavritOtevrene = null), [zavrit]);
  const prepni = () => {
    if (!open && zavritOtevrene !== zavrit) zavritOtevrene?.();
    zavritOtevrene = open ? null : zavrit;
    setOpen(!open);
  };
  return [open, prepni];
}

/**
 * Dlouhý text zkrácený, zbytek pod „Zobrazit více“.
 *  - výchozí: text se ořízne na `radku` řádků; tlačítko jen když se opravdu nevejde,
 *  - `skryte`: text (`children`) je celý schovaný, vidět je jen `nahled` (např. název věty).
 */
export function Vice({ skryte = false, nahled = null, radku = 2, className = '', children }) {
  const [open, prepni] = useJednoOtevrene();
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
        <button type="button" className="vice-btn" aria-expanded={open} onClick={prepni}>
          {t(open ? 'vice.mene' : 'vice.vice')}
          <span className={`vice-sipka ${open ? 'nahoru' : ''}`} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Věta na kartě: jen název (nebo první věta), celý text až po „Zobrazit více“. */
export function Kratce({ v, className = '' }) {
  const kratky = v.nazev ?? prvniVeta(v.text);
  if (kratky === v.text) return <p className={className}>{v.text}</p>;
  return (
    <Vice skryte nahled={<p className={className}>{kratky}</p>}>
      {v.text}
    </Vice>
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
 * (z karty). „Vzato“ odškrtává jen sestra na své stanici, tablet stav jen ukazuje.
 */
export function Lek({ veta }) {
  const ano = smi(veta.stav);
  const hotovo = veta.vzato === true;
  const nazev = veta.nazev ?? veta.text;
  const stavText = hotovo ? t('lek.vzato') : ano === true ? t('lek.vezmete') : ano === false ? t('lek.neberte') : t('lek.zeptejteSe');
  return (
    <li className={`polozka plain lek ${ano === true ? 'ano' : ano === false ? 'ne' : 'nevim'} ${hotovo ? 'hotovo' : ''}`}>
      <Znacka ano={hotovo ? true : ano} />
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

// Pruh „Teď smíte / nesmíte“ (Domů i Celý plán): velké slovo, pod ním volitelně co se změní.
// Jediné místo, kde barva nese význam smí / nesmí (lačnění je bezpečnostní údaj), vždy se slovem.
const HRNEK = 'M5 8h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2M5 21h12';
const IKONA_PRUHU = {
  true: HRNEK,
  false: `${HRNEK}M3 3l18 18`, // přeškrtnutý hrnek
  null: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5M12 17h.01',
};
export function PruhJidla({ ano, detail }) {
  const trida = ano === true ? 'ano' : ano === false ? 'ne' : 'nevim';
  return (
    <span className={`pruh-jidla ${trida}`}>
      <svg className="pruh-ikona" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={IKONA_PRUHU[ano]} />
      </svg>
      <span className="pruh-text">
        <span className="pruh-hlavni">{t(ano === true ? 'jidlo.smite' : ano === false ? 'jidlo.nesmite' : 'jidlo.zeptejteSe')}</span>
        {detail && <span className="pruh-detail">{detail}</span>}
      </span>
    </span>
  );
}

// Ikony oblastí (čárové, 24×24). Jen ozdoba vedle nadpisu, význam nese text.
export const IKONY_OBLASTI = {
  jidlo_piti: 'M5 8h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2M5 21h12',
  dieta: 'M12 8c-3-2-7 0-7 5s3 8 5 8c1 0 1.5-.5 2-.5s1 .5 2 .5c2 0 5-3 5-8s-4-7-7-5zM12 8c0-2 1-4 3-5',
  mobilita: 'M13 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM7 12l3-3 4 1 2 3M11 9.5 9.5 15l3.5 2.5V21M9.5 15 7 21',
  operace: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  priprava: 'M8 4H6.5A1.5 1.5 0 0 0 5 5.5v14A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-14A1.5 1.5 0 0 0 17.5 4H16M9 3h6v3H9zM9 13l2 2 4-4',
  konzilia: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  odbery: 'M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z',
  ct_uzv: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  leky: 'M10.5 20.5a4.95 4.95 0 0 1-7-7l6-6a4.95 4.95 0 0 1 7 7zM8.5 8.5l7 7',
  vysledky: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h4',
};
export const Ikona = ({ d, className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);


/** Popisek k otazníku: „Ještě nevíme“ (jestli bude), nebo „Čas ještě nevíme“ (bude, ale nevíme kdy). */
export const nevimeText = (v) => t(v.stav === 'nevime' ? 'stitek.nevime' : 'stitek.casNevime');

/**
 * Oblasti plánu (výsledek `rozdel`) v pevném pořadí → [{ o, vety }]. Ve větách oblasti je to,
 * co ještě nevíme, na konci; oblasti, kde nevíme nic, jsou na konci seznamu.
 */
export function oblastiPlanu(p) {
  const oblasti = OBLASTI.map((o) => {
    const vety = p.vse.filter((v) => v.oblast === o);
    return { o, vety: [...vety.filter((v) => !nejiste(v)), ...vety.filter(nejiste)] };
  }).filter((x) => x.vety.length);
  return [...oblasti.filter((x) => !x.vety.every(nejiste)), ...oblasti.filter((x) => x.vety.every(nejiste))];
}

/** Celý plán nahlas: upozornění, co se změnilo, pak oblasti v pořadí (název oblasti, její věty). */
export const nahlasPlanu = (p, oblasti) => [
  ...(p.upozorneni ? [{ text: p.upozorneni }] : []),
  ...(p.zmeny.length ? [{ text: t('zmeny.nadpis') }, ...p.zmeny.map((v) => ({ text: v.text, veta: v.id }))] : []),
  ...oblasti.flatMap(({ o, vety }) => [{ text: t(`oblast.${o}`) }, ...vety.map((v) => ({ text: v.text, veta: v.id }))]),
];

// Kterou kartu Celého plánu otevřít po klepnutí na dlaždici na Domů (Celý plán ji po načtení smaže).
export const cilKarty = { o: null };
