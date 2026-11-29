// Časová osa (Celý plán dospělého, src/pages/CelyPlan.jsx): karty vět vedle sebe ve vodorovném pásu,
// seřazené podle času. Vlevo co už proběhlo (`kdy` v minulosti), pak značka „Teď“, co přijde (cas / od,
// mezi dny se přidá den k času) a na konci co ještě nevíme. Co platí teď (okno ±2 h, src/plan.js
// jeTed), tu není: to je pohromadě v bloku Teď nad osou (src/Ted.jsx).
// Pás se sám nastaví na „Teď“ a znovu, když se posune čas pacienta; šipkami jde listovat ručně.
// Každá karta: ikona oblasti, kdy, krátký název (celá věta po „Zobrazit více“ do boku) a Rozumím / Nerozumím.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from './i18n/index.js';
import { cas, den, jeTed, prvniVeta } from './plan.js';
import { Ikona, IKONY_OBLASTI, cilKarty, nejiste, nevimeText, useJednoOtevrene } from './components.jsx';
import Reakce from './Reakce.jsx';

const ms = (iso) => Date.parse(iso ?? '');

/** Rozdělí věty plánu na části osy. */
function casti(vety, tedMs) {
  const kdyBude = (v) => ms(v.cas ?? v.od);
  const nevime = vety.filter(nejiste);
  const jiste = vety.filter((v) => !nejiste(v) && !jeTed(v, tedMs));
  const bude = jiste.filter((v) => kdyBude(v) > tedMs).sort((a, b) => kdyBude(a) - kdyBude(b));
  const bylo = jiste.filter((v) => !bude.includes(v)).sort((a, b) => ms(a.kdy) - ms(b.kdy));
  return { bylo, bude, nevime };
}

const IKONA_HODIN = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2';

/** „Zítra 7:30“ / „7:30“ (dnes). */
function kdyText(iso, ted) {
  const d = den(iso, ted);
  return `${d === 'dnes' ? '' : `${d === 'zitra' ? t('den.zitra') : d} `}${cas(iso)}`;
}

/**
 * Karta na ose. Všechny karty jsou stejně vysoké: „Zobrazit více“ otevře celý text do boku
 * (karta se rozšíří a odsune sousední), na telefonu dolů (app.css). Otevřená je vždy jen jedna.
 */
function Karta({ v, kdy, druh }) {
  const [open, prepni] = useJednoOtevrene();
  const ref = useRef(null);
  const kratky = v.nazev ?? prvniVeta(v.text);
  const detail = kratky !== v.text;

  // Po otevření posunout pás, ať je rozšířená karta vidět celá (po skončení animace).
  useEffect(() => {
    if (!open) return undefined;
    const id = setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' }), 340);
    return () => clearTimeout(id);
  }, [open]);

  return (
    <li
      ref={ref}
      className={`osa-karta ${druh} ${v.stav === 'ne' ? 'ne' : ''} ${v.reakce === 'rozumim' ? 'rozumi' : ''} ${open ? 'otevrena' : ''}`}
      id={v.id ? `veta-${v.id}` : undefined}
    >
      <div className="osa-karta-hlavni">
        <div className="osa-hlava">
          <span className="osa-ikona">
            <Ikona d={IKONY_OBLASTI[v.oblast]} />
          </span>
          <span className="osa-hlava-text">
            <span className={`osa-kdy ${druh}`}>
              {druh === 'nevime' ? (
                <span className="zastavka-otaznik" aria-hidden="true">
                  ?
                </span>
              ) : (
                <Ikona className="osa-kdy-ikona" d={IKONA_HODIN} />
              )}
              {kdy}
            </span>
            <span className="osa-oblast">{t(`oblast.${v.oblast}`)}</span>
          </span>
        </div>
        <p className="osa-veta">{kratky}</p>
        {detail && (
          <button type="button" className="vice-btn" aria-expanded={open} onClick={prepni}>
            {t(open ? 'vice.mene' : 'vice.vice')}
            <span className={`vice-sipka do-boku ${open ? 'zpet' : ''}`} aria-hidden="true" />
          </button>
        )}
        {v.id && <Reakce veta={v} />}
      </div>
      {detail && (
        <div className="osa-detail" inert={open ? undefined : ''}>
          <p className="osa-detail-text">{v.text}</p>
        </div>
      )}
    </li>
  );
}

/**
 * @param p   rozdel(plan)
 * @param ted „teď“ pacienta (sim_cas)
 */
export default function CasovaOsa({ p, ted }) {
  const tedMs = ms(ted) || Date.now();
  const { bylo, bude, nevime } = casti(p.vse, tedMs);
  const pas = useRef(null);
  const znacka = useRef(null);
  const [okraje, setOkraje] = useState({ zacatek: true, konec: false, tedVidet: true });

  const zmer = useCallback(() => {
    const el = pas.current;
    if (!el) return;
    const z = znacka.current;
    const tedVidet = z ? z.offsetLeft + z.offsetWidth > el.scrollLeft && z.offsetLeft < el.scrollLeft + el.clientWidth : true;
    setOkraje({ zacatek: el.scrollLeft <= 4, konec: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4, tedVidet });
  }, []);

  const naTed = useCallback((plynule) => {
    const el = pas.current;
    const z = znacka.current;
    if (el && z) el.scrollTo({ left: z.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft || 0), behavior: plynule ? 'smooth' : 'auto' });
  }, []);

  // Na „Teď“ při otevření a pokaždé, když se posune čas pacienta (ne při každém obnovení plánu,
  // aby to neskákalo pod rukama). Klepnutí na dlaždici na Domů → na kartu té oblasti.
  const prvni = useRef(true);
  useLayoutEffect(() => {
    const cil = cilKarty.veta ?? p.vse.find((v) => v.id && v.oblast === cilKarty.o)?.id;
    cilKarty.o = null;
    cilKarty.veta = null;
    const karta = cil && document.getElementById(`veta-${cil}`);
    if (karta && pas.current?.contains(karta)) {
      pas.current.scrollTo({ left: karta.offsetLeft - parseFloat(getComputedStyle(pas.current).paddingLeft || 0) });
      pas.current.scrollIntoView({ block: 'center' });
    } else {
      naTed(!prvni.current);
      karta?.scrollIntoView({ block: 'center' }); // věta v bloku Teď nad osou
    }
    prvni.current = false;
    zmer();
  }, [ted]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = pas.current;
    const ro = new ResizeObserver(zmer);
    ro.observe(el);
    return () => ro.disconnect();
  }, [zmer]);

  // Šipky: přesně o jednu kartu (i při rychlém klepání během plynulého posunu se počítá od cíle).
  const cil = useRef(null);
  const cilCasovac = useRef(null);
  const posun = (smer) => {
    const el = pas.current;
    if (!el) return;
    const pad = parseFloat(getComputedStyle(el).paddingLeft || 0);
    const max = el.scrollWidth - el.clientWidth;
    const pozice = [...el.children].map((c) => Math.min(c.offsetLeft - pad, max));
    const odkud = cil.current ?? el.scrollLeft;
    const kam = smer > 0 ? pozice.find((x) => x > odkud + 4) : [...pozice].reverse().find((x) => x < odkud - 4);
    if (kam === undefined) return;
    cil.current = kam;
    clearTimeout(cilCasovac.current);
    cilCasovac.current = setTimeout(() => (cil.current = null), 600);
    el.scrollTo({ left: kam, behavior: 'smooth' });
  };

  return (
    <section className="osa" aria-labelledby="osa-nadpis">
      <div className="osa-lista">
        <h2 id="osa-nadpis" className="cesta-nadpis">
          {t('cesta.nadpis')}
        </h2>
        <div className="osa-sipky">
          {!okraje.tedVidet && (
            <button type="button" className="osa-naTed" onClick={() => naTed(true)}>
              {t('cesta.ted')}
            </button>
          )}
          <button type="button" className="osa-sipka" onClick={() => posun(-1)} disabled={okraje.zacatek} aria-label={t('osa.zpet')}>
            <Ikona d="M15 5l-7 7 7 7" />
          </button>
          <button type="button" className="osa-sipka" onClick={() => posun(1)} disabled={okraje.konec} aria-label={t('osa.dal')}>
            <Ikona d="M9 5l7 7-7 7" />
          </button>
        </div>
      </div>

      <ol ref={pas} className="osa-pas" onScroll={zmer} tabIndex={0} aria-label={t('cesta.nadpis')}>
        {bylo.map((v) => (
          <Karta key={v.id ?? v.text} v={v} druh="bylo" kdy={v.kdy ? kdyText(v.kdy, ted) : null} />
        ))}
        <li ref={znacka} className="osa-ted" aria-label={`${t('cesta.ted')} ${cas(ted)}`}>
          <span className="osa-ted-bod" aria-hidden="true" />
          <span className="osa-ted-stitek">{t('cesta.ted')}</span>
          <span className="osa-ted-cas">{cas(ted)}</span>
        </li>
        {bude.map((v) => (
          <Karta key={v.id ?? v.text} v={v} druh="bude" kdy={kdyText(v.cas ?? v.od, ted)} />
        ))}
        {nevime.map((v) => (
          <Karta key={v.id ?? v.text} v={v} druh="nevime" kdy={nevimeText(v)} />
        ))}
      </ol>
    </section>
  );
}
