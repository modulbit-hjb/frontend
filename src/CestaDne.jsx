// Cesta dne: klikatá cestička od „teď“ přes zastávky s časem (cas / od) až k cíli, mezi dny pruh
// s měsícem. Použití:
//   - dětské Můj den (src/pages/DomuDite.jsx): krátká, jen věci s časem, s Polštíkem,
//   - dětský Celý plán (src/pages/CelyPlanDite.jsx): `rozsirena` = u Polštíka co je teď (okno ±2 h,
//     src/plan.js jeTed), pak věci s časem, na konci co ještě nevíme; u každé krátký název (celá
//     věta po „Zobrazit více“) a Rozumím / Nerozumím. Výsledky a co už proběhlo tu nejsou, mají
//     vlastní bloky pod cestou (src/Ted.jsx).
// Ukazuje věty, jak přišly z backendu, jen je řadí podle času.
import { useEffect } from 'react';
import { t } from './i18n/index.js';
import { cas, den, jeTed, prvniVeta } from './plan.js';
import { Ikona, IKONY_OBLASTI, Vice, cilKarty, nejiste, nevimeText } from './components.jsx';
import Polstik from './Polstik.jsx';
import Reakce from './Reakce.jsx';

const kdyMs = (v) => Date.parse(v.cas ?? v.od ?? '');

// Cesta je jen dětská: léky jako lahvička s křížkem (šikmá pilulka v kolečku vypadala jako náplast).
const LAHVICKA = 'M9 3h6v3H9zM7.5 6h9a1 1 0 0 1 1 1v12a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1zM12 10.5v6M9 13.5h6';
const ikona = (o) => (o === 'leky' ? LAHVICKA : IKONY_OBLASTI[o]);

/** Celý plán (rozšířená cesta): po klepnutí na zastávku / dlaždici na Domů dojet k té větě
 *  (cilKarty.veta), nebo k první větě oblasti (cilKarty.o). */
export function useCilCesty(p) {
  useEffect(() => {
    const id = cilKarty.veta ?? p.vse.find((v) => v.id && v.oblast === cilKarty.o)?.id;
    cilKarty.o = null;
    cilKarty.veta = null;
    if (id) requestAnimationFrame(() => document.getElementById(`veta-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Zastávky krátké cesty: věty s časem po „teď“, bez diety (ta má vlastní blok) a bez nejistých. */
export const zastavkyCesty = (p, tedMs) =>
  p.vse.filter((v) => v.oblast !== 'dieta' && kdyMs(v) > tedMs && !nejiste(v)).sort((a, b) => kdyMs(a) - kdyMs(b));

const ton = (v) => (nejiste(v) ? 'nevim' : v.stav === 'ne' ? 'ne' : '');

/** Krátká zastávka: kolečko s ikonou oblasti, čas a název (nebo první věta). */
function Zastavka({ v, strana, onZastavka }) {
  return (
    <li className={`zastavka ${strana} ${ton(v)}`}>
      <a
        href="#/plan"
        className="zastavka-odkaz"
        onClick={(e) => {
          cilKarty.o = v.oblast;
          cilKarty.veta = v.id ?? null;
          if (onZastavka) {
            e.preventDefault();
            onZastavka(v);
          }
        }}
      >
        <span className="zastavka-kolecko">
          <Ikona d={ikona(v.oblast)} />
        </span>
        <span className="zastavka-text">
          <span className="zastavka-cas">{cas(v.cas ?? v.od)}</span>
          {/* U pozastaveného léku by samotný název („Ramipril 5 mg“) zněl jako pokyn ho vzít → celá věta. */}
          <span className="zastavka-co">{v.stav === 'ne' && v.lek ? prvniVeta(v.text) : (v.nazev ?? prvniVeta(v.text))}</span>
        </span>
      </a>
    </li>
  );
}

/** Rozšířená zastávka: ikona, kdy (čas / „Teď“ / „? Ještě nevíme“), oblast, krátký název (celá věta
 *  po „Zobrazit více“), Rozumím / Nerozumím. */
function VelkaZastavka({ v, strana, kdy }) {
  const kratky = v.nazev ?? prvniVeta(v.text);
  return (
    <li className={`zastavka velka ${strana} ${ton(v)} ${v.reakce === 'rozumim' ? 'rozumi' : ''}`} id={v.id ? `veta-${v.id}` : undefined}>
      <div className="zastavka-karta">
        <div className="zastavka-hlava">
          <span className="zastavka-kolecko">
            <Ikona d={ikona(v.oblast)} />
          </span>
          <span className="zastavka-text">
            <span className={`zastavka-kdy ${kdy.nevime ? 'nevime' : ''}`}>
              {kdy.nevime && (
                <span className="zastavka-otaznik" aria-hidden="true">
                  ?
                </span>
              )}
              {kdy.text}
            </span>
            <span className="zastavka-oblast">{t(`oblast.${v.oblast}`)}</span>
          </span>
          {v.reakce === 'rozumim' && (
            <svg className="zastavka-hvezda" viewBox="0 0 24 24" aria-label={t('reakce.rozumim')}>
              <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9z" />
            </svg>
          )}
        </div>
        {kratky === v.text ? (
          <p className="zastavka-veta">{v.text}</p>
        ) : (
          <Vice skryte nahled={<p className="zastavka-veta">{kratky}</p>}>
            {v.text}
          </Vice>
        )}
        {v.id && <Reakce veta={v} />}
      </div>
    </li>
  );
}

const Predel = ({ children, mesic = false, nevime = false }) => (
  <li className={`cesta-noc ${nevime ? 'nevime' : ''}`}>
    {mesic && <span className="cesta-mesic" aria-hidden="true" />}
    {nevime && (
      <span className="zastavka-otaznik" aria-hidden="true">
        ?
      </span>
    )}
    <span>{children}</span>
  </li>
);

/**
 * @param p          rozdel(plan)
 * @param ted        „teď“ pacienta (sim_cas)
 * @param dite       dětská podoba (Polštík u „teď“), jinak tečka
 * @param jeNocTed   v noci Polštík spí
 * @param rozsirena  všechny věty s celým textem a reakcemi (dětský Celý plán)
 * @param onZastavka (věta) → místo přechodu na Celý plán (dospělý Celý plán otevře kartu oblasti)
 */
export default function CestaDne({ p, ted, dite = false, jeNocTed = false, rozsirena = false, onZastavka }) {
  const tedMs = Date.parse(ted ?? '') || Date.now();
  // Rozšířená: bez výsledků (vlastní blok); u Polštíka co je teď (±2 h), pak co přijde později.
  const naCeste = p.vse.filter((v) => v.oblast !== 'vysledky');
  const budouci = rozsirena
    ? naCeste.filter((v) => kdyMs(v) > tedMs && !nejiste(v) && !jeTed(v, tedMs)).sort((a, b) => kdyMs(a) - kdyMs(b))
    : zastavkyCesty(p, tedMs);
  const tedPlati = rozsirena
    ? naCeste.filter((v) => jeTed(v, tedMs)).sort((a, b) => (kdyMs(a) || 0) - (kdyMs(b) || 0))
    : [];
  const nevime = rozsirena ? naCeste.filter(nejiste) : [];

  let strana = 0;
  const dalsiStrana = () => (strana++ % 2 ? 'vpravo' : 'vlevo');
  const zastavka = (v, kdy) =>
    rozsirena ? (
      <VelkaZastavka key={v.id ?? v.text} v={v} strana={dalsiStrana()} kdy={kdy} />
    ) : (
      <Zastavka key={v.id ?? v.text} v={v} strana={dalsiStrana()} onZastavka={onZastavka} />
    );

  const polozky = tedPlati.map((v) => zastavka(v, { text: kdyMs(v) > tedMs ? cas(v.cas ?? v.od) : t('cesta.platiTed') }));
  let minulyDen = den(ted, ted);
  budouci.forEach((v) => {
    const iso = v.cas ?? v.od;
    const d = den(iso, ted);
    if (d !== minulyDen) {
      polozky.push(
        <Predel key={`den-${d}`} mesic>
          {d === 'zitra' ? t('cesta.zitra') : d}
        </Predel>,
      );
      minulyDen = d;
    }
    polozky.push(zastavka(v, { text: cas(iso) }));
  });
  if (nevime.length) {
    polozky.push(
      <Predel key="nevime" nevime>
        {t('cesta.nevime')}
      </Predel>,
    );
    nevime.forEach((v) => polozky.push(zastavka(v, { nevime: true, text: nevimeText(v) })));
  }
  const prazdna = !budouci.length && !tedPlati.length && !nevime.length;

  return (
    <section className={`cesta ${dite ? 'dite' : 'dospely'} ${rozsirena ? 'rozsirena' : ''}`} aria-labelledby="cesta-nadpis">
      <h2 id="cesta-nadpis" className={dite ? 'dite-nadpis' : 'cesta-nadpis'}>
        {t('cesta.nadpis')}
      </h2>
      <ol className="cesta-seznam">
        <li className="cesta-ted">
          {dite ? (
            <Polstik nalada={jeNocTed ? 'spi' : 'ukazuje'} className="cesta-ted-polstik" />
          ) : (
            <span className="cesta-ted-bod" aria-hidden="true" />
          )}
          <span className="cesta-ted-text">
            <span className="cesta-ted-stitek">{t('cesta.ted')}</span>
            <span className="cesta-ted-cas">{cas(ted)}</span>
          </span>
        </li>
        {polozky}
        <li className="cesta-cil">
          <span className="cesta-vlajka" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M6 21V4M6 4h11l-2.5 4L17 12H6" />
            </svg>
          </span>
          <span>{prazdna ? t('cesta.nic') : t('cesta.konec')}</span>
        </li>
      </ol>
    </section>
  );
}
