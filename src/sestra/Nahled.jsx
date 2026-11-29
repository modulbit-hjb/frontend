// Náhled změn před odesláním pacientovi (#/nahled/{id}).
// Sestra uloží změny (karta, nový údaj, posun času) → backend připraví koncept plánu →
// tady ho uvidí: „Co se změnilo“ přesně tak, jak to pacient uvidí, porovnání se současným
// plánem a celý nový plán (text věty jde opravit). Pacient ho uvidí až po „Poslat pacientovi“
// (POST /api/plany/{id}/schvalit). Do té doby tablet ukazuje „Váš plán se mění, zeptejte se sestry“.
import { useCallback, useEffect, useState } from 'react';
import { nacistZdroj, plany, schvalit, seznamPacientu, upravitDetskouVetu, upravitVetu } from './api.js';
import { ProfilDitete } from './Dite.jsx';
import { StavNis } from './Nis.jsx';
import { OBLASTI } from '../plan.js';
import { t } from '../i18n/index.js';
import { kratce } from '../cas.js';
import Nacitani, { Hodiny } from './Nacitani.jsx';

/** Stav věty slovy (barva nikdy nenese význam sama). */
const STAV = {
  ano: { text: 'Smí', tone: 'ok' },
  ne: { text: 'Nesmí', tone: 'chyba' },
  nevime: { text: 'Zatím nevíme', tone: 'pozor' },
  zeptat_se: { text: 'Zeptat se sestry', tone: 'pozor' },
};

const bezZmen = (vety = []) => vety.filter((v) => v.oblast !== 'zmena');

/** Porovnání konceptu se schváleným plánem podle `klic` (stejný napříč plány). */
function porovnej(koncept, schvaleny) {
  const stare = new Map(bezZmen(schvaleny?.vety).map((v) => [v.klic, v]));
  const nove = bezZmen(koncept?.vety);
  const klice = new Set(nove.map((v) => v.klic));
  return {
    pridane: nove.filter((v) => !stare.has(v.klic)),
    zmenene: nove.filter((v) => stare.has(v.klic) && stare.get(v.klic).text !== v.text).map((v) => ({ v, puvodni: stare.get(v.klic) })),
    zmizi: [...stare.values()].filter((v) => !klice.has(v.klic)),
  };
}

/** Stav dětského textu slovy (detsky_stav z backendu). */
const DETSKY = {
  ok: { text: 'Pro dítě (AI)', tone: 'dite' },
  upraveno: { text: 'Pro dítě (upraveno)', tone: 'dite' },
  puvodni: { text: 'Dítě uvidí původní text', tone: 'neutral' },
};

/** Dětská verze věty pod originálem: co dítě uvidí, stav a oprava (PATCH text_detsky). */
function DetskaVeta({ veta, onZmena }) {
  const [upravuji, setUpravuji] = useState(false);
  const [text, setText] = useState(veta.text_detsky ?? '');
  const [ukladam, setUkladam] = useState(false);
  const [chyba, setChyba] = useState(null);
  const stav = DETSKY[veta.detsky_stav];

  async function ulozit(novy) {
    setUkladam(true);
    setChyba(null);
    try {
      await upravitDetskouVetu(veta.id, novy);
      setUpravuji(false);
      onZmena();
    } catch (e) {
      setChyba(e.status === 409 ? 'Plán se mezitím změnil. Načtěte náhled znovu.' : e.message);
    } finally {
      setUkladam(false);
    }
  }

  if (!veta.detsky_stav) {
    return (
      <div className="s-detska ceka" role="status">
        <Hodiny /> Připravuji text pro dítě…
      </div>
    );
  }
  return (
    <div className="s-detska">
      <span className={`s-stitek ${stav?.tone ?? 'neutral'}`}>{stav?.text ?? veta.detsky_stav}</span>
      {upravuji ? (
        <div className="s-nahled-uprava">
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Text věty pro dítě" />
          {chyba && <p className="s-cas-chyba">{chyba}</p>}
          <div className="s-nahled-tlacitka">
            <button type="button" className="s-btn s-btn-sm s-btn-primary" onClick={() => ulozit(text.trim())} disabled={ukladam || !text.trim()}>
              {ukladam ? <><Hodiny /> Ukládám…</> : 'Uložit text pro dítě'}
            </button>
            {veta.text_detsky && (
              <button type="button" className="s-btn s-btn-sm" onClick={() => ulozit('')} disabled={ukladam}>
                Ukázat dítěti původní text
              </button>
            )}
            <button type="button" className="s-btn s-btn-sm" onClick={() => setUpravuji(false)}>
              Zrušit
            </button>
          </div>
          <p className="s-pozn">Tykejte, krátce. Nepřidávejte čas, dávku ani nic, co není v původní větě.</p>
        </div>
      ) : (
        <>
          <p>{veta.text_detsky ?? <span className="s-pozn">{veta.text}</span>}</p>
          <button
            type="button"
            className="s-btn s-btn-text s-nahled-upravit"
            onClick={() => {
              setText(veta.text_detsky ?? veta.text);
              setUpravuji(true);
            }}
          >
            Upravit text pro dítě
          </button>
        </>
      )}
    </div>
  );
}

// --- „Odkud to je“: údaj z karty, ze kterého věta vychází --------------------------

/** Popisky polí karty. Co tu není, ukáže se pod názvem pole z karty. */
const POLE = {
  typ: 'Typ', kod: 'Kód', nazev: 'Název', detail: 'Detail', duvod: 'Důvod', stav: 'Stav', cas_vysetreni: 'Potvrzený čas',
  platnost_od: 'Platí od', platnost_do: 'Platí do', znamo_od: 'Nemocnice ví od', sdeleni: 'Sdělení pacientovi',
  uvolneno_od: 'Uvolněno pacientovi od', ordinoval: 'Ordinoval', zaver_lekare: 'Závěr lékaře', odber: 'Odběr',
  vyhodnoceno_lekarem: 'Vyhodnoceno lékařem', umisteni: 'Umístění', zavedeno: 'Zavedeno', odstraneno: 'Odstraněno',
  sdeleno_pacientovi: 'Řečeno pacientovi', nesdeleno_pacientovi: 'Pacientovi neříkat', zadal: 'Zadal(a)',
};
const jeCas = (h) => typeof h === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(h);
const hodnota = (h) => (h === null || h === '' ? '–' : jeCas(h) ? kratce(h) : String(h));

/** Jeden údaj z karty (GET /api/pacienti/{id}/zdroje/{zdroj}): pole po řádcích, průběh události po krocích. */
function Udaj({ udaj }) {
  const jednoduche = Object.entries(udaj).filter(([k, h]) => k !== 'id' && (h === null || typeof h !== 'object'));
  const slozite = Object.entries(udaj).filter(([k, h]) => k !== 'historie' && h !== null && typeof h === 'object');
  return (
    <div className="s-zdroj-udaj">
      <strong className="s-zdroj-id">{udaj.id}</strong>
      <dl>
        {jednoduche.map(([k, h]) => (
          <div key={k}>
            <dt>{POLE[k] ?? k.replaceAll('_', ' ')}</dt>
            <dd>{hodnota(h)}</dd>
          </div>
        ))}
      </dl>
      {Array.isArray(udaj.historie) && udaj.historie.length > 0 && (
        <>
          <p className="s-zdroj-nadpis">Průběh</p>
          <ol className="s-zdroj-historie">
            {udaj.historie.map((h, i) => (
              <li key={i}>
                <span className="s-pozn">{hodnota(h.cas)}</span> <strong>{h.stav}</strong>
                {h.zapis && ` · ${h.zapis}`}
                {h.cas_vysetreni && ` · potvrzený čas ${kratce(h.cas_vysetreni)}`}
              </li>
            ))}
          </ol>
        </>
      )}
      {slozite.length > 0 && (
        <details>
          <summary>Další údaje ({slozite.map(([k]) => POLE[k] ?? k).join(', ')})</summary>
          <pre>{JSON.stringify(Object.fromEntries(slozite), null, 2)}</pre>
        </details>
      )}
    </div>
  );
}

/** Tlačítko „Odkud to je (O01)“ a pod ním údaje z karty. Načte se až po kliknutí. */
function Zdroje({ pacientId, zdroje }) {
  const [udaje, setUdaje] = useState(null); // null = zavřené
  const [nacitam, setNacitam] = useState(false);
  const [chyba, setChyba] = useState(null);
  if (!zdroje?.length) return null;

  async function prepnout() {
    if (udaje || chyba) {
      setUdaje(null);
      setChyba(null);
      return;
    }
    setNacitam(true);
    try {
      setUdaje(await Promise.all(zdroje.map((z) => nacistZdroj(pacientId, z))));
    } catch (e) {
      setChyba(e.message);
    } finally {
      setNacitam(false);
    }
  }

  const otevreno = Boolean(udaje || chyba);
  return (
    <>
      <button type="button" className="s-btn s-btn-text s-zdroj-btn" aria-expanded={otevreno} onClick={prepnout} disabled={nacitam}>
        {nacitam ? <><Hodiny /> Načítám…</> : `${otevreno ? 'Skrýt' : 'Odkud to je'} (${zdroje.join(', ')})`}
      </button>
      {chyba && <p className="s-cas-chyba s-zdroj">Údaj z karty se nepodařilo načíst: {chyba}</p>}
      {udaje && (
        <div className="s-zdroj">
          {udaje.map((u, i) => (
            <Udaj key={u.id ?? i} udaj={u} />
          ))}
        </div>
      )}
    </>
  );
}

/** Jak pacient na větu reagoval (ze schváleného plánu, páruje se podle `klic`). Slovo i barva. */
function ReakcePacienta({ reakce }) {
  if (!reakce) return null;
  if (reakce.reakce === 'rozumim') return <span className="s-stitek ok s-reakce">Pacient rozumí</span>;
  if (reakce.reakce === 'nerozumim' || reakce.nerozumim > 0) {
    return <span className="s-stitek pozor s-reakce">Pacient nerozumí{reakce.nerozumim > 1 ? ` (${reakce.nerozumim}×)` : ''}</span>;
  }
  return null;
}

const tridaReakce = (r) => (r?.reakce === 'rozumim' ? 'rozumi' : r?.reakce === 'nerozumim' ? 'nerozumi' : '');

/**
 * Věta plánu: text, stav slovy, „Odkud to je“, reakce pacienta a oprava textu (PATCH /api/vety/{id}).
 * U dítěte i dětský text. jenCteni = schválený plán (opravit nejde, jen se podívat).
 */
function Veta({ veta, onZmena, dite = false, pacientId, reakce = null, jenCteni = false }) {
  const [upravuji, setUpravuji] = useState(false);
  const [text, setText] = useState(veta.text);
  const [ukladam, setUkladam] = useState(false);
  const [chyba, setChyba] = useState(null);
  const stav = STAV[veta.stav];

  async function ulozit() {
    setUkladam(true);
    setChyba(null);
    try {
      await upravitVetu(veta.id, text.trim());
      setUpravuji(false);
      onZmena();
    } catch (e) {
      setChyba(e.status === 409 ? 'Plán se mezitím změnil. Načtěte náhled znovu.' : e.message);
    } finally {
      setUkladam(false);
    }
  }

  return (
    <li className={`s-nahled-veta ${tridaReakce(reakce)}`}>
      {stav && <span className={`s-stitek ${stav.tone}`}>{stav.text}</span>}
      {upravuji ? (
        <div className="s-nahled-uprava">
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Text věty pro pacienta" />
          {chyba && <p className="s-cas-chyba">{chyba}</p>}
          <div className="s-nahled-tlacitka">
            <button type="button" className="s-btn s-btn-sm s-btn-primary" onClick={ulozit} disabled={ukladam || !text.trim() || text === veta.text}>
              {ukladam ? <><Hodiny /> Ukládám…</> : 'Uložit text'}
            </button>
            <button
              type="button"
              className="s-btn s-btn-sm"
              onClick={() => {
                setText(veta.text);
                setUpravuji(false);
              }}
            >
              Zrušit
            </button>
          </div>
          <p className="s-pozn">Zdroj zůstane ({veta.zdroje.join(', ')}). Když z textu smažete čas, pacient ho neuvidí ani jinde.</p>
        </div>
      ) : (
        <>
          <p>{veta.text}</p>
          {!jenCteni && (
            <button type="button" className="s-btn s-btn-text s-nahled-upravit" onClick={() => setUpravuji(true)}>
              Upravit text
            </button>
          )}
        </>
      )}
      <div className="s-nahled-meta">
        <ReakcePacienta reakce={reakce} />
        <Zdroje pacientId={pacientId} zdroje={veta.zdroje} />
      </div>
      {dite && !jenCteni && <DetskaVeta key={`${veta.detsky_stav}-${veta.text_detsky}`} veta={veta} onZmena={onZmena} />}
    </li>
  );
}

/** Co sestra změnila v kartě (rozdilKarty.js), po skupinách: „Věk: 44 → 50“. */
function ZmenyKarty({ zmeny, verze }) {
  const skupiny = [...new Set(zmeny.map((z) => z.skupina))];
  return (
    <section className="s-sekce">
      <h2>
        Změny v kartě <span className="s-pocet">{zmeny.length}</span>
      </h2>
      <p className="s-pozn">Uloženo jako verze karty {verze}. Předchozí verze zůstává.</p>
      {skupiny.map((sk) => (
        <div key={sk} className="s-nahled-oblast">
          <h3>{sk}</h3>
          <ul className="s-nahled-karta">
            {zmeny
              .filter((z) => z.skupina === sk)
              .map((z, i) => (
                <li key={i}>
                  <span className="s-nahled-co">{z.co}</span>
                  <span className="s-nahled-hodnoty">
                    {z.z !== undefined && <del>{z.z}</del>}
                    {z.z !== undefined && z.na !== undefined && <span aria-hidden="true"> → </span>}
                    {z.na !== undefined && <strong>{z.na}</strong>}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/**
 * @param id       pacient
 * @param novy     právě přidaný pacient (po odeslání → kód pro tablet)
 * @param zmenyKarty { verze, zmeny } co sestra právě v kartě změnila (jen po úpravě, jinak null)
 * @param onPoslano ({ jmeno }) po odeslání pacientovi
 */
export default function Nahled({ id, novy = false, zmenyKarty = null, onPoslano }) {
  const [data, setData] = useState(null); // { koncept, schvaleny }
  const [pacient, setPacient] = useState(null);
  const [chyba, setChyba] = useState(null);
  const [posilam, setPosilam] = useState(false);
  const [chybaOdeslani, setChybaOdeslani] = useState(null);

  const nacti = useCallback(
    () =>
      plany(id)
        .then((d) => {
          setData(d);
          setChyba(null);
        })
        .catch(setChyba),
    [id],
  );
  useEffect(() => {
    nacti();
    seznamPacientu()
      .then((p) => setPacient(p.find((x) => x.id === id) ?? null))
      .catch(() => {});
    // Plán se může přepočítat i odjinud (nový údaj, posun času) → načíst znovu.
    window.addEventListener('planno-zmena', nacti);
    return () => window.removeEventListener('planno-zmena', nacti);
  }, [id, nacti]);

  // Dětské texty se připravují na pozadí; backend pošle událost, pro jistotu i dotaz každé 3 s.
  const ceka = data?.dite?.je && data.koncept?.vety.some((v) => !v.detsky_stav);
  useEffect(() => {
    if (!ceka) return undefined;
    const casovac = setInterval(nacti, 3000);
    return () => clearInterval(casovac);
  }, [ceka, nacti]);

  async function poslat() {
    setPosilam(true);
    setChybaOdeslani(null);
    try {
      await schvalit(data.koncept.id);
      onPoslano({ jmeno: pacient?.jmeno ?? 'Pacient' });
    } catch (e) {
      setChybaOdeslani(e.status === 409 ? 'Plán se mezitím změnil. Zkontrolujte náhled znovu.' : `Nepodařilo se odeslat: ${e.message}`);
      nacti();
    } finally {
      setPosilam(false);
    }
  }

  if (chyba) {
    return (
      <div className="s-box chyba" role="alert">
        Náhled se nepodařilo načíst: {chyba.message} <a href="#/">Zpět na seznam</a>
      </div>
    );
  }
  if (!data) return <Nacitani text="Připravuji náhled…" />;

  const { koncept, schvaleny } = data;
  const dite = data.dite?.je ? data.dite : null;
  const zpet = `#/upravit/${id}`;
  // Reakce pacienta jsou ve větách schváleného plánu (ten pacient vidí); `klic` je stejný napříč plány.
  const reakce = new Map(bezZmen(schvaleny?.vety).map((v) => [v.klic, v]));
  const oblast = (o) => t(`oblast.${o}`);

  /** Celý plán po oblastech. jenCteni = schválený plán (bez oprav). */
  const planPoOblastech = (plan, jenCteni) =>
    OBLASTI.map((o) => {
      const vety = plan.vety.filter((v) => v.oblast === o);
      if (!vety.length) return null;
      return (
        <div key={o} className="s-nahled-oblast">
          <h3>{oblast(o)}</h3>
          <ul>
            {vety.map((v) => (
              <Veta key={v.id} veta={v} onZmena={nacti} dite={Boolean(dite)} pacientId={id} reakce={reakce.get(v.klic)} jenCteni={jenCteni} />
            ))}
          </ul>
        </div>
      );
    });

  const hlava = (
    <div className="s-hlava">
      <div>
        <h1>{koncept ? 'Náhled změn' : 'Plán pacienta'}</h1>
        {pacient && (
          <p className="s-pozn">
            {pacient.jmeno} · pokoj {pacient.pokoj ?? '–'} · čas pacienta {kratce(pacient.sim_cas)}
          </p>
        )}
        <StavNis id={id} />
      </div>
      <a href="#/" className="s-btn">
        Zpět na seznam
      </a>
    </div>
  );

  const kartaSekce = zmenyKarty && (zmenyKarty.zmeny.length ? <ZmenyKarty zmeny={zmenyKarty.zmeny} verze={zmenyKarty.verze} /> : null);
  const zmenaJmena = zmenyKarty?.zmeny.some((z) => z.skupina === 'Pacient' && z.co === 'Jméno a příjmení');

  if (!koncept) {
    return (
      <>
        {hlava}
        {zmenyKarty ? (
          <div className="s-box ok" role="status">
            {zmenyKarty.zmeny.length ? (
              <>
                <strong>Změny v kartě jsou uložené.</strong> Plán pacienta se jimi nemění, takže pacientovi není co posílat.
                {zmenaJmena && ' Nové jméno se na tabletu ukáže hned.'}
              </>
            ) : (
              <>Uloženo, ale v kartě se nic nezměnilo.</>
            )}
          </div>
        ) : (
          <div className="s-box ok" role="status">
            Žádné změny nečekají na odeslání. Pacient na tabletu vidí aktuální plán.
          </div>
        )}
        {kartaSekce}
        {schvaleny && (
          <section className="s-sekce">
            <h2>Plán, který pacient teď vidí</h2>
            <p className="s-pozn">
              Schváleno {kratce(schvaleny.schvaleno_at)}
              {schvaleny.schvalil ? ` (${schvaleny.schvalil})` : ''}. U věty vidíte, jestli jí pacient rozumí, a odkud v kartě je.
            </p>
            {planPoOblastech(schvaleny, true)}
          </section>
        )}
        <div className="s-nahled-tlacitka">
          <a href={zpet} className="s-btn">
            {zmenyKarty ? 'Upravit znovu' : 'Upravit kartu'}
          </a>
          <a href="#/" className="s-btn s-btn-primary">
            Hotovo
          </a>
        </div>
      </>
    );
  }

  const zmenyProPacienta = koncept.vety.filter((v) => v.oblast === 'zmena');
  // U dítěte se schvaluje i dětský text: dokud se některý připravuje, odeslat nejde.
  const pripravuji = dite ? koncept.vety.filter((v) => !v.detsky_stav).length : 0;
  const { pridane, zmenene, zmizi } = porovnej(koncept, schvaleny);
  const pocet = pridane.length + zmenene.length + zmizi.length;

  return (
    <>
      {hlava}

      <div className="s-box pozor" role="status">
        <strong>Pacient tyto změny zatím nevidí.</strong> Zkontrolujte je a pošlete mu je tlačítkem dole. Do té doby
        tablet ukazuje „Váš plán se mění, zeptejte se sestry“.
      </div>

      {kartaSekce}

      {dite && (
        <>
          <ProfilDitete key={JSON.stringify(dite)} id={id} dite={dite} onUlozeno={nacti} sbalene />
          <div className="s-box info" role="status">
            <strong>Pacient je dítě.</strong> U každé věty vidíte originál a pod ním text pro dítě. Schvalujete obojí najednou.
            Kde AI text nepřipravila nebo neprošel kontrolou pravidel, dítě uvidí původní text.
            {!data.ai && ' AI pro dětské texty teď není zapnutá (na serveru chybí klíč OpenRouter), texty pro dítě můžete napsat ručně.'}
          </div>
        </>
      )}

      <section className="s-sekce">
        <h2>Co pacient uvidí jako „Co se změnilo“</h2>
        {zmenyProPacienta.length ? (
          <ul className="s-nahled-zmeny">
            {zmenyProPacienta.map((v) => (
              <Veta key={v.id} veta={v} onZmena={nacti} dite={Boolean(dite)} pacientId={id} />
            ))}
          </ul>
        ) : (
          <p className="s-pozn">{schvaleny ? 'Žádná věta o změnách.' : 'První plán pacienta – zatím nemá s čím porovnávat.'}</p>
        )}
      </section>

      {schvaleny && (
        <section className="s-sekce">
          <h2>
            Porovnání se současným plánem <span className="s-pocet">{pocet}</span>
          </h2>
          {!pocet && <p className="s-pozn">Věty jsou stejné jako v plánu, který pacient vidí teď.</p>}
          <ul className="s-nahled-rozdil">
            {pridane.map((v) => (
              <li key={v.klic} className="pridano">
                <span className="s-stitek ok">Nové</span>
                <small>{oblast(v.oblast)}</small>
                <p>{v.text}</p>
              </li>
            ))}
            {zmenene.map(({ v, puvodni }) => (
              <li key={v.klic} className="zmeneno">
                <span className="s-stitek pozor">Změněno</span>
                <small>{oblast(v.oblast)}</small>
                <p>
                  <del>{puvodni.text}</del>
                </p>
                <p>{v.text}</p>
              </li>
            ))}
            {zmizi.map((v) => (
              <li key={v.klic} className="zmizi">
                <span className="s-stitek neutral">Zmizí</span>
                <small>{oblast(v.oblast)}</small>
                <p>
                  <del>{v.text}</del>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="s-sekce s-nahled-cely" open={!schvaleny || Boolean(dite)}>
        <summary>
          <h2>Celý nový plán, jak ho pacient uvidí</h2>
        </summary>
        {planPoOblastech(koncept, false)}
      </details>

      <div className="s-ulozit">
        <span className="s-pozn">
          {chybaOdeslani ? (
            <span className="s-cas-chyba">{chybaOdeslani}</span>
          ) : pripravuji ? (
            `Připravuji texty pro dítě (zbývá ${pripravuji}). Odeslat půjde, až budou hotové.`
          ) : (
            'Pacient uvidí změny až po odeslání.'
          )}
        </span>
        <div className="s-nahled-tlacitka">
          <a href={zpet} className="s-btn">
            Zpět k úpravám
          </a>
          <button type="button" className="s-btn s-btn-primary" onClick={poslat} disabled={posilam || pripravuji > 0}>
            {posilam ? <><Hodiny /> Posílám…</> : novy ? 'Poslat pacientovi a vytvořit kód' : 'Poslat pacientovi'}
          </button>
        </div>
      </div>
    </>
  );
}
