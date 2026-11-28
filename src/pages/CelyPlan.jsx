// Celý plán: všechny věty plánu po oblastech v pevném pořadí, nahoře co se změnilo.
// U každé věty „Rozumím“ / „Nerozumím“ (POST /api/pacient/vety/{id}/reakce):
//   Rozumím → zeleně (u sestry se zavře upozornění „nerozumí“),
//   Nerozumím → oranžově + jednodušší vysvětlení, sestra vidí ikonu,
//   po 3. pokusu (nebo když varianty dojdou) → „Zavolat sestru“, znovu jde zavolat po 5 minutách.
// Přehrávač hlasu (src/Prehravac.jsx) nahoře čte celý plán, v každé kartě jen tu oblast.
// Bez značek ✓/✗ a bez červeného textu u vět: barvu nese jen pruh „Teď smíte / nesmíte“
// a reakce pacienta. Co ještě nevíme, má místo času „?“, je šedé a je na konci.
import { useEffect, useRef, useState } from 'react';
import { jeDite, t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { cas, den, prvniVeta, rozdel } from '../plan.js';
import { Ikona, IKONY_OBLASTI, PruhJidla, Vice, Zmeny, cilKarty, nahlasPlanu, nejiste, nevimeText, oblastiPlanu, smi } from '../components.jsx';
import { reaguj, upozorni } from '../api.js';
import { nastaveni } from '../nastaveni.js';
import Prehravac from '../Prehravac.jsx';
import { useHlas } from '../hlas.js';
import Polstik from '../Polstik.jsx';

/** Jednodušší varianta pro n-té „Nerozumím“ (1 = první varianta). Když varianty dojdou, zůstane
 *  poslední. null = věta žádnou nemá. */
const varianta = (v, n) => (n > 0 && v.jednodussi?.length ? v.jednodussi[Math.min(n, v.jednodussi.length) - 1] : null);

/** Po jak dlouhé době jde sestru zavolat znovu (když nepřišla). */
const ZNOVU_ZAVOLAT_MS = 5 * 60 * 1000;

function Reakce({ veta }) {
  const { setPlan, demo, obnov } = useTablet();
  const [nabidnout, setNabidnout] = useState(false);
  const [zavolano, setZavolano] = useState(false);
  const [busy, setBusy] = useState(false);
  const n = veta.nerozumim ?? 0;
  const jednodussi = veta.reakce === 'nerozumim' ? varianta(veta, n) : null;
  const sestru = veta.reakce === 'nerozumim' && (nabidnout || n >= 3 || n > (veta.jednodussi?.length ?? 0));

  // Změna věty v plánu hned v UI (barva i po obnovení stránky přijde z backendu).
  const uloz = (zmena) => setPlan((p) => ({ ...p, vety: p.vety.map((x) => (x.id === veta.id ? { ...x, ...zmena } : x)) }));

  async function klik(typ) {
    setBusy(true);
    const nerozumim = typ === 'nerozumim' ? n + 1 : n;
    uloz({ reakce: typ, nerozumim });
    if (!demo) {
      try {
        const r = await reaguj(veta.id, typ);
        uloz({ reakce: typ, nerozumim: r.pokus ?? nerozumim });
        setNabidnout(Boolean(r.nabidnout_sestru));
      } catch {
        obnov(); // 409 = plán se změnil
      }
    }
    setBusy(false);
  }

  // Po 5 minutách se místo „Sestra o vás ví“ vrátí tlačítko „Zavolat sestru“.
  useEffect(() => {
    if (!zavolano) return undefined;
    const id = setTimeout(() => setZavolano(false), ZNOVU_ZAVOLAT_MS);
    return () => clearTimeout(id);
  }, [zavolano]);

  async function zavolat() {
    setZavolano(true);
    if (!demo) await upozorni('zavolat_sestru', veta.id).catch(() => setZavolano(false));
  }

  return (
    <div className="reakce">
      {jednodussi && (
        <div className="reakce-jednodussi">
          <span>{t('reakce.jinymiSlovy')}</span>
          <p>{jednodussi}</p>
        </div>
      )}
      <div className="reakce-tlacitka">
        <button type="button" className={`reakce-btn ano ${veta.reakce === 'rozumim' ? 'on' : ''}`} aria-pressed={veta.reakce === 'rozumim'} disabled={busy} onClick={() => klik('rozumim')}>
          {t('reakce.rozumim')}
        </button>
        <button type="button" className={`reakce-btn ne ${veta.reakce === 'nerozumim' ? 'on' : ''}`} aria-pressed={veta.reakce === 'nerozumim'} disabled={busy} onClick={() => klik('nerozumim')}>
          {t('reakce.nerozumim')}
        </button>
        {sestru &&
          (zavolano ? (
            <p className="reakce-zavolano" role="status">
              {t('reakce.sestraJde')}
            </p>
          ) : (
            <button type="button" className="reakce-btn sestra" onClick={zavolat}>
              <Ikona className="reakce-ikona" d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />
              {t('reakce.zavolatSestru')}
            </button>
          ))}
      </div>
    </div>
  );
}

/** „Rozumím všemu“: pošle Rozumím ke všem větám, u kterých ještě není. */
function RozumimVsemu({ vety }) {
  const { setPlan, demo, obnov } = useTablet();
  const [busy, setBusy] = useState(false);
  const zbyva = vety.filter((v) => v.id && v.reakce !== 'rozumim');

  if (!vety.some((v) => v.id)) return null;
  if (!zbyva.length) {
    return (
      <p className="rozumim-vsemu hotovo" role="status">
        {t('reakce.vsemuRozumite')}
      </p>
    );
  }

  async function klik() {
    setBusy(true);
    const ids = new Set(zbyva.map((v) => v.id));
    setPlan((p) => ({ ...p, vety: p.vety.map((x) => (ids.has(x.id) ? { ...x, reakce: 'rozumim' } : x)) }));
    if (!demo) {
      const vysledky = await Promise.allSettled(zbyva.map((v) => reaguj(v.id, 'rozumim')));
      if (vysledky.some((r) => r.status === 'rejected')) obnov(); // 409 = plán se změnil
    }
    setBusy(false);
  }

  return (
    <button type="button" className="rozumim-vsemu" onClick={klik} disabled={busy}>
      {busy ? t('reakce.odesilam') : t('reakce.rozumimVsemu')}
    </button>
  );
}

/**
 * Karta oblasti, rozbalovací jako menu na Domů (výška přes grid 0fr → 1fr).
 * Tlačítko je uvnitř <h2>, takže nadpis zůstává v osnově stránky. Zavřený obsah je `inert`
 * (Tab na skrytá tlačítka nevede), ale zůstává připojený → reakce u vět se neztratí.
 * `souhrn` = jeden řádek s tím hlavním, vidět i u zavřené karty; `pruh` = stav jídla.
 */
function Karta({ o, vety, souhrn, pruh, sede, cil, children }) {
  // Výchozí stav podle Nastavení (Celý plán: karty zavřené / otevřené), karta z Domů vždy otevřená.
  const [open, setOpen] = useState(() => cil || nastaveni().karty === 'otevrene');
  const ref = useRef(null);
  useEffect(() => {
    if (cil) ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [cil]);
  return (
    <section ref={ref} className={`den ${open ? 'open' : ''} ${sede ? 'nejiste' : ''}`} aria-label={t(`oblast.${o}`)}>
      <h2 className="den-nadpis">
        <button type="button" className="den-hlava" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Ikona className="den-ikona" d={IKONY_OBLASTI[o]} />
          <span className="den-nazev">{t(`oblast.${o}`)}</span>
          <span className="menu-sipka" aria-hidden="true" />
          {souhrn && <span className="den-souhrn">{souhrn}</span>}
          {pruh}
        </button>
      </h2>
      <div className="den-telo" inert={open ? undefined : ''}>
        <div className="den-obsah">
          <Prehravac id={`karta-${o}`} oblast={o} nazev={t(`oblast.${o}`)} polozky={vety.map((v) => ({ text: v.text, veta: v.id }))} />
          {children}
        </div>
      </div>
    </section>
  );
}

/** Otazník místo času: „? Ještě nevíme“ / „? Čas ještě nevíme“. */
const Nevime = ({ veta }) => (
  <p className="bod-kdy nevim">
    <span className="bod-otaznik" aria-hidden="true">?</span>
    {nevimeText(veta)}
  </p>
);

export default function CelyPlan() {
  const { plan, ja } = useTablet();
  const ted = plan?.sim_cas ?? ja?.sim_cas;
  const tedMs = Date.parse(ted ?? '') || Date.now();
  const p = rozdel(plan);
  const hlas = useHlas();
  const cteSe = hlas.polozky[hlas.index]?.veta; // id věty, která se právě čte

  // Oblasti v pevném pořadí, ty kde zatím nevíme nic na konci (src/components.jsx).
  const karty = oblastiPlanu(p);
  const nahlas = nahlasPlanu(p, karty);
  // Karta, na kterou se klepnulo na Domů („Na první pohled“), se otevře a dojede se k ní.
  const [cil] = useState(() => cilKarty.o);
  useEffect(() => {
    cilKarty.o = null;
  }, []);

  const sReakci = p.vse.filter((v) => v.id);
  const celkem = sReakci.length;
  const rozumi = sReakci.filter((v) => v.reakce === 'rozumim').length;

  // Čas u věty: kdy událost proběhne (cas), nebo odkdy pokyn platí (od) – výrazně.
  // Jinak slabě `kdy` od backendu: kdy se to stalo / platí (u každé věty se záznamem v kartě).
  const kdy = (v) => {
    const iso = v.cas ?? v.od ?? v.kdy;
    if (!iso) return null;
    const d = den(iso, ted);
    return { cas: cas(iso), den: d === 'dnes' ? null : d === 'zitra' ? t('den.zitra') : d, slabe: !v.cas && !v.od };
  };
  // „Zítra 7:30“ / „7:30“ (dnes) pro souhrn v hlavičce.
  const kdyKratce = (iso) => {
    const d = den(iso, ted);
    return d === 'dnes' ? cas(iso) : `${d === 'zitra' ? t('den.zitra') : d} ${cas(iso)}`;
  };

  // Lačnění musí být vidět i u sbalené karty → velký pruh v hlavičce „Jídlo a pití“.
  // Pod ním nejbližší změna („Od 0:00 · Zítra: Nejíst od půlnoci“), jinak pokyn, který platí teď.
  const souhrnSmi = smi(p.jidlo.souhrn?.stav);
  const pristi = p.jidlo.pokyny.find((v) => v.od && Date.parse(v.od) > tedMs);
  const platiTed = p.jidlo.pokyny.find((v) => !v.od || Date.parse(v.od) <= tedMs);
  const detailJidla = pristi
    ? `${t('cas.od', { cas: cas(pristi.od) })}${den(pristi.od, ted) === 'dnes' ? '' : ` · ${kdy(pristi).den}`}: ${pristi.nazev ?? prvniVeta(pristi.text)}`
    : platiTed
      ? platiTed.text
      : null;
  const pruhJidla = p.jidlo.souhrn && <PruhJidla ano={souhrnSmi} detail={detailJidla} />;

  // Jeden řádek s tím hlavním pro zavřenou kartu: nejbližší věc, která teprve bude, jinak první
  // věta oblasti. U léků jejich názvy. U oblasti, kde nic nevíme, „? Ještě nevíme“.
  const souhrn = (o, vety) => {
    if (o === 'jidlo_piti') return null; // má pruh
    const jiste = vety.filter((v) => !nejiste(v));
    if (!jiste.length) {
      return (
        <>
          <span className="bod-otaznik" aria-hidden="true">?</span> <strong>{nevimeText(vety[0])}</strong>
          {vety[0].nazev && ` · ${vety[0].nazev}`}
        </>
      );
    }
    if (o === 'leky') {
      const nazvy = jiste.map((v) => v.nazev).filter(Boolean);
      if (nazvy.length) return nazvy.join(', ');
    }
    const pozdeji = (v) => Date.parse(v.cas ?? v.od ?? '') > tedMs;
    const hlavni = jiste.filter(pozdeji).sort((a, b) => Date.parse(a.cas ?? a.od) - Date.parse(b.cas ?? b.od))[0] ?? jiste[0];
    const iso = hlavni.cas ?? hlavni.od;
    return iso && pozdeji(hlavni) ? (
      <>
        <strong>{kdyKratce(iso)}</strong> · {hlavni.nazev ?? prvniVeta(hlavni.text)}
      </>
    ) : (
      prvniVeta(hlavni.text)
    );
  };

  return (
    <>
      <div className="plan-hlava">
        {jeDite() && <Polstik nalada="ukazuje" className="plan-polstik" />}
        <h1 className="nadpis">{t('plan.title')}</h1>
        <p className="podnadpis">{t('plan.subtitle')}</p>
        {celkem > 0 && (
          <div className="pokrok">
            <p className="pokrok-text">{t('plan.pokrok', { n: rozumi, celkem })}</p>
            <div className="pokrok-pruh" aria-hidden="true">
              <span style={{ width: `${(rozumi / celkem) * 100}%` }} />
            </div>
          </div>
        )}
      </div>

      <Prehravac id="plan" nazev={t('plan.title')} polozky={nahlas} upozornit />

      <RozumimVsemu vety={p.vse} />

      {p.upozorneni && (
        <p className="plan-upozorneni" role="status">
          {p.upozorneni}
        </p>
      )}

      <Zmeny zmeny={p.zmeny} klic={plan?.schvaleno_at ?? ''} />

      {karty.map(({ o, vety }) => (
        <Karta key={o} o={o} cil={cil === o} vety={vety} souhrn={souhrn(o, vety)} pruh={o === 'jidlo_piti' && pruhJidla} sede={vety.every(nejiste)}>
          <ol className="den-body">
            {vety.map((v) => {
              const n = nejiste(v);
              const k = n ? null : kdy(v);
              const trida = ['bod', n && 'nejiste', v.reakce === 'rozumim' && 'rozumi', v.reakce === 'nerozumim' && 'nerozumi', v.id && v.id === cteSe && 'cte-se'];
              return (
                <li key={v.id ?? v.text} className={trida.filter(Boolean).join(' ')}>
                  <div className="bod-obsah">
                    {/* Čas (nebo „? Ještě nevíme“) nad textem → věta má vždy celou šířku. */}
                    {n ? (
                      <Nevime veta={v} />
                    ) : (
                      k && (
                        <p className={`bod-kdy ${k.slabe ? 'slabe' : ''}`}>
                          <Ikona className="bod-kdy-ikona" d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" />
                          {k.cas}
                          {k.den && <span>· {k.den}</span>}
                        </p>
                      )
                    )}
                    {/* Text věty na 2 řádky (začátek nese to hlavní), zbytek pod „Zobrazit více“. */}
                    <Vice className="bod-text">{v.text}</Vice>
                    {/* Věta bez id (např. „zeptejte se sestry“ při změně plánu) reagovat nejde. */}
                    {v.id && <Reakce veta={v} />}
                  </div>
                </li>
              );
            })}
          </ol>
        </Karta>
      ))}
    </>
  );
}
