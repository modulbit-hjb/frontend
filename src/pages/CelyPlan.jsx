// Celý plán: všechny věty plánu po oblastech v pevném pořadí, nahoře co se změnilo.
// U každé věty „Rozumím“ / „Nerozumím“ (POST /api/pacient/vety/{id}/reakce):
//   Rozumím → zeleně (u sestry se zavře upozornění „nerozumí“),
//   Nerozumím → oranžově + jednodušší vysvětlení, sestra vidí ikonu,
//   po 3. pokusu (nebo když varianty dojdou) → „Zavolat sestru“, znovu jde zavolat po 5 minutách.
// Přehrávač hlasu (src/Prehravac.jsx) nahoře čte celý plán, v každé kartě jen tu oblast.
import { useEffect, useState } from 'react';
import { t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { OBLASTI, cas, den, rozdel } from '../plan.js';
import { Stav, Vice, Zmeny, Znacka, smi } from '../components.jsx';
import { reaguj, upozorni } from '../api.js';
import { nastaveni } from '../nastaveni.js';
import Prehravac from '../Prehravac.jsx';
import { useHlas } from '../hlas.js';

// Ikony oblastí (čárové, 24×24). Jen ozdoba vedle nadpisu, význam nese text.
const IKONY_OBLASTI = {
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
const Ikona = ({ d, className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** Jednodušší varianta pro n-té „Nerozumím“ (1 = první varianta). Když varianty dojdou, zůstane
 *  poslední. null = věta žádnou nemá. */
const varianta = (v, n) => (n > 0 && v.jednodussi?.length ? v.jednodussi[Math.min(n, v.jednodussi.length) - 1] : null);

/**
 * Štítek „značka + slovo“ nad větou. Jen tam, kde `stav` odpovídá na otázku ano/ne:
 * u události `ano` znamená i „hotovo“ nebo „právě probíhá“, to řekne text věty sám.
 * null = bez štítku.
 */
const OTAZKA = new Set(['jidlo_piti', 'mobilita']); // smíte / nesmíte
const UDALOSTI = new Set(['operace', 'priprava', 'konzilia', 'odbery', 'ct_uzv']); // ne = nebude
function stitek(v) {
  if (v.stav === 'nevime') return { ano: null, text: t('stitek.nevime') };
  if (v.stav === 'zeptat_se') return { ano: null, text: t('lek.zeptejteSe') };
  if (v.lek) return v.stav === 'ano' ? { ano: true, text: t('lek.vezmete') } : v.stav === 'ne' ? { ano: false, text: t('lek.neberte') } : null;
  if (v.oblast === 'jidlo_piti' && v.stav === 'ano') return { ano: true, text: t('smi.ano') };
  if (OTAZKA.has(v.oblast) && v.stav === 'ne') return { ano: false, text: t('smi.ne') };
  if (UDALOSTI.has(v.oblast) && v.stav === 'ne') return { ano: false, text: t('stitek.nebude') };
  return null;
}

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
          <Ikona className="reakce-ikona" d="M5 12.5l4.5 4.5L19 7.5" />
          {t('reakce.rozumim')}
        </button>
        <button type="button" className={`reakce-btn ne ${veta.reakce === 'nerozumim' ? 'on' : ''}`} aria-pressed={veta.reakce === 'nerozumim'} disabled={busy} onClick={() => klik('nerozumim')}>
          <Ikona className="reakce-ikona" d="M8.3 8.6a3.8 3.8 0 1 1 5.3 3.5c-1 .5-1.6 1.2-1.6 2.3v.6M12 19.5h.01" />
          {t('reakce.nerozumim')}
        </button>
        {sestru &&
          (zavolano ? (
            <p className="reakce-zavolano" role="status">
              <Znacka ano male /> {t('reakce.sestraJde')}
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
        <Znacka ano male /> {t('reakce.vsemuRozumite')}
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
      <Znacka ano male /> {busy ? t('reakce.odesilam') : t('reakce.rozumimVsemu')}
    </button>
  );
}

/**
 * Karta oblasti, rozbalovací jako menu na Domů (výška přes grid 0fr → 1fr).
 * Tlačítko je uvnitř <h2>, takže nadpis zůstává v osnově stránky. Zavřený obsah je `inert`
 * (Tab na skrytá tlačítka nevede), ale zůstává připojený → reakce u vět se neztratí.
 */
function Karta({ o, vety, stav, children }) {
  // Výchozí stav podle Nastavení (Celý plán: karty zavřené / otevřené).
  const [open, setOpen] = useState(() => nastaveni().karty === 'otevrene');
  const vseRozumi = vety.some((v) => v.id) && vety.every((v) => !v.id || v.reakce === 'rozumim');
  return (
    <section className={`den ${open ? 'open' : ''}`} aria-label={t(`oblast.${o}`)}>
      <h2 className="den-nadpis">
        <button type="button" className="den-hlava" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Ikona className="den-ikona" d={IKONY_OBLASTI[o]} />
          <span className="den-nazev">{t(`oblast.${o}`)}</span>
          {vseRozumi && <Znacka ano male />}
          <span className="menu-sipka" aria-hidden="true" />
          {stav && <span className="den-stav">{stav}</span>}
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

export default function CelyPlan() {
  const { plan, ja } = useTablet();
  const ted = plan?.sim_cas ?? ja?.sim_cas;
  const p = rozdel(plan);
  const hlas = useHlas();
  const cteSe = hlas.polozky[hlas.index]?.veta; // id věty, která se právě čte

  // Celý plán nahlas: upozornění, co se změnilo, pak oblasti v pořadí (název oblasti, její věty).
  const nahlas = [
    ...(p.upozorneni ? [{ text: p.upozorneni }] : []),
    ...(p.zmeny.length ? [{ text: t('zmeny.nadpis') }, ...p.zmeny.map((v) => ({ text: v.text }))] : []),
    ...OBLASTI.flatMap((o) => {
      const vety = p.vse.filter((v) => v.oblast === o);
      return vety.length ? [{ text: t(`oblast.${o}`) }, ...vety.map((v) => ({ text: v.text, veta: v.id }))] : [];
    }),
  ];

  const sReakci = p.vse.filter((v) => v.id);
  const celkem = sReakci.length;
  const rozumi = sReakci.filter((v) => v.reakce === 'rozumim').length;

  // Lačnění musí být vidět i u sbalené karty → stav jídla do hlavičky „Jídlo a pití“.
  const souhrnSmi = smi(p.jidlo.souhrn?.stav);
  const stavJidla = p.jidlo.souhrn && (
    <Stav ano={souhrnSmi}>{t(souhrnSmi === true ? 'jidlo.smite' : souhrnSmi === false ? 'jidlo.nesmite' : 'jidlo.zeptejteSe')}</Stav>
  );

  // Čas u věty: kdy událost proběhne (cas), nebo odkdy pokyn platí (od).
  const kdy = (v) => {
    const iso = v.cas ?? v.od;
    if (!iso) return null;
    const d = den(iso, ted);
    return { cas: cas(iso), den: d === 'dnes' ? null : d === 'zitra' ? t('den.zitra') : d };
  };

  return (
    <>
      <div className="plan-hlava">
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

      {OBLASTI.filter((o) => p.vse.some((v) => v.oblast === o)).map((o) => {
        const vety = p.vse.filter((v) => v.oblast === o);
        return (
          <Karta key={o} o={o} vety={vety} stav={o === 'jidlo_piti' && stavJidla}>
            <ol className="den-body">
              {vety.map((v) => {
                const k = kdy(v);
                const ano = smi(v.stav);
                const s = stitek(v);
                return (
                  <li key={v.id ?? v.text} className={`bod ${v.reakce === 'rozumim' ? 'rozumi' : v.reakce === 'nerozumim' ? 'nerozumi' : ''} ${v.id && v.id === cteSe ? 'cte-se' : ''}`}>
                    <div className="bod-obsah">
                      {/* Čas a stav jako štítky nad textem → věta má vždy celou šířku. */}
                      {(k || s) && (
                        <div className="bod-stitky">
                          {k && (
                            <p className="bod-kdy">
                              <Ikona className="bod-kdy-ikona" d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" />
                              {k.cas}
                              {k.den && <span>· {k.den}</span>}
                            </p>
                          )}
                          {s && (
                            <p className={`bod-stav ${s.ano === true ? 'ano' : s.ano === false ? 'ne' : 'nevim'}`}>
                              <Znacka ano={s.ano} male />
                              {s.text}
                            </p>
                          )}
                        </div>
                      )}
                      {/* Text věty na 2 řádky (začátek nese to hlavní), zbytek pod „Zobrazit více“. */}
                      <Vice className={ano === false ? 'bod-text ne' : 'bod-text'}>{v.text}</Vice>
                      {/* Věta bez id (např. „zeptejte se sestry“ při změně plánu) reagovat nejde. */}
                      {v.id && <Reakce veta={v} />}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Karta>
        );
      })}
    </>
  );
}
