// Přidat pacienta: sestra nahraje JSON kartu (např. ../backend/sample-patients/*.json),
// ta předvyplní formulář, sestra ho zkontroluje / doplní a uloží → POST /api/karty.
// Pole formuláře jsou popsaná v schema.js podle formátu karty z backendu.
import { useRef, useState } from 'react';
import { nahratKartu } from './api.js';
import { doInputu, zInputu } from '../cas.js';
import { DIAGNOZA, HISTORIE, HOSPITALIZACE, PACIENT, SEZNAMY, TYPY_ORDINACI, TYPY_UDALOSTI, TYPY_VYSLEDKU, popisek, prazdnaKarta } from './schema.js';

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
      input = <input id={id} type="datetime-local" value={doInputu(hodnota)} onChange={(e) => onZmena(klic, e.target.value ? zInputu(e.target.value) : prazdne())} />;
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

/** Skupina polí nad jedním objektem (pole s volbou `pro` jen pro daný typ položky). */
function PoleSkupina({ pole, objekt, onZmena }) {
  return (
    <div className="s-mrizka">
      {pole
        .filter(([, , , v]) => !v?.pro || v.pro.includes(objekt?.typ))
        .map((def) => (
          <Pole key={def[0]} def={def} objekt={objekt} onZmena={onZmena} />
        ))}
    </div>
  );
}

// --- seznamy (ordinace, události, výsledky, pomůcky) ------------------------

const TYPY = { ordinace: TYPY_ORDINACI, udalosti: TYPY_UDALOSTI, vysledky: TYPY_VYSLEDKU };

function Seznam({ def, polozky, onZmena }) {
  const pridat = () => onZmena([...polozky, { id: dalsiId(polozky, def.predpona), ...def.nova }]);
  return (
    <section className="s-sekce">
      <div className="s-sekce-hlava">
        <h2>
          {def.nadpis} <span className="s-pocet">{polozky.length}</span>
        </h2>
        <button type="button" className="s-btn" onClick={pridat}>
          + Přidat
        </button>
      </div>
      {polozky.map((p, i) => (
        <details key={i} className="s-polozka">
          <summary>
            <code>{p.id || '?'}</code>
            {TYPY[def.klic] && <span className="s-stitek neutral">{popisek(TYPY[def.klic], p.typ)}</span>}
            <span className="s-polozka-nazev">{p.nazev || <em>bez názvu</em>}</span>
          </summary>
          <div className="s-polozka-telo">
            <PoleSkupina pole={def.pole} objekt={p} onZmena={(k, v) => onZmena(nastav(polozky, [i, k], v))} />
            {def.klic === 'udalosti' && <Historie historie={p.historie ?? []} onZmena={(h) => onZmena(nastav(polozky, [i, 'historie'], h))} />}
            <button type="button" className="s-btn s-btn-text chyba" onClick={() => onZmena(polozky.filter((_, j) => j !== i))}>
              Odebrat {p.id}
            </button>
          </div>
        </details>
      ))}
    </section>
  );
}

function Historie({ historie, onZmena }) {
  return (
    <div className="s-historie">
      <div className="s-sekce-hlava">
        <h3>Historie (stavy události)</h3>
        <button type="button" className="s-btn" onClick={() => onZmena([...historie, { stav: 'objednano', cas: null }])}>
          + Stav
        </button>
      </div>
      {historie.map((h, j) => (
        <div key={j} className="s-historie-zaznam">
          <PoleSkupina pole={HISTORIE} objekt={h} onZmena={(k, v) => onZmena(nastav(historie, [j, k], v))} />
          <button type="button" className="s-btn s-btn-text chyba" onClick={() => onZmena(historie.filter((_, x) => x !== j))}>
            Odebrat stav
          </button>
        </div>
      ))}
    </div>
  );
}

// --- celá stránka ------------------------------------------------------------

export default function NovyPacient({ onHotovo }) {
  const [karta, setKarta] = useState(null);
  const [soubor, setSoubor] = useState(null);
  const [chyba, setChyba] = useState(null);
  const [ukladam, setUkladam] = useState(false);
  const input = useRef(null);

  async function nacistSoubor(f) {
    setChyba(null);
    try {
      const data = JSON.parse(await f.text());
      if (!data?.pacient) throw new Error('V souboru není karta pacienta.');
      setKarta(data);
      setSoubor(f.name);
    } catch (e) {
      setChyba({ message: e.message || 'Soubor nejde přečíst.', chyby: [] });
    }
  }

  async function ulozit(e) {
    e.preventDefault();
    setUkladam(true);
    setChyba(null);
    try {
      const r = await nahratKartu(karta);
      const varovani = r.varovani?.length ? ` Upozornění: ${r.varovani.join('; ')}` : '';
      onHotovo(`${karta.pacient.jmeno} uložen(a), karta ${r.karta_id} verze ${r.verze}.${varovani}`);
    } catch (err) {
      setChyba(err);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setUkladam(false);
    }
  }

  const zmen = (cesta) => (k, v) => setKarta((x) => nastav(x, [...cesta, k], v));

  return (
    <>
      <div className="s-hlava">
        <h1>Přidat pacienta</h1>
        <a href="#/" className="s-btn">
          Zpět na seznam
        </a>
      </div>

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

      {/* 1) Nahrát JSON kartu */}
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
              <p className="s-pozn">Zkontrolujte údaje ve formuláři, než pacienta uložíte.</p>
            </>
          ) : (
            <>
              <strong>Nahrajte kartu pacienta (JSON)</strong>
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
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            if (e.target.files[0]) nacistSoubor(e.target.files[0]);
            e.target.value = '';
          }}
        />
      </section>

      {/* 2) Formulář */}
      {karta && (
        <form className="s-formular" onSubmit={ulozit}>
          <section className="s-sekce">
            <h2>Pacient</h2>
            <PoleSkupina pole={PACIENT} objekt={karta.pacient} onZmena={zmen(['pacient'])} />
          </section>

          <section className="s-sekce">
            <h2>Hospitalizace</h2>
            <PoleSkupina pole={HOSPITALIZACE} objekt={karta.hospitalizace} onZmena={zmen(['hospitalizace'])} />
            <PoleSkupina pole={DIAGNOZA} objekt={karta.hospitalizace?.pracovni_diagnoza} onZmena={zmen(['hospitalizace', 'pracovni_diagnoza'])} />
          </section>

          {SEZNAMY.map((def) => (
            <Seznam key={def.klic} def={def} polozky={karta[def.klic] ?? []} onZmena={(p) => setKarta((x) => ({ ...x, [def.klic]: p }))} />
          ))}

          <div className="s-ulozit">
            <span className="s-pozn">
              <span className="s-povinne">*</span> povinné · stejné ID karty jako u stávajícího pacienta přidá novou verzi karty
            </span>
            <button type="submit" className="s-btn s-btn-primary" disabled={ukladam}>
              {ukladam ? 'Ukládám…' : 'Uložit pacienta'}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
