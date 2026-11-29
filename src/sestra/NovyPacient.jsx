// Přidat pacienta: sestra nahraje JSON kartu (např. ../backend/sample-patients/*.json),
// ta předvyplní formulář, sestra ho zkontroluje / doplní a uloží → POST /api/karty.
// FHIR Bundle backend převede a hned uloží; formulář pak ukáže převedenou kartu
// a co import doplnil (varovani „fhir: …“). Stejně dopadne výběr pacienta z nemocničního systému (Nis.jsx).
// Fotky ručně psaných listů backend přečte a vrátí návrh karty (Rukopis.jsx); ten se jen předvyplní, neuloží.
// Pole formuláře jsou popsaná v schema.js podle formátu karty z backendu.
import { useEffect, useMemo, useRef, useState } from 'react';
import { importZNis, nacistKartu, nahratFhir, nahratKartu, posunoutCasAUkazat } from './api.js';
import { NisLista, VyberZNis } from './Nis.jsx';
import { rozdilKarty } from './rozdilKarty.js';
import CasVyber, { CasPacientaContext } from './CasVyber.jsx';
import { kratce } from '../cas.js';
import { DIAGNOZA, HISTORIE, HOSPITALIZACE, PACIENT, SEZNAMY, STAVY_UDALOSTI_SEZNAM, TYPY_ORDINACI, TYPY_UDALOSTI, TYPY_VYSLEDKU, popisek, prazdnaKarta } from './schema.js';
import { Hodiny } from './Nacitani.jsx';
import { KontrolaRukopisu, NahratRukopis, PapirPolozky, kontrolaPolozek } from './Rukopis.jsx';
import { ProfilDitete } from './Dite.jsx';

// --- práce s vnořeným objektem karty ---------------------------------------

/** Nastaví hodnotu na cestě (['ordinace', 2, 'nazev']) a vrátí novou kartu. */
function nastav(obj, cesta, hodnota) {
  const [k, ...zbytek] = cesta;
  const kopie = Array.isArray(obj) ? [...obj] : { ...obj };
  if (!zbytek.length) {
    if (hodnota === undefined) delete kopie[k];
    else kopie[k] = hodnota;
  } else {
    kopie[k] = nastav(obj?.[k] ?? (typeof zbytek[0] === 'number' ? [] : {}), zbytek, hodnota);
  }
  return kopie;
}

/** Další volné id s předponou (O01, O02…). */
function dalsiId(polozky, predpona) {
  const max = polozky.reduce((m, p) => {
    const n = Number(String(p.id ?? '').replace(predpona, ''));
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `${predpona}${String(max + 1).padStart(2, '0')}`;
}

// --- jedno pole -------------------------------------------------------------

function Pole({ def, objekt, onZmena }) {
  const [klic, label, typ, volby = {}] = def;
  const hodnota = objekt?.[klic];
  const id = useRef(`pole-${Math.random().toString(36).slice(2)}`).current;

  // Prázdné pole: když klíč v kartě byl, dá null (např. „čas už nevíme“), jinak ho nepřidá.
  const prazdne = () => (objekt && klic in objekt ? null : undefined);
  let input;
  switch (typ) {
    case 'textarea':
      input = <textarea id={id} rows={2} value={hodnota ?? ''} onChange={(e) => onZmena(klic, e.target.value || prazdne())} />;
      break;
    case 'number':
      input = <input id={id} type="number" value={hodnota ?? ''} onChange={(e) => onZmena(klic, e.target.value === '' ? prazdne() : Number(e.target.value))} />;
      break;
    case 'datetime':
      // null = „Zatím nevíme“ (v kartě neznámý čas), undefined = smazáno křížkem (klíč zmizí).
      input = <CasVyber id={id} value={hodnota} prazdne={!volby.povinne} onChange={(v) => onZmena(klic, v)} />;
      break;
    case 'lines':
      input = (
        <textarea
          id={id}
          rows={3}
          value={(hodnota ?? []).join('\n')}
          onChange={(e) => onZmena(klic, e.target.value ? e.target.value.split('\n') : prazdne())}
        />
      );
      break;
    case 'select':
      input = (
        <select id={id} value={hodnota ?? ''} onChange={(e) => onZmena(klic, e.target.value || prazdne())}>
          <option value="">—</option>
          {volby.moznosti.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
          {hodnota && !volby.moznosti.some(([v]) => v === hodnota) && <option value={hodnota}>{hodnota}</option>}
        </select>
      );
      break;
    default:
      input = <input id={id} type="text" value={hodnota ?? ''} onChange={(e) => onZmena(klic, e.target.value || prazdne())} />;
  }

  const chybi = volby.povinne && (hodnota === undefined || hodnota === null || hodnota === '');
  return (
    <div className={`s-pole ${typ === 'textarea' || typ === 'lines' ? 'siroke' : ''} ${chybi ? 'chybi' : ''}`}>
      <label htmlFor={id}>
        {label}
        {volby.povinne && <span className="s-povinne"> *</span>}
      </label>
      {input}
      {volby.napoveda && <small>{volby.napoveda}</small>}
    </div>
  );
}

const prazdna = (h) => h === undefined || h === null || h === '' || (Array.isArray(h) && !h.length);

/** Kolik povinných polí v objektu chybí (pro štítek v zavřené sekci). */
const chybiPovinnych = (pole, objekt) => pole.filter(([k, , , v]) => v?.povinne && !v.simulace && (!v.pro || v.pro.includes(objekt?.typ)) && prazdna(objekt?.[k])).length;

/** Skupina polí nad jedním objektem (pole s volbou `pro` jen pro daný typ položky).
 *  Pole s volbou `pokrocile` jsou schovaná v rozbalovacím „Pokročilé“ (nadpis jde změnit),
 *  kromě povinných, která jsou prázdná – ta musí být vidět. `skryt` = klíče, které se nevykreslí.
 *  Simulační pole (znamo_od) jsou na stránce simulace, ne ve formuláři sestry. */
function PoleSkupina({ pole, objekt, onZmena, skryt = [], dalsi = 'Pokročilé' }) {
  const viditelna = pole.filter(([k, , , v]) => !skryt.includes(k) && !v?.simulace && (!v?.pro || v.pro.includes(objekt?.typ)));
  const schovat = ([k, , , v]) => v?.pokrocile && !(v.povinne && prazdna(objekt?.[k]));
  const hlavni = viditelna.filter((d) => !schovat(d));
  const pokrocila = viditelna.filter(schovat);
  const vykresli = (def) => <Pole key={def[0]} def={def} objekt={objekt} onZmena={onZmena} />;
  return (
    <>
      {hlavni.length > 0 && <div className="s-mrizka">{hlavni.map(vykresli)}</div>}
      {pokrocila.length > 0 && (
        <details className="s-pokrocile">
          <summary>
            {dalsi} <span className="s-pocet">{pokrocila.filter(([k]) => !prazdna(objekt?.[k])).length}/{pokrocila.length} vyplněno</span>
          </summary>
          <div className="s-mrizka">{pokrocila.map(vykresli)}</div>
        </details>
      )}
    </>
  );
}

// --- sbalitelná sekce --------------------------------------------------------

/**
 * Sekce formuláře, která jde sbalit. Zavřená ukazuje jen nadpis, souhrn a štítky
 * (co chybí / co zkontrolovat), takže stránka slouží i jako přehled pacienta.
 * `signal` = { otevrit: bool, n } z „Rozbalit vše / Sbalit vše“ (n se mění při každém kliknutí).
 */
function Sekce({ nadpis, pocet, souhrn, stitky = [], otevrena: vychozi = false, signal, children }) {
  const [otevrena, setOtevrena] = useState(vychozi);
  useEffect(() => {
    if (signal?.n) setOtevrena(signal.otevrit);
  }, [signal]);
  // Položku zvýrazněnou z „Nerozumí“ nebo nově přidanou je potřeba vidět i ve sbalené sekci.
  useEffect(() => {
    if (vychozi) setOtevrena(true);
  }, [vychozi]);
  return (
    <details className="s-sekce s-sekce-sbal" open={otevrena} onToggle={(e) => setOtevrena(e.currentTarget.open)}>
      <summary>
        <span className="s-sekce-nadpis">
          <h2>
            {nadpis} {pocet !== undefined && <span className="s-pocet">{pocet}</span>}
          </h2>
          {stitky.map(([text, ton]) => (
            <span key={text} className={`s-stitek ${ton}`}>
              {text}
            </span>
          ))}
        </span>
        {souhrn && !otevrena && <span className="s-pozn s-sekce-souhrn">{souhrn}</span>}
      </summary>
      <div className="s-sekce-telo">{children}</div>
    </details>
  );
}

/** Plus v tlačítku „přidat“: kreslený, aby seděl na střed (znak „+“ sedí v písmu níž). Styl .s-btn-ikona. */
const Plus = () => (
  <svg className="s-btn-ikona" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M8 2v12M2 8h12" />
  </svg>
);

const pocetSlovy = (n, [jedna, dve, pet]) => `${n} ${n === 1 ? jedna : n >= 2 && n <= 4 ? dve : pet}`;

// --- seznamy (ordinace, události, výsledky, pomůcky) ------------------------

const TYPY = { ordinace: TYPY_ORDINACI, udalosti: TYPY_UDALOSTI, vysledky: TYPY_VYSLEDKU };

/**
 * Uvidí pacient položku vůbec? Jen upozornění, která nezávisí na simulovaném čase
 * (kdy ji pacient uvidí v čase, ukazuje stránka simulace). → { text, chyba: true } nebo null.
 */
function viditelnost(klic, p) {
  if (klic === 'udalosti') {
    if (!(p.historie ?? []).length) return { text: 'Chybí krok průběhu – pacient to neuvidí', chyba: true };
    if (p.sdeleni && p.sdeleni !== 'lze_sdelit') return { text: 'Pacientovi se neukazuje (nastavení sdělení)', chyba: true };
  }
  if (klic === 'vysledky') {
    if (p.sdeleni === 'az_po_osobnim_sdeleni') return { text: 'Pacient to neuvidí – jen osobně od lékaře', chyba: true };
    if (p.sdeleni === 'po_uvolneni_lekarem' && !p.uvolneno_od) return { text: 'Lékař výsledek neuvolnil – pacient ho neuvidí', chyba: true };
  }
  return null;
}

/** Krátký popis položky do zavřeného řádku: kdy platí / v jakém je stavu. */
function souhrn(klic, p) {
  if (klic === 'ordinace') return p.platnost_od ? `od ${kratce(p.platnost_od)}${p.platnost_do ? ` do ${kratce(p.platnost_do)}` : ''}` : null;
  if (klic === 'udalosti') {
    const h = (p.historie ?? []).at(-1);
    if (!h) return null;
    const cas = [...(p.historie ?? [])].reverse().find((x) => x.cas_vysetreni)?.cas_vysetreni;
    return `${popisek(STAVY_UDALOSTI_SEZNAM, h.stav)}${cas ? ` · ${kratce(cas)}` : ''}`;
  }
  if (klic === 'vysledky') return p.zaver_lekare || p.text ? 'má závěr' : null;
  return p.umisteni ?? null;
}

/** @param ocr  u karty z ručně psaných listů: { id (fotky na backendu), polozky: { [id položky]: { proc, slova, radky } } } */
function Seznam({ def, polozky, onZmena, ted, zvyraznit, otevrena: otevrenaSekce, signal, ocr = null }) {
  const [otevrena, setOtevrena] = useState(null); // index právě přidané položky – otevře se
  const pridat = (typ) => {
    setOtevrena(polozky.length);
    onZmena([...polozky, { id: dalsiId(polozky, def.predpona), ...def.nova(typ, ted) }]);
  };
  const viditelnosti = polozky.map((p) => viditelnost(def.klic, p));
  const kontrola = viditelnosti.filter((v) => v?.chyba).length;
  const chybi = polozky.reduce((n, p) => n + chybiPovinnych(def.pole, p), 0);
  const zPapiru = ocr ? polozky.filter((p) => ocr.polozky[p.id]).length : 0;
  const stitky = [
    chybi > 0 && [`chybí ${pocetSlovy(chybi, ['povinné pole', 'povinná pole', 'povinných polí'])}`, 'chyba'],
    kontrola > 0 && [`${kontrola} ke kontrole`, 'pozor'],
    zPapiru > 0 && [`${zPapiru} porovnat s papírem`, 'pozor'],
  ].filter(Boolean);
  const prehled = polozky.length
    ? polozky.slice(0, 4).map((p) => p.nazev || popisek(TYPY[def.klic] ?? [], p.typ) || 'bez názvu').join(', ') + (polozky.length > 4 ? ` a ${polozky.length - 4} další` : '')
    : 'Zatím nic';
  const zvyraznenaTady = Boolean(zvyraznit && polozky.some((p) => p.id === zvyraznit));
  return (
    <Sekce nadpis={def.nadpis} pocet={polozky.length} souhrn={prehled} stitky={stitky} otevrena={otevrenaSekce || zvyraznenaTady || zPapiru > 0} signal={signal}>
      <p className="s-pozn">{def.popis}</p>
      <div className="s-rychle" role="group" aria-label={`Přidat do: ${def.nadpis}`}>
        {def.rychle.map(([typ, label]) => (
          <button key={typ || label} type="button" className="s-btn s-btn-sm" onClick={() => pridat(typ)}>
            <Plus />
            {label}
          </button>
        ))}
      </div>
      {polozky.map((p, i) => {
        const vid = viditelnosti[i];
        const kdy = souhrn(def.klic, p);
        return (
          <details
            key={i}
            id={`polozka-${p.id}`}
            className={`s-polozka ${zvyraznit && p.id === zvyraznit ? 'zvyraznena' : ''}`}
            open={otevrena === i || (zvyraznit && p.id === zvyraznit) || undefined}
          >
            <summary>
              {TYPY[def.klic] && <span className="s-stitek neutral">{popisek(TYPY[def.klic], p.typ)}</span>}
              <span className="s-polozka-nazev">{p.nazev || <em>bez názvu</em>}</span>
              {kdy && <span className="s-pozn s-polozka-kdy">{kdy}</span>}
              {vid && <span className={`s-stitek ${vid.chyba ? 'pozor' : 'neutral'}`}>{vid.text}</span>}
              {ocr?.polozky[p.id] && <span className="s-stitek pozor">Porovnat s papírem</span>}
            </summary>
            <div className="s-polozka-telo">
              {ocr?.polozky[p.id] && <PapirPolozky kontrola={ocr.polozky[p.id]} rukopisId={ocr.id} />}
              <PoleSkupina pole={def.pole} objekt={p} onZmena={(k, v) => onZmena(nastav(polozky, [i, k], v))} />
              {def.klic === 'udalosti' && <Historie historie={p.historie ?? []} ted={ted} onZmena={(h) => onZmena(nastav(polozky, [i, 'historie'], h))} />}
              <button type="button" className="s-btn s-btn-text chyba" onClick={() => onZmena(polozky.filter((_, j) => j !== i))}>
                Odebrat
              </button>
            </div>
          </details>
        );
      })}
    </Sekce>
  );
}

/** Průběh události: kroky (objednáno → připravuje se → hotovo…), poslední platí. */
function Historie({ historie, onZmena, ted }) {
  return (
    <div className="s-historie">
      <div className="s-sekce-hlava">
        <h3>Průběh</h3>
        <button type="button" className="s-btn s-btn-sm" onClick={() => onZmena([...historie, { stav: 'pripravuje_se', cas: ted, cas_vysetreni: historie.at(-1)?.cas_vysetreni ?? null }])}>
          <Plus />
          Další krok
        </button>
      </div>
      {!historie.length && <p className="s-pozn">Bez kroku pacient událost neuvidí. Přidejte první krok.</p>}
      {historie.map((h, j) => (
        <div key={j} className="s-historie-zaznam">
          <p className="s-krok">Krok {j + 1}{j === historie.length - 1 ? ' · platí teď' : ''}</p>
          <PoleSkupina pole={HISTORIE} objekt={h} onZmena={(k, v) => onZmena(nastav(historie, [j, k], v))} />
          <button type="button" className="s-btn s-btn-text chyba" onClick={() => onZmena(historie.filter((_, x) => x !== j))}>
            Odebrat krok
          </button>
        </div>
      ))}
    </div>
  );
}

/** Posun „teď“ pacienta: backend plán přepočítá a pacient ho hned uvidí (plynutí času nepotvrzuje sestra),
 *  kromě případu, kdy už čekají neodeslané změny od sestry – ty zůstanou v náhledu. */
function PosunCasu({ pacientId, ted, onSimCas }) {
  const [hodnota, setHodnota] = useState(ted); // ISO
  const [stav, setStav] = useState(null); // { text, chyba }
  const [busy, setBusy] = useState(false);
  useEffect(() => setHodnota(ted), [ted]);

  async function posunout() {
    setBusy(true);
    setStav(null);
    try {
      const r = await posunoutCasAUkazat(pacientId, hodnota);
      onSimCas?.(r.sim_cas);
      setStav({
        zmena: r.cekaNaSestru,
        text: r.cekaNaSestru
          ? `Čas posunut na ${kratce(r.sim_cas)}. Čekají ale neodeslané změny od sestry – pacient je uvidí až po odeslání v náhledu.`
          : r.ukazano
            ? `Čas posunut na ${kratce(r.sim_cas)}. Pacient vidí plán k tomuto času.`
            : `Čas posunut na ${kratce(r.sim_cas)}, plán se nezměnil.`,
      });
    } catch (e) {
      setStav({ chyba: true, text: e.status === 400 ? 'Tak brzy to nejde – o pacientovi nemocnice ještě neví (Známo od).' : `Nepodařilo se: ${e.message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="s-cas-posun">
      <span className="s-cas-label">Posunout čas pacienta na</span>
      <CasVyber value={hodnota} prazdne={false} onChange={(iso) => iso && setHodnota(iso)} />
      <button type="button" className="s-btn s-btn-sm s-btn-primary" onClick={posunout} disabled={busy || !hodnota || hodnota === ted}>
        {busy ? <><Hodiny /> Posouvám…</> : 'Posunout'}
      </button>
      {stav && <span className={stav.chyba ? 's-cas-chyba' : 's-cas-ok'}>{stav.text}</span>}
      {stav?.zmena && (
        <a href={`#/nahled/${pacientId}`} className="s-btn s-btn-sm">
          Náhled a odeslání
        </a>
      )}
    </div>
  );
}

// --- celá stránka ------------------------------------------------------------

/** Varování z převodu FHIR: nahoře to, co import doplnil (začíná „fhir:“), pod tím ostatní. */
function VarovaniFhir({ varovani }) {
  if (!varovani.length) return null;
  const doplneno = varovani.filter((v) => v.startsWith('fhir:'));
  const ostatni = varovani.filter((v) => !v.startsWith('fhir:'));
  const seznam = (polozky) => (
    <ul>
      {polozky.map((v) => (
        <li key={v}>
          <code>{v}</code>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="s-box info" role="status">
      {doplneno.length > 0 && (
        <>
          <strong>Import z FHIR doplnil výchozí hodnoty. Zkontrolujte je:</strong>
          {seznam(doplneno)}
        </>
      )}
      {ostatni.length > 0 && (
        <>
          <strong>Další upozornění:</strong>
          {seznam(ostatni)}
        </>
      )}
    </div>
  );
}

/**
 * @param upravit  null = nový pacient; { verze, karta } = úprava stávajícího (uloží novou verzi karty)
 * @param simCas  „teď“ pacienta (jeho simulovaný čas); nové položky se předvyplní na něj
 * @param pacientId, onSimCas  při úpravě: posun času pacienta (PUT /sim-cas) a jeho nová hodnota
 * @param zvyraznit  id údaje v kartě (např. „O05“), který se má otevřít a ukázat (přechod z „Nerozumí“)
 * @param onUlozeno ({ pacient_id, jmeno, novy, zprava }) po úspěšném uložení
 * @param onAktualizovanoZNis  při úpravě: nová verze karty z nemocničního systému (odpověď aktualizovatZNis)
 */
export default function NovyPacient({ upravit = null, simCas = null, pacientId = null, onSimCas, zvyraznit = null, onUlozeno, onAktualizovanoZNis }) {
  const [karta, setKarta] = useState(upravit?.karta ?? null);
  // Nový pacient začíná v čase pacient.znamo_od (stejně jako backend), jinak jeho simulovaný čas.
  const ted = simCas ?? karta?.pacient?.znamo_od ?? null;
  const [soubor, setSoubor] = useState(null);
  // Po nahrání FHIR: pacient už je uložený (verze 1), varování z převodu ukážeme nad formulářem.
  const [zFhir, setZFhir] = useState(null); // { pacient_id, varovani }
  // Návrh z ručně psaných listů: { id (fotky na backendu), chyby, cena }. Pacient ještě uložený není.
  const [zRukopisu, setZRukopisu] = useState(null);
  const [chyba, setChyba] = useState(null);
  const [ukladam, setUkladam] = useState(false);
  const input = useRef(null);
  // Rozbalit vše / Sbalit vše: { otevrit, n } – n se zvyšuje, aby šlo kliknout dvakrát za sebou.
  const [signal, setSignal] = useState(null);
  const vseOtevrit = (otevrit) => setSignal((x) => ({ otevrit, n: (x?.n ?? 0) + 1 }));

  // Neuložené změny: při úpravě proti kartě z backendu, u nového pacienta jakmile je karta.
  const puvodni = useMemo(() => JSON.stringify(upravit?.karta ?? null), [upravit]);
  const zmeneno = useMemo(() => (upravit ? JSON.stringify(karta) !== puvodni : Boolean(karta)), [karta, puvodni, upravit]);
  useEffect(() => {
    if (!zmeneno) return undefined;
    const varuj = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', varuj);
    return () => window.removeEventListener('beforeunload', varuj);
  }, [zmeneno]);

  // Po nahrání Bundlu i po importu z NIS: pacient je uložený (verze 1), formulář ukáže převedenou kartu.
  async function prevzit(r, nazev, zNis = false) {
    const { karta: prevedena } = await nacistKartu(r.pacient_id);
    setKarta(prevedena);
    setSoubor(nazev);
    setZFhir({ pacient_id: r.pacient_id, varovani: r.varovani ?? [], zNis });
  }

  function prevzitRukopis(r) {
    setChyba(null);
    setZFhir(null);
    setKarta(r.karta);
    setSoubor('ručně psané listy');
    setZRukopisu({ id: r.id, chyby: r.chyby, cena: r.cena });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function vybratZNis(p) {
    setChyba(null);
    setZFhir(null);
    setZRukopisu(null);
    setUkladam(true);
    try {
      await prevzit(await importZNis(p.fhir_id), `${p.jmeno} z nemocničního systému`, true);
    } catch (e) {
      // 422 má e.chyby a ukáže se stejně jako chyby u souboru.
      setChyba(
        e.status === 404
          ? { ...e, message: `${p.jmeno}: v nemocničním systému už není.` }
          : e.status === 422
            ? { ...e, message: 'Z údajů v nemocničním systému nejde složit kartu:' }
            : e.status === 502 || e.status === 0
              ? { ...e, message: `Nemocniční systém neodpovídá. ${e.message}` }
              : e,
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setUkladam(false);
    }
  }

  // Po nahrání Bundlu i po importu z NIS: pacient je uložený (verze 1), formulář ukáže převedenou kartu.
  async function prevzit(r, nazev, zNis = false) {
    const { karta: prevedena } = await nacistKartu(r.pacient_id);
    setKarta(prevedena);
    setSoubor(nazev);
    setZFhir({ pacient_id: r.pacient_id, varovani: r.varovani ?? [], zNis });
  }

  async function vybratZNis(p) {
    setChyba(null);
    setZFhir(null);
    setUkladam(true);
    try {
      await prevzit(await importZNis(p.fhir_id), `${p.jmeno} z nemocničního systému`, true);
    } catch (e) {
      // 422 má e.chyby a ukáže se stejně jako chyby u souboru.
      setChyba(
        e.status === 404
          ? { ...e, message: `${p.jmeno}: v nemocničním systému už není.` }
          : e.status === 422
            ? { ...e, message: 'Z údajů v nemocničním systému nejde složit kartu:' }
            : e.status === 502 || e.status === 0
              ? { ...e, message: `Nemocniční systém neodpovídá. ${e.message}` }
              : e,
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setUkladam(false);
    }
  }

  async function nacistSoubor(f) {
    setChyba(null);
    setZFhir(null);
    setZRukopisu(null);
    try {
      const data = JSON.parse(await f.text());
      if (data?.resourceType === 'Bundle') {
        setUkladam(true);
        try {
          await prevzit(await nahratFhir(data), f.name);
        } finally {
          setUkladam(false);
        }
        return;
      }
      if (!data?.pacient) throw new Error('V souboru není karta pacienta ani FHIR Bundle.');
      setKarta(data);
      setSoubor(f.name);
    } catch (e) {
      // Chyba z backendu (400 s chyby) se ukáže stejně jako při uložení.
      setChyba(e.status !== undefined ? e : { message: e.message || 'Soubor nejde přečíst.', chyby: [] });
    }
  }

  async function ulozit(e) {
    e.preventDefault();
    setUkladam(true);
    setChyba(null);
    try {
      const r = await nahratKartu(karta);
      // Uložení nic neschvaluje: změněný plán čeká jako koncept a sestra ho pošle
      // pacientovi až z náhledu (Nahled.jsx). „beze_zmeny“ = v čase pacienta se plán nezměnil.
      const zmena = Boolean(r.prepocet?.vysledek && r.prepocet.vysledek !== 'beze_zmeny' && r.prepocet.plan_id);
      const plan = zmena
        ? ' Změny čekají na odeslání pacientovi.'
        : ` Plán pacienta se v jeho čase${ted ? ` (${kratce(ted)})` : ''} nezměnil – nové údaje zatím neuvidí.`;
      const varovani = r.varovani?.length ? ` Upozornění: ${r.varovani.join('; ')}` : '';
      onUlozeno({
        pacient_id: r.pacient_id,
        jmeno: karta.pacient.jmeno,
        // Pacient z FHIR je nový, i když tohle uložení je už jeho verze 2.
        novy: r.verze === 1 || r.pacient_id === zFhir?.pacient_id,
        zmena,
        verze: r.verze,
        // Co sestra v kartě změnila (jméno, věk, léky…) – náhled to ukáže i bez změny plánu.
        zmenyKarty: upravit ? rozdilKarty(upravit.karta, karta) : [],
        zprava: `${karta.pacient.jmeno} uložen(a), karta ${r.karta_id} verze ${r.verze}.${plan}${varovani}`,
      });
    } catch (err) {
      setChyba(err);
      vseOtevrit(true); // chybějící pole můžou být ve sbalené sekci
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setUkladam(false);
    }
  }

  const zmen = (cesta) => (k, v) => setKarta((x) => nastav(x, [...cesta, k], v));
  const ocr = useMemo(() => (zRukopisu ? { id: zRukopisu.id, polozky: kontrolaPolozek(karta?.prevod) } : null), [zRukopisu, karta?.prevod]);

  // Přechod z „Nerozumí“: posunout se k údaji, ze kterého věta vychází.
  // Formulář se vykresluje postupně, proto zkoušíme, dokud položka není na stránce (nejvýš ~2 s).
  useEffect(() => {
    if (!zvyraznit) return undefined;
    let pokusu = 0;
    const id = setInterval(() => {
      const el = document.getElementById(`polozka-${zvyraznit}`);
      if (el || ++pokusu > 20) {
        clearInterval(id);
        el?.scrollIntoView({ block: 'center' });
      }
    }, 100);
    return () => clearInterval(id);
  }, [zvyraznit]);

  return (
    <>
      <div className="s-hlava">
        <h1>
          {upravit ? (
            <>
              <span className="s-h1-nad">Úprava karty · verze {upravit.verze}</span>
              {upravit.karta.pacient?.jmeno ?? ''}
            </>
          ) : (
            'Přidat pacienta'
          )}
        </h1>
        <div className="s-hlava-akce">
          {karta && (
            <button type="button" className="s-btn s-btn-sm" onClick={() => vseOtevrit(!signal?.otevrit)}>
              {signal?.otevrit ? 'Sbalit vše' : 'Rozbalit vše'}
            </button>
          )}
          <a
            href="#/"
            className="s-btn s-btn-sm"
            onClick={(e) => zmeneno && !window.confirm('Máte neuložené změny. Opravdu odejít bez uložení?') && e.preventDefault()}
          >
            Zpět na seznam
          </a>
        </div>
      </div>

      {upravit && pacientId && <NisLista id={pacientId} onAktualizovano={onAktualizovanoZNis} />}
      {upravit && pacientId && <ProfilDitete id={pacientId} />}

      {zvyraznit && (
        <p className="s-box info" role="status">
          Pacient nerozumí větě, která vychází z údaje <strong>{zvyraznit}</strong> – je níž otevřený a zvýrazněný. Upravte ho srozumitelněji a uložte.
        </p>
      )}

      {chyba && (
        <div className="s-box chyba" role="alert">
          <strong>{chyba.status === 400 ? 'Kartu nejde uložit:' : chyba.message}</strong>
          {chyba.status === 400 && !chyba.chyby?.length && <> {chyba.message}</>}
          {chyba.chyby?.length > 0 && (
            <ul>
              {chyba.chyby.map((c) => (
                <li key={c}>
                  <code>{c}</code>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {zFhir && <VarovaniFhir varovani={zFhir.varovani} />}

      {/* 1) Vyfotit ručně psané listy – úplně nahoře, ať je focení hned po ruce */}
      {!upravit && !karta && <NahratRukopis onHotovo={prevzitRukopis} busy={ukladam} />}

      {/* 2) Vybrat pacienta z nemocničního systému (jen když backend běží s IRIS), nebo nahrát JSON kartu */}
      {!upravit && !karta && <VyberZNis onVybrano={vybratZNis} busy={ukladam} />}

      {/* Při úpravě se karta nenahrává – je načtená z backendu. */}
      {!upravit && (
        <section
          className={`s-nahrat ${soubor ? 'nacteno' : ''}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) nacistSoubor(f);
          }}
        >
          <div className="s-nahrat-text">
            {soubor ? (
              <>
                <strong>Načteno: {soubor}</strong>
                <p className="s-pozn">
                  {zFhir?.zNis
                    ? 'Karta je převzatá z nemocničního systému a pacient je už v seznamu. Plán uvidí, až údaje zkontrolujete a pacienta uložíte.'
                    : zRukopisu
                    ? 'Karta je přečtená z fotek. Pacient zatím uložený není – zkontrolujte ji a uložte.'
                    : zFhir
                    ? 'Karta je převedená z FHIR a pacient je už v seznamu. Plán uvidí, až údaje zkontrolujete a pacienta uložíte.'
                    : 'Zkontrolujte údaje ve formuláři, než pacienta uložíte.'}
                </p>
              </>
            ) : (
              <>
                <strong>Nahrajte kartu pacienta (JSON nebo FHIR Bundle)</strong>
                <p className="s-pozn">Vyberte soubor, nebo ho sem přetáhněte. Formulář se podle něj vyplní.</p>
              </>
            )}
          </div>
          <div className="s-nahrat-akce">
            <button type="button" className="s-btn s-btn-primary" onClick={() => input.current.click()}>
              {soubor ? 'Nahrát jinou kartu' : 'Vybrat soubor'}
            </button>
            {!karta && (
              <button type="button" className="s-btn" onClick={() => setKarta(prazdnaKarta())}>
                Vyplnit ručně
              </button>
            )}
          </div>
          <input
            ref={input}
            type="file"
            accept="application/json,application/fhir+json,.json"
            hidden
            onChange={(e) => {
              if (e.target.files[0]) nacistSoubor(e.target.files[0]);
              e.target.value = '';
            }}
          />
        </section>
      )}

      {zRukopisu && karta &&<KontrolaRukopisu prevod={karta.prevod} chyby={zRukopisu.chyby} cena={zRukopisu.cena} />}

      {/* 2) Formulář */}
      {karta && (
        <CasPacientaContext.Provider value={ted}>
        <form className="s-formular" onSubmit={ulozit}>

          {/* Při úpravě je všechno sbalené (přehled), otevře se jen sekce, kde chybí povinné pole.
              Nový pacient má otevřené základní údaje. */}
          <Sekce
            nadpis="Pacient"
            souhrn={[karta.pacient?.jmeno, karta.pacient?.vek && `${karta.pacient.vek} let`, karta.pacient?.pohlavi, karta.pacient?.alergie && `alergie: ${karta.pacient.alergie}`].filter(Boolean).join(' · ')}
            stitky={[
              upravit && [`ID ${karta.pacient?.id}`, 'neutral'],
              chybiPovinnych(PACIENT, karta.pacient) > 0 && ['chybí povinné pole', 'chyba'],
            ].filter(Boolean)}
            otevrena={!upravit || chybiPovinnych(PACIENT, karta.pacient) > 0}
            signal={signal}
          >
            {/* ID karty při úpravě nejde změnit (jiné ID by založilo nového pacienta) – je jen ve štítku. */}
            <PoleSkupina pole={PACIENT} objekt={karta.pacient} onZmena={zmen(['pacient'])} skryt={upravit ? ['id'] : []} dalsi="Další údaje" />
          </Sekce>

          <Sekce
            nadpis="Hospitalizace"
            souhrn={[karta.hospitalizace?.oddeleni, karta.hospitalizace?.pracovni_diagnoza?.text].filter(Boolean).join(' · ') || 'Nevyplněno'}
            otevrena={!upravit}
            signal={signal}
          >
            <PoleSkupina pole={DIAGNOZA} objekt={karta.hospitalizace?.pracovni_diagnoza} onZmena={zmen(['hospitalizace', 'pracovni_diagnoza'])} />
            <PoleSkupina pole={HOSPITALIZACE} objekt={karta.hospitalizace} onZmena={zmen(['hospitalizace'])} dalsi="Další údaje" />
          </Sekce>

          {SEZNAMY.map((def) => {
            const polozky = karta[def.klic] ?? [];
            return (
              <Seznam
                key={def.klic}
                def={def}
                ted={ted}
                zvyraznit={zvyraznit}
                polozky={polozky}
                otevrena={polozky.some((p) => chybiPovinnych(def.pole, p) > 0)}
                signal={signal}
                ocr={ocr}
                onZmena={(p) => setKarta((x) => ({ ...x, [def.klic]: p }))}
              />
            );
          })}

          <div className="s-ulozit">
            <span className="s-ulozit-stav">
              {upravit && <strong className={zmeneno ? 's-neulozeno' : 's-pozn'}>{zmeneno ? 'Neuložené změny' : 'Beze změn'}</strong>}
              <span className="s-pozn s-ulozit-pozn">
                <span className="s-povinne">*</span> povinné{upravit ? ' · uloží se jako nová verze karty' : ' · stejné ID karty jako u stávajícího pacienta přidá novou verzi karty'}
              </span>
            </span>
            <button type="submit" className="s-btn s-btn-primary" disabled={ukladam || (upravit && !zmeneno)}>
              {ukladam ? <><Hodiny /> Ukládám…</> : upravit ? 'Uložit a zobrazit náhled' : 'Uložit pacienta'}
            </button>
          </div>
        </form>
        </CasPacientaContext.Provider>
      )}
    </>
  );
}
