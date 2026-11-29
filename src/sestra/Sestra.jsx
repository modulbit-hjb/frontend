// Stránka pro sestru (/sestra). Bez přihlášení – vědomé zjednodušení (mimo zadání).
//   #/              pacienti: Kód pro tablet, Upravit (tužka), Nový údaj; pod ⋮ Odebrat tablet, Historie, Archivovat
//   #/archiv        archivovaní pacienti: Obnovit (vrátí se se všemi verzemi karty)
//   #/novy          přidat pacienta (JSON karta → formulář) → pak kód pro tablet
//   #/upravit/{id}  upravit pacienta (uloží novou verzi karty)
//   #/kod/{id}      kód pro tablet (6 číslic, 30 minut, jde vygenerovat znovu)
//   #/udaj/{id}     nový údaj (živá změna od garanta)
//   #/leky/{id}     léky: sestra odškrtává, že si je pacient vzal (tablet jen ukazuje)
//   #/nahled/{id}   náhled změn → Poslat pacientovi (až pak je pacient uvidí); /novy = pak kód.
//                   Bez změn: plán, který pacient vidí (Rozumí / Nerozumí u vět, „Odkud to je“)
//   #/prehled       přehled oddělení: upozornění, jídlo a pití, další výkon, seřazeno podle naléhavosti
//   #/historie/{id} historie změn (auditní stopa): kdo co kdy, u opravy věty text před a po
//
// Archivovaného pacienta jde přidat znovu (stejná karta): vznikne nový pacient s verzí 1
// a archivovaný zůstane v archivu. Obnovit ho pak nejde, dokud je aktivní ten nový.
import { useCallback, useEffect, useRef, useState } from 'react';
import { archivovat, nacistKartu, obnovit, odebratTablet, otevrenaUpozorneni, plany, seznamPacientu, vyridit } from './api.js';
import { kratce } from '../cas.js';
import NovyPacient from './NovyPacient.jsx';
import KodTabletu from './KodTabletu.jsx';
import Poplach from './Poplach.jsx';
import NovyUdaj from './NovyUdaj.jsx';
import Nacitani, { Hodiny } from './Nacitani.jsx';
import Nahled from './Nahled.jsx';
import { DiteStitek } from './Dite.jsx';
import Leky from './Leky.jsx';
import Historie from './Historie.jsx';
import Jmeno from './Jmeno.jsx';
import Prehled from './Prehled.jsx';
import { StavNis } from './Nis.jsx';
import { rozdilKarty } from './rozdilKarty.js';

const STAV_PLANU = {
  ceka_na_schvaleni: { text: 'Čeká na schválení', tone: 'pozor' },
  schvaleno: { text: 'Schváleno', tone: 'ok' },
  zadny: { text: 'Bez plánu', tone: 'neutral' },
};

function useHash() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => setHash(location.hash || '#/');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

const jdi = (h) => (location.hash = h);

/** Seznam pacientů (aktivní nebo archiv) + věty, kterým aktivní pacienti nerozumí, a zavolání sestry.
 *  Obnovuje se hned po události z backendu (Poplach.jsx pošle „planno-zmena“) a každých 10 s. */
function usePacienti(archiv) {
  const [pacienti, setPacienti] = useState(null);
  const [nerozumi, setNerozumi] = useState({}); // pacient_id → [{ typ, veta_text, vytvoreno_at, prijato_at }, …] (otevřená upozornění)
  const [chyba, setChyba] = useState(null);
  const nacti = useCallback(() => {
    seznamPacientu({ archiv })
      .then((p) => {
        setPacienti(p);
        setChyba(null);
      })
      .catch(setChyba);
    if (!archiv) {
      otevrenaUpozorneni()
        .then((u) => {
          const m = {};
          for (const x of u) (m[x.pacient_id] ??= []).push(x);
          setNerozumi(m);
        })
        .catch(() => {});
    }
  }, [archiv]);
  useEffect(() => {
    nacti();
    const id = setInterval(nacti, 10000);
    window.addEventListener('planno-zmena', nacti);
    return () => {
      clearInterval(id);
      window.removeEventListener('planno-zmena', nacti);
    };
  }, [nacti]);
  return { pacienti, nerozumi, chyba, nacti };
}

// --- potvrzení archivace -----------------------------------------------------

function PotvrditArchivaci({ pacient, onAno, onNe }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="s-dialog-pozadi" onClick={onNe}>
      <div className="s-dialog" role="alertdialog" aria-modal="true" aria-labelledby="archiv-nadpis" onClick={(e) => e.stopPropagation()}>
        <h2 id="archiv-nadpis">Archivovat pacienta {pacient.jmeno}?</h2>
        <p>Zmizí ze seznamu a tablet se odpojí. Z archivu jde kdykoli obnovit.</p>
        <div className="s-dialog-akce">
          <button type="button" className="s-btn" onClick={onNe} autoFocus>
            Zrušit
          </button>
          <button
            type="button"
            className="s-btn s-btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onAno();
            }}
          >
            {busy ? <><Hodiny /> Archivuji…</> : 'Archivovat'}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- potvrzení odebrání tabletu --------------------------------------------------

function PotvrditOdebrani({ pacient, onAno, onNe }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="s-dialog-pozadi" onClick={onNe}>
      <div className="s-dialog" role="alertdialog" aria-modal="true" aria-labelledby="odebrat-nadpis" onClick={(e) => e.stopPropagation()}>
        <h2 id="odebrat-nadpis">Odebrat tablet pacientovi {pacient.jmeno}?</h2>
        <p>Tablet se odhlásí a bude potřeba ho spárovat znovu novým kódem.</p>
        <div className="s-dialog-akce">
          <button type="button" className="s-btn" onClick={onNe} autoFocus>
            Zrušit
          </button>
          <button
            type="button"
            className="s-btn s-btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onAno();
            }}
          >
            {busy ? <><Hodiny /> Odebírám…</> : 'Odebrat tablet'}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- ikony ve sloupci Upozornění: „Je mi špatně“ a „volá sestru / nerozumí“ --------

const hodiny = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', hour: 'numeric', minute: '2-digit' });

/**
 * Otevře úpravu pacienta rovnou na údaji karty, ze kterého věta vychází (věta má `zdroje`,
 * např. ["O05"]). Když zdroj nejde zjistit, otevře úpravu pacienta bez výběru.
 */
async function upravitVetu(pacientId, vetaId) {
  let zdroj = '';
  try {
    const { schvaleny, koncept } = await plany(pacientId);
    const veta = [...(schvaleny?.vety ?? []), ...(koncept?.vety ?? [])].find((x) => x.id === vetaId);
    zdroj = veta?.zdroje?.find((z) => /^[OUVP]\d+$/.test(z)) ?? '';
  } catch {
    // bez zdroje – otevře se aspoň úprava pacienta
  }
  jdi(`#/upravit/${pacientId}${zdroj ? `/${zdroj}` : ''}`);
}

/** Výstražný trojúhelník „Je mi špatně“: svítí červeně a je větší, dokud je upozornění otevřené.
 *  Poplach přes celou obrazovku ukazuje Poplach.jsx; jeho „Jdu tam“ ho jen přijme. Vyřídit jde
 *  tady: klik na trojúhelník → „Vyřízeno“. */
function JeMiSpatne({ pacient, polozky, onZmena }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const aktivni = polozky.length > 0;

  async function vyrizeno(id) {
    setBusy(id);
    try {
      await vyridit(id);
    } catch {
      // 409 = už vyřízené (jiná sestra / pacient odvolal) – stejně načteme znovu
    }
    setBusy(null);
    setOpen(false);
    onZmena();
  }

  return (
    <span className="s-nerozumi-obal">
      <button
        type="button"
        className={`s-ikona s-ikona-zle${aktivni ? ' on' : ''}`}
        aria-expanded={aktivni ? open : undefined}
        disabled={!aktivni}
        onClick={() => setOpen(!open)}
        aria-label={aktivni ? 'Pacientovi je špatně – zobrazit' : 'Je mi špatně – nehlásí'}
        title={aktivni ? 'Pacientovi je špatně' : 'Je mi špatně: nehlásí'}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path className="s-ikona-tvar" d="M12 2.6 22.4 20.6H1.6z" />
          <path className="s-ikona-znak" d="M12 9v5.2M12 17.4h.01" />
        </svg>
      </button>
      {aktivni && open && (
        <div className="s-nerozumi-panel s-panel-zle" role="dialog" aria-label={`${pacient.jmeno}: je mi špatně`}>
          <div className="s-nerozumi-hlava">
            <strong>{pacient.jmeno}: je mi špatně</strong>
            <button type="button" className="s-btn s-btn-text" onClick={() => setOpen(false)}>
              Zavřít
            </button>
          </div>
          <ul>
            {polozky.map((v) => (
              <li key={v.id}>
                <p>
                  {v.prijato_at
                    ? `Sestra jde od ${hodiny.format(new Date(v.prijato_at))}`
                    : 'Zatím nikdo nejde'}
                </p>
                <div className="s-nerozumi-radek">
                  <small>nahlášeno {hodiny.format(new Date(v.vytvoreno_at))}</small>
                  <button type="button" className="s-btn s-btn-sm s-btn-primary" disabled={busy === v.id} onClick={() => vyrizeno(v.id)}>
                    {busy === v.id ? <><Hodiny /> Potvrzuji…</> : 'Vyřízeno'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="s-pozn">Svítí, dokud nekliknete na „Vyřízeno“.</p>
        </div>
      )}
    </span>
  );
}

/** Kolečko s otazníkem: pacient volá sestru nebo něčemu nerozumí. Rozsvítí se oranžově a zvětší
 *  (bez obrazovky přes celou stránku). Klik ukáže, co pacient chce; zavolání jde vyřídit. */
function Otaznik({ pacient, aktivni, polozky, onZmena }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const volani = polozky.filter((x) => x.typ === 'zavolat_sestru');
  const vety = polozky.filter((x) => x.typ === 'nerozumi');

  async function jduTam(id) {
    setBusy(id);
    try {
      await vyridit(id);
    } catch {
      // 409 = už vyřízené (jiná sestra / pacient odvolal) – stejně načteme znovu
    }
    setBusy(null);
    onZmena();
  }

  return (
    <span className="s-nerozumi-obal">
      <button
        type="button"
        className={`s-ikona s-ikona-otaznik${aktivni ? ' on' : ''}`}
        aria-expanded={aktivni ? open : undefined}
        disabled={!aktivni}
        onClick={() => setOpen(!open)}
        aria-label={aktivni ? 'Pacient chce sestru nebo něčemu nerozumí – zobrazit' : 'Volá sestru / nerozumí – nehlásí'}
        title={aktivni ? 'Co pacient chce' : 'Volá sestru / nerozumí: nehlásí'}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle className="s-ikona-tvar" cx="12" cy="12" r="10.4" />
          <path className="s-ikona-znak" d="M9.3 9.3a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.2.9-1.2 1.7M12 17.2h.01" />
        </svg>
      </button>
      {aktivni && open && (
        <div className="s-nerozumi-panel" role="dialog" aria-label={`Co chce ${pacient.jmeno}`}>
          <div className="s-nerozumi-hlava">
            <strong>{pacient.jmeno}</strong>
            <button type="button" className="s-btn s-btn-text" onClick={() => setOpen(false)}>
              Zavřít
            </button>
          </div>
          {!polozky.length && <Nacitani />}
          {volani.length > 0 && (
            <>
              <p className="s-panel-nadpis">Volá sestru</p>
              <ul>
                {volani.map((v) => (
                  <li key={v.id}>
                    {v.veta_text && <p>U věty: „{v.veta_text}“</p>}
                    <div className="s-nerozumi-radek">
                      <small>od {hodiny.format(new Date(v.vytvoreno_at))}</small>
                      <button type="button" className="s-btn s-btn-sm s-btn-primary" disabled={busy === v.id} onClick={() => jduTam(v.id)}>
                        {busy === v.id ? <><Hodiny /> Potvrzuji…</> : 'Jdu tam'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          {vety.length > 0 && (
            <>
              <p className="s-panel-nadpis">Nerozumí</p>
              <ul>
                {vety.map((v) => (
                  <li key={v.id}>
                    <p>„{v.veta_text}“</p>
                    <div className="s-nerozumi-radek">
                      <small>od {hodiny.format(new Date(v.vytvoreno_at))}</small>
                      <span className="s-nerozumi-tlacitka">
                        <button type="button" className="s-btn s-btn-sm" onClick={() => upravitVetu(pacient.id, v.veta_id)}>
                          Upravit v kartě
                        </button>
                        <button type="button" className="s-btn s-btn-sm s-btn-primary" disabled={busy === v.id} onClick={() => jduTam(v.id)}>
                          {busy === v.id ? <><Hodiny /> Potvrzuji…</> : 'Vysvětleno'}
                        </button>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="s-pozn">Zmizí, až pacient u věty dá „Rozumím“, nebo když kliknete na „Vysvětleno“ (vysvětlili jste to osobně).</p>
              <a href={`#/nahled/${pacient.id}`} className="s-btn s-btn-text">
                Zobrazit celý plán s reakcemi
              </a>
            </>
          )}
        </div>
      )}
    </span>
  );
}

// --- další akce pod ⋮ ------------------------------------------------------------

/** Méně častá akce u pacienta pod třemi tečkami: Odebrat tablet (šedé, když tablet není spárovaný),
 *  Historie, Archivovat. Zavře se klepnutím mimo, Escapem nebo po výběru. */
function DalsiAkce({ pacient, onOdebrat, onArchivovat }) {
  const [open, setOpen] = useState(false);
  const obal = useRef(null);
  const tlacitko = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const mimo = (e) => !obal.current?.contains(e.target) && setOpen(false);
    const klavesa = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      tlacitko.current?.focus();
    };
    document.addEventListener('pointerdown', mimo);
    document.addEventListener('keydown', klavesa);
    return () => {
      document.removeEventListener('pointerdown', mimo);
      document.removeEventListener('keydown', klavesa);
    };
  }, [open]);

  const vyber = (fn) => () => {
    setOpen(false);
    fn();
  };

  return (
    <span className="s-menu-obal" ref={obal}>
      <button
        ref={tlacitko}
        type="button"
        className="s-btn s-btn-sm s-btn-ikonove"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Další akce: ${pacient.jmeno}`}
        title="Další akce"
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="3" r="1.6" />
          <circle cx="8" cy="8" r="1.6" />
          <circle cx="8" cy="13" r="1.6" />
        </svg>
      </button>
      {open && (
        <div className="s-menu" role="menu" aria-label={`Další akce: ${pacient.jmeno}`}>
          <button
            type="button"
            role="menuitem"
            disabled={!(pacient.sparovano > 0)}
            title={pacient.sparovano > 0 ? undefined : 'Pacient nemá spárovaný tablet'}
            onClick={vyber(onOdebrat)}
          >
            Odebrat tablet
          </button>
          <a role="menuitem" href={`#/historie/${pacient.id}`} onClick={() => setOpen(false)}>
            Historie
          </a>
          <button type="button" role="menuitem" onClick={vyber(onArchivovat)}>
            Archivovat
          </button>
        </div>
      )}
    </span>
  );
}

// --- akce u pacienta: na širokém okně text, na telefonu jen ikona (text zůstává pro čtečku) ---

// Ikony: Feather Icons (MIT), pilulka Lucide (ISC)
const IKONY_AKCI = {
  odeslat: (
    <>
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22 11 13 2 9z" />
    </>
  ),
  leky: (
    <>
      <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
      <path d="m8.5 8.5 7 7" />
    </>
  ),
  tablet: (
    <>
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <path d="M12 18h.01" />
    </>
  ),
  udaj: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M12 18v-6M9 15h6" />
    </>
  ),
};

function AkceOdkaz({ href, text, ikona, primary }) {
  return (
    <a href={href} className={`s-btn s-btn-sm s-akce-btn${primary ? ' s-btn-primary' : ''}`} title={text}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="s-akce-ikona">
        {IKONY_AKCI[ikona]}
      </svg>
      <span className="s-akce-text">{text}</span>
    </a>
  );
}

// --- tabulka pacientů (aktivní i archiv) ----------------------------------------

function Tabulka({ pacienti, archiv, akce, nerozumi = {}, onZmena }) {
  return (
    <table className={archiv ? 's-tabulka' : 's-tabulka s-tabulka-ikony'}>
      <thead>
        <tr>
          <th>Pokoj</th>
          <th>Pacient</th>
          {archiv ? <th>Archivováno</th> : <th>Plán</th>}
          {!archiv && <th className="s-stred">Upozornění</th>}
          <th>Simulovaný čas</th>
          <th>
            <span className="sr-only">Akce</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {pacienti.map((p) => {
          const stav = STAV_PLANU[p.stav_planu] ?? STAV_PLANU.zadny;
          const up = p.upozorneni ?? {};
          return (
            <tr
              key={p.id}
              // „Je mi špatně“ (červená) má přednost před „volá sestru / nerozumí“ (oranžová).
              className={up.je_mi_zle > 0 ? 's-radek-zle' : up.zavolat_sestru > 0 || up.nerozumi > 0 ? 's-radek-nerozumi' : undefined}
            >
              <td className="s-pokoj">{p.pokoj ?? '–'}</td>
              <td>
                <strong>{p.jmeno}</strong>
                <div className="s-pozn">
                  {p.karta_id} · karta v{p.verze_karty}
                  {!archiv && p.sparovano > 0 && ' · tablet spárovaný'}
                </div>
                <DiteStitek dite={p.dite} />
              </td>
              {archiv ? (
                <td className="s-pozn">{kratce(p.archivovan_at)}</td>
              ) : (
                <td>
                  {/* Čeká → náhled změn k odeslání; Schváleno → plán, který pacient vidí (reakce, odkud věty jsou) */}
                  {p.stav_planu !== 'zadny' ? (
                    <a
                      href={`#/nahled/${p.id}`}
                      className={`s-stitek ${stav.tone} s-stitek-odkaz`}
                      title={p.stav_planu === 'schvaleno' ? 'Zobrazit plán, který pacient vidí' : 'Náhled a odeslání'}
                    >
                      {stav.text}
                    </a>
                  ) : (
                    <span className={`s-stitek ${stav.tone}`}>{stav.text}</span>
                  )}
                </td>
              )}
              {!archiv && (
                <td className="s-stred">
                  <div className="s-znacky s-ikony">
                    <JeMiSpatne
                      pacient={p}
                      polozky={(nerozumi[p.id] ?? []).filter((x) => x.typ === 'je_mi_zle')}
                      onZmena={onZmena}
                    />
                    <Otaznik
                      pacient={p}
                      aktivni={up.zavolat_sestru > 0 || up.nerozumi > 0}
                      polozky={(nerozumi[p.id] ?? []).filter((x) => x.typ !== 'je_mi_zle')}
                      onZmena={onZmena}
                    />
                  </div>
                </td>
              )}
              <td className="s-pozn">{kratce(p.sim_cas)}</td>
              <td className="s-akce">{akce(p)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// --- aktivní pacienti -----------------------------------------------------------

/** @param odeslano  id pacienta, kterému sestra právě poslala plán → pod hláškou stav zápisu do NIS */
function Pacienti({ zprava, odeslano }) {
  const { pacienti, nerozumi, chyba, nacti } = usePacienti(false);
  const [archivovany, setArchivovany] = useState(null);
  const [odebirany, setOdebirany] = useState(null); // pacient, kterému se odebírá tablet
  const [hlaska, setHlaska] = useState(null);

  return (
    <>
      <div className="s-hlava">
        <h1>Pacienti</h1>
        <a href="#/novy" className="s-btn s-btn-primary">
          <svg className="s-btn-ikona" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 2v12M2 8h12" />
          </svg>
          Přidat pacienta
        </a>
      </div>

      {(hlaska ?? zprava) && (
        <div className={`s-box ${hlaska?.chyba ? 'chyba' : 'ok'}`} role="status">
          {hlaska?.text ?? zprava}
        </div>
      )}
      {!hlaska && zprava && odeslano && <StavNis id={odeslano} />}
      {chyba && (
        <div className="s-box chyba" role="alert">
          Seznam pacientů se nepodařilo načíst: {chyba.message} Běží backend?
        </div>
      )}

      {!pacienti && !chyba && <Nacitani text="Načítám pacienty…" />}
      {pacienti && !pacienti.length && <p className="s-prazdno">Zatím tu nikdo není. Přidejte prvního pacienta.</p>}
      {pacienti?.length > 0 && (
        <Tabulka
          pacienti={pacienti}
          nerozumi={nerozumi}
          onZmena={nacti}
          akce={(p) => (
            <>
              {p.stav_planu === 'ceka_na_schvaleni' && (
                <AkceOdkaz href={`#/nahled/${p.id}`} text="Náhled a odeslání" ikona="odeslat" primary />
              )}
              {p.stav_planu === 'schvaleno' && <AkceOdkaz href={`#/leky/${p.id}`} text="Léky" ikona="leky" />}
              <AkceOdkaz href={`#/kod/${p.id}`} text="Kód pro tablet" ikona="tablet" />
              <AkceOdkaz href={`#/udaj/${p.id}`} text="Nový údaj" ikona="udaj" />
              <a href={`#/upravit/${p.id}`} className="s-btn s-btn-sm s-btn-ikonove s-akce-upravit" aria-label={`Upravit: ${p.jmeno}`} title="Upravit">
                {/* tužka (Feather Icons, MIT) */}
                <svg viewBox="0 0 24 24" aria-hidden="true" className="s-ikona-tah">
                  <path d="M17 3a2.85 2.85 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z" />
                </svg>
              </a>
              <DalsiAkce pacient={p} onOdebrat={() => setOdebirany(p)} onArchivovat={() => setArchivovany(p)} />
            </>
          )}
        />
      )}

      {archivovany && (
        <PotvrditArchivaci
          pacient={archivovany}
          onNe={() => setArchivovany(null)}
          onAno={async () => {
            try {
              await archivovat(archivovany.id);
              setHlaska({ text: `${archivovany.jmeno} je v archivu.` });
            } catch (e) {
              setHlaska({ chyba: true, text: `${archivovany.jmeno} se nepodařilo archivovat: ${e.message}` });
            }
            setArchivovany(null);
            nacti();
          }}
        />
      )}

      {odebirany && (
        <PotvrditOdebrani
          pacient={odebirany}
          onNe={() => setOdebirany(null)}
          onAno={async () => {
            try {
              await odebratTablet(odebirany.id);
              setHlaska({ text: `Tablet pacienta ${odebirany.jmeno} je odebraný.` });
            } catch (e) {
              setHlaska({ chyba: true, text: `Tablet pacienta ${odebirany.jmeno} se nepodařilo odebrat: ${e.message}` });
            }
            setOdebirany(null);
            nacti(); // zmizí „tablet spárovaný“ i tlačítko
          }}
        />
      )}
    </>
  );
}

// --- archiv --------------------------------------------------------------------

function Archiv() {
  const { pacienti, chyba, nacti } = usePacienti(true);
  const [hlaska, setHlaska] = useState(null);
  const [busy, setBusy] = useState(null);

  async function obnov(p) {
    setBusy(p.id);
    try {
      await obnovit(p.id);
      setHlaska({ text: `${p.jmeno} je zpět mezi pacienty (karta v${p.verze_karty}).` });
    } catch (e) {
      setHlaska({
        chyba: true,
        text:
          e.status === 409
            ? `${p.jmeno} už je mezi aktivními pacienty (karta byla nahraná znovu). Nejdřív archivujte toho aktivního.`
            : `${p.jmeno} se nepodařilo obnovit: ${e.message}`,
      });
    } finally {
      setBusy(null);
      nacti();
    }
  }

  return (
    <>
      <div className="s-hlava">
        <h1>Archiv</h1>
      </div>
      <p className="s-pozn">Obnovený pacient se vrátí se všemi verzemi karty. Znovu nahraná karta založí nového pacienta.</p>

      {hlaska && (
        <div className={`s-box ${hlaska.chyba ? 'chyba' : 'ok'}`} role="status">
          {hlaska.text}
        </div>
      )}
      {chyba && (
        <div className="s-box chyba" role="alert">
          Archiv se nepodařilo načíst: {chyba.message} Běží backend?
        </div>
      )}

      {!pacienti && !chyba && <Nacitani text="Načítám archiv…" />}
      {pacienti && !pacienti.length && <p className="s-prazdno">Archiv je prázdný.</p>}
      {pacienti?.length > 0 && (
        <Tabulka
          archiv
          pacienti={pacienti}
          akce={(p) => (
            <>
              <button type="button" className="s-btn s-btn-sm" disabled={busy === p.id} onClick={() => obnov(p)}>
                {busy === p.id ? <><Hodiny /> Obnovuji…</> : 'Obnovit'}
              </button>
              <a href={`#/historie/${p.id}`} className="s-btn s-btn-sm">
                Historie
              </a>
            </>
          )}
        />
      )}
    </>
  );
}

// --- úprava (načte kartu z backendu) -------------------------------------------

function Upravit({ id, zvyraznit, onUlozeno }) {
  const [data, setData] = useState(null);
  const [simCas, setSimCas] = useState(null); // „teď“ pacienta – předvyplní časy nových položek
  const [chyba, setChyba] = useState(null);
  useEffect(() => {
    nacistKartu(id).then(setData).catch(setChyba);
    seznamPacientu()
      .then((p) => setSimCas(p.find((x) => x.id === id)?.sim_cas ?? null))
      .catch(() => {});
  }, [id]);

  if (chyba) {
    return (
      <div className="s-box chyba" role="alert">
        Kartu se nepodařilo načíst: {chyba.message} <a href="#/">Zpět na seznam</a>
      </div>
    );
  }
  if (!data) return <Nacitani text="Načítám kartu…" />;

  // Nová verze karty z NIS → stejně jako po uložení: náhled s tím, co se v kartě změnilo.
  async function zNis(r) {
    const { karta } = await nacistKartu(id);
    onUlozeno({
      verze: r.verze,
      zmenyKarty: rozdilKarty(data.karta, karta),
      zprava: `Karta načtená z nemocničního systému, verze ${r.verze}.`,
    });
  }

  return (
    <NovyPacient
      key={id}
      upravit={data}
      simCas={simCas}
      pacientId={id}
      onSimCas={setSimCas}
      zvyraznit={zvyraznit}
      onUlozeno={onUlozeno}
      onAktualizovanoZNis={zNis}
    />
  );
}

// --- kód pro tablet ------------------------------------------------------------

function Kod({ id, novy, zprava, odeslano }) {
  const { pacienti } = usePacienti(false);
  const pacient = pacienti?.find((p) => p.id === id) ?? (novy?.id === id ? novy : null);
  return (
    <>
      <div className="s-hlava">
        <h1>Kód pro tablet</h1>
        <a href="#/" className="s-btn">
          Hotovo, zpět na seznam
        </a>
      </div>
      {zprava && novy?.id === id && (
        <div className="s-box ok" role="status">
          {zprava}
        </div>
      )}
      {odeslano === id && <StavNis id={id} />}
      {pacient ? <KodTabletu pacient={pacient} /> : <Nacitani text="Načítám pacienta…" />}
    </>
  );
}

// --- celá stránka --------------------------------------------------------------

export default function Sestra() {
  const hash = useHash();
  const [zprava, setZprava] = useState(null);
  const [novy, setNovy] = useState(null); // právě přidaný pacient { id, jmeno }
  const [zmenyKarty, setZmenyKarty] = useState(null); // po úpravě: { id, verze, zmeny } pro náhled
  const [odeslano, setOdeslano] = useState(null); // id pacienta, kterému právě odešel plán → stav zápisu do NIS
  const [, stranka, id, zdroj] = hash.split('/');

  // Hláška po uložení platí jen do dalšího přepnutí na jinou stránku než seznam / kód.
  useEffect(() => {
    if (!['', 'kod', 'nahled'].includes(stranka ?? '')) {
      setZprava(null);
      setOdeslano(null);
    }
  }, [stranka]);

  let obsah;
  if (stranka === 'novy') {
    obsah = (
      <NovyPacient
        onUlozeno={(r) => {
          setZprava(r.zprava);
          if (r.novy) setNovy({ id: r.pacient_id, jmeno: r.jmeno });
          // Změněný plán nejdřív do náhledu; pacient ho uvidí až po „Poslat pacientovi“.
          if (r.zmena) jdi(`#/nahled/${r.pacient_id}${r.novy ? '/novy' : ''}`);
          else jdi(r.novy ? `#/kod/${r.pacient_id}` : '#/');
        }}
      />
    );
  } else if (stranka === 'upravit' && id) {
    obsah = (
      <Upravit
        id={id}
        zvyraznit={zdroj}
        onUlozeno={(r) => {
          setZprava(r.zprava);
          // Po úpravě vždy náhled: změny v kartě (i jen jméno nebo věk) a případně nový plán.
          setZmenyKarty({ id, verze: r.verze, zmeny: r.zmenyKarty });
          jdi(`#/nahled/${id}`);
        }}
      />
    );
  } else if (stranka === 'kod' && id) {
    obsah = <Kod id={id} novy={novy} zprava={zprava} odeslano={odeslano} />;
  } else if (stranka === 'nahled' && id) {
    obsah = (
      <Nahled
        key={id}
        id={id}
        novy={zdroj === 'novy'}
        zmenyKarty={zmenyKarty?.id === id ? zmenyKarty : null}
        onPoslano={({ jmeno }) => {
          setZprava(`Změny jsou odeslané. ${jmeno} je uvidí na tabletu.`);
          setZmenyKarty(null);
          setOdeslano(id);
          jdi(zdroj === 'novy' ? `#/kod/${id}` : '#/');
        }}
      />
    );
  } else if (stranka === 'leky' && id) {
    obsah = <Leky key={id} id={id} />;
  } else if (stranka === 'prehled') {
    obsah = <Prehled />;
  } else if (stranka === 'historie' && id) {
    obsah = <Historie key={id} id={id} />;
  } else if (stranka === 'archiv') {
    obsah = <Archiv />;
  } else if (stranka === 'udaj' && id) {
    obsah = (
      <NovyUdaj
        id={id}
        onHotovo={(r) => {
          const zmena = r.prepocet?.vysledek && r.prepocet.vysledek !== 'beze_zmeny';
          setZprava(`Údaj ${r.id} uložen. ${zmena ? 'Plán se změnil a čeká na odeslání pacientovi.' : 'Plán se nezměnil.'}`);
          jdi(zmena ? `#/nahled/${id}` : '#/');
        }}
      />
    );
  } else {
    obsah = <Pacienti zprava={zprava} odeslano={odeslano} />;
  }

  const vArchivu = stranka === 'archiv';
  const vPrehledu = stranka === 'prehled';
  return (
    <div className="s-app">
      <header className="s-header">
        <a href="/sestra#/" aria-label="planno – seznam pacientů">
          <img src="/logo/planno.svg" alt="planno" height="30" />
        </a>
        <span className="s-role">Sestra</span>
        <nav className="s-nav" aria-label="Sekce">
          <a href="#/" aria-current={!vArchivu && !vPrehledu ? 'page' : undefined}>
            Pacienti
          </a>
          <a href="#/prehled" aria-current={vPrehledu ? 'page' : undefined}>
            Přehled
          </a>
          <a href="#/archiv" aria-current={vArchivu ? 'page' : undefined}>
            Archiv
          </a>
        </nav>
        <Jmeno />
      </header>
      <main className="s-main">{obsah}</main>
      {/* „Je mi špatně“ přes celou obrazovku, na každé stránce sestry */}
      <Poplach />
    </div>
  );
}
