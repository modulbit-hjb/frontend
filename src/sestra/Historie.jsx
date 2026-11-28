// Historie změn pacienta (#/historie/{id}): auditní stopa z GET /api/audit?pacient={id}.
// Kdo co kdy udělal, od nejnovějšího. U opravy věty text před a po.
// `cas` je skutečný čas zápisu (ne simulovaný). Obnovuje se sama po události z backendu
// (Poplach.jsx pošle „planno-zmena“ při každé SSE události z /api/udalosti).
import { useCallback, useEffect, useRef, useState } from 'react';
import { audit, seznamPacientu } from './api.js';
import { kratce } from '../cas.js';
import Nacitani, { Hodiny } from './Nacitani.jsx';

const TZ = 'Europe/Prague';
const den = new Intl.DateTimeFormat('cs-CZ', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' });
const hodiny = new Intl.DateTimeFormat('cs-CZ', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const klicDne = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

const DRUH_UDAJE = { ordinace: 'ordinace', udalost: 'událost', historie: 'nový stav události' };
const TYP_UPOZORNENI = { je_mi_zle: '„Je mi špatně“', zavolat_sestru: '„Zavolat sestru“', nerozumi: '„Nerozumím“' };

const pocetZmen = (n) => (n === 1 ? '1 změna' : n >= 2 && n <= 4 ? `${n} změny` : `${n} změn`);

/** Akce → skupina (filtr a značka), nadpis a podrobnosti. Značka má vždy slovo, ne jen barvu. */
const AKCE = {
  nahrani_karty: { skupina: 'karta', nadpis: 'Nahraná karta', detail: (d) => `Verze ${d.verze}` },
  novy_udaj: {
    skupina: 'karta',
    nadpis: 'Nový údaj',
    detail: (d) => `${d.id}${DRUH_UDAJE[d.druh] ? `, ${DRUH_UDAJE[d.druh]}` : ''}`,
  },
  zmena_casu: { skupina: 'karta', nadpis: 'Posun času pacienta', detail: (d) => `Na ${kratce(d.sim_cas)}` },
  novy_koncept: {
    skupina: 'plan',
    nadpis: 'Nový návrh plánu',
    // zmen 0 = typicky první plán, „0 změn“ by mátlo
    detail: (d) => `${d.zmen > 0 ? `${pocetZmen(d.zmen)} oproti odeslanému plánu · ` : ''}čas pacienta ${kratce(d.sim_cas)}`,
  },
  uprava_vety: { skupina: 'plan', nadpis: 'Oprava textu věty' },
  schvaleni: { skupina: 'plan', nadpis: 'Plán schválen a odeslán pacientovi' },
  archivace: { skupina: 'pacient', nadpis: 'Archivace' },
  obnoveni: { skupina: 'pacient', nadpis: 'Obnoveno z archivu' },
  parovaci_kod: { skupina: 'tablet', nadpis: 'Kód pro tablet', detail: (d) => `Platí do ${kratce(d.plati_do)}` },
  sparovani: { skupina: 'tablet', nadpis: 'Tablet spárován' },
  zruseni_parovani: {
    skupina: 'tablet',
    nadpis: 'Tablet odpojen',
    detail: (d) => (d.session > 1 ? `Odpojeno tabletů: ${d.session}` : null),
  },
  nove_upozorneni: { skupina: 'upozorneni', nadpis: 'Pacient hlásí', detail: (d) => TYP_UPOZORNENI[d.typ] ?? d.typ },
  prijeti_upozorneni: { skupina: 'upozorneni', nadpis: 'Sestra jde k pacientovi' },
  vyrizeni_upozorneni: { skupina: 'upozorneni', nadpis: 'Upozornění vyřízeno' },
  odvolani_upozorneni: {
    skupina: 'upozorneni',
    nadpis: 'Pacient upozornění odvolal',
    detail: (d) => TYP_UPOZORNENI[d.typ] ?? null,
  },
  vzato_lek: { skupina: 'leky', nadpis: 'Lék vzat', detail: (d) => `Ordinace ${d.ordinace} · den ${d.den}` },
  vzato_lek_zruseno: { skupina: 'leky', nadpis: 'Zrušeno „lék vzat“', detail: (d) => `Ordinace ${d.ordinace} · den ${d.den}` },
};

const SKUPINY = [
  { klic: '', text: 'Vše' },
  { klic: 'plan', text: 'Plán a schválení', tone: 'ok' },
  { klic: 'karta', text: 'Karta a údaje', tone: 'neutral' },
  { klic: 'upozorneni', text: 'Upozornění', tone: 'chyba' },
  { klic: 'leky', text: 'Léky', tone: 'neutral' },
  { klic: 'tablet', text: 'Tablet', tone: 'neutral' },
  { klic: 'pacient', text: 'Archiv', tone: 'neutral' },
];
const SKUPINA = Object.fromEntries(SKUPINY.map((s) => [s.klic, s]));
const akceSkupiny = (klic) => Object.keys(AKCE).filter((a) => AKCE[a].skupina === klic);

/** Kdo to udělal, lidsky. „pacient“ = z tabletu, null = nikdo nevyplnil (nahrání karty, spárování). */
function Kdo({ kdo }) {
  if (kdo === 'pacient') return <span>pacient na tabletu</span>;
  if (!kdo) return <span className="s-pozn">neuvedeno</span>;
  return <strong>{kdo}</strong>;
}

function Zaznam({ z }) {
  const a = AKCE[z.akce] ?? { skupina: '', nadpis: z.akce };
  const d = z.data ?? {};
  const detail = a.detail?.(d);
  const skupina = SKUPINA[a.skupina];
  return (
    <li className={`s-historie-zaznam s-historie-${a.skupina || 'jine'}`}>
      <time dateTime={z.cas} className="s-historie-cas">
        {hodiny.format(new Date(z.cas))}
      </time>
      <div className="s-historie-telo">
        <div className="s-historie-radek">
          <strong className="s-historie-nadpis">{a.nadpis}</strong>
          {skupina?.tone && <span className={`s-stitek ${skupina.tone}`}>{skupina.text}</span>}
        </div>
        {detail && <p className="s-historie-detail">{detail}</p>}
        {z.akce === 'uprava_vety' && (
          <div className="s-historie-veta">
            <p>
              <span className="s-historie-popisek">Před</span> <del>{d.pred}</del>
            </p>
            <p>
              <span className="s-historie-popisek">Po</span> <ins>{d.po}</ins>
            </p>
          </div>
        )}
        <p className="s-historie-kdo">
          <Kdo kdo={z.kdo} />
        </p>
      </div>
    </li>
  );
}

/** Záznamy po dnech (pražský čas): [{ klic, nadpis, zaznamy }] */
function poDnech(zaznamy) {
  const dny = [];
  for (const z of zaznamy) {
    const d = new Date(z.cas);
    const klic = klicDne.format(d);
    if (dny.at(-1)?.klic !== klic) dny.push({ klic, nadpis: den.format(d), zaznamy: [] });
    dny.at(-1).zaznamy.push(z);
  }
  return dny;
}

const LIMIT = 50;

export default function Historie({ id }) {
  const [pacient, setPacient] = useState(null);
  const [filtr, setFiltr] = useState('');
  const [zaznamy, setZaznamy] = useState(null);
  // `pred` pro starší záznamy: undefined = první stránka ještě nepřišla, null = starší už nejsou
  const [dalsi, setDalsi] = useState(undefined);
  const [chyba, setChyba] = useState(null);
  const [nacitamStarsi, setNacitamStarsi] = useState(false);
  const generace = useRef(0); // po změně filtru se odpovědi na starý filtr zahodí

  const akceKlic = filtr ? akceSkupiny(filtr).join(',') : '';

  // Nejnovější stránka. Po události z backendu se nové záznamy přidají nahoru a už načtené
  // starší zůstanou (stránkování podle id, takže se nic nezdvojí).
  const nactiNovejsi = useCallback(() => {
    const g = generace.current;
    audit({ pacient: id, akce: akceKlic || undefined, limit: LIMIT })
      .then((r) => {
        if (g !== generace.current) return;
        setChyba(null);
        setDalsi((d) => (d === undefined ? r.dalsi : d));
        setZaznamy((pred) => {
          if (!pred) return r.zaznamy;
          const nejnovejsi = pred[0]?.id ?? 0;
          return [...r.zaznamy.filter((z) => z.id > nejnovejsi), ...pred];
        });
      })
      .catch((e) => g === generace.current && setChyba(e));
  }, [id, akceKlic]);

  useEffect(() => {
    generace.current += 1;
    setZaznamy(null);
    setDalsi(undefined);
    setChyba(null);
    nactiNovejsi();
    window.addEventListener('planno-zmena', nactiNovejsi);
    return () => window.removeEventListener('planno-zmena', nactiNovejsi);
  }, [nactiNovejsi]);

  useEffect(() => {
    // I archivovaný pacient má historii → hledat v obou seznamech.
    Promise.all([seznamPacientu(), seznamPacientu({ archiv: true })])
      .then(([a, b]) => setPacient([...a, ...b].find((p) => p.id === id) ?? null))
      .catch(() => {});
  }, [id]);

  async function starsi() {
    const g = generace.current;
    setNacitamStarsi(true);
    try {
      const r = await audit({ pacient: id, akce: akceKlic || undefined, limit: LIMIT, pred: dalsi });
      if (g !== generace.current) return;
      setZaznamy((pred) => [...pred, ...r.zaznamy]);
      setDalsi(r.dalsi);
    } catch (e) {
      if (g === generace.current) setChyba(e);
    } finally {
      setNacitamStarsi(false);
    }
  }

  return (
    <>
      <div className="s-hlava">
        <div>
          <h1>Historie změn</h1>
          {pacient && (
            <p className="s-pozn">
              {pacient.jmeno} · pokoj {pacient.pokoj ?? '–'} · {pacient.karta_id}
              {pacient.archivovan_at && ' · v archivu'}
            </p>
          )}
        </div>
        <a href={pacient?.archivovan_at ? '#/archiv' : '#/'} className="s-btn">
          Zpět na seznam
        </a>
      </div>

      <p className="s-pozn">Kdo co kdy udělal, od nejnovějšího. Časy jsou skutečné, ne simulovaný čas pacienta.</p>

      <div className="s-historie-filtr" role="group" aria-label="Zobrazit">
        {SKUPINY.map((s) => (
          <button
            key={s.klic}
            type="button"
            className={`s-btn s-btn-sm${filtr === s.klic ? ' s-btn-primary' : ''}`}
            aria-pressed={filtr === s.klic}
            onClick={() => setFiltr(s.klic)}
          >
            {s.text}
          </button>
        ))}
      </div>

      {chyba && (
        <div className="s-box chyba" role="alert">
          {chyba.status === 404 && chyba.odBackendu
            ? 'Tohoto pacienta backend nezná.'
            : `Historii se nepodařilo načíst: ${chyba.message}`}
        </div>
      )}

      {!zaznamy && !chyba && <Nacitani text="Načítám historii…" />}
      {zaznamy && !zaznamy.length && (
        <p className="s-prazdno">{filtr ? 'V téhle skupině zatím nic není.' : 'Zatím tu nic není.'}</p>
      )}

      {zaznamy?.length > 0 &&
        poDnech(zaznamy).map((d) => (
          <section key={d.klic} className="s-sekce s-historie-den">
            <h2>{d.nadpis}</h2>
            <ol className="s-historie">
              {d.zaznamy.map((z) => (
                <Zaznam key={z.id} z={z} />
              ))}
            </ol>
          </section>
        ))}

      {zaznamy?.length > 0 && dalsi != null && (
        <div>
          <button type="button" className="s-btn" onClick={starsi} disabled={nacitamStarsi}>
            {nacitamStarsi ? <><Hodiny /> Načítám…</> : 'Načíst starší'}
          </button>
        </div>
      )}
    </>
  );
}
