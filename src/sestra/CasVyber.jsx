// Výběr data a času pro sestru – místo systémového <input type="datetime-local">.
// Tlačítko s čitelným časem → okénko: rychlé volby, kalendář na měsíc, hodiny a minuty.
// Hodnota je ISO s pražským posunem („2026-11-28T13:00:00+01:00“), stejně jako v kartě.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { doInputu, zInputu } from '../cas.js';

/** „Teď“ pacienta (simulovaný čas) – pro rychlou volbu „Teď pacienta“. */
export const CasPacientaContext = createContext(null);

const DNY = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const HODINY = Array.from({ length: 24 }, (_, h) => h);
/** Minuty po 5; když má položka v kartě jinou minutu (např. 9:47), přidá se, ať jde vidět. */
const minuty = (aktualni) => [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), aktualni])].sort((a, b) => a - b);
const RADEK = 36; // výška řádku v kole (px), musí sedět s .cv-kolo-polozka v sestra.css
const popis = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// Práce s místním řetězcem „YYYY-MM-DDTHH:mm“ (pražský čas, bez posunu).
const rozloz = (s) => {
  const [d, t = '00:00'] = s.split('T');
  const [r, m, den] = d.split('-').map(Number);
  const [h, min] = t.split(':').map(Number);
  return { r, m, den, h, min };
};
const slozit = ({ r, m, den, h, min }) => `${r}-${String(m).padStart(2, '0')}-${String(den).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
const posun = (s, { dni = 0, hodin = 0 }) => {
  const x = rozloz(s);
  const d = new Date(Date.UTC(x.r, x.m - 1, x.den + dni, x.h + hodin, x.min));
  return slozit({ r: d.getUTCFullYear(), m: d.getUTCMonth() + 1, den: d.getUTCDate(), h: d.getUTCHours(), min: d.getUTCMinutes() });
};

/**
 * Rolovací kolo (hodiny nebo minuty): swipe prstem nebo tažení myší nahoru/dolů (s doběhem),
 * kolečko myši, šipky. Vybraná hodnota je ta uprostřed. Kliknutí na hodnotu ji vybere.
 */
function Kolo({ label, hodnoty, value, onChange, format = String }) {
  const ref = useRef(null);
  const konec = useRef(null);
  const prvni = useRef(true);
  const index = Math.max(0, hodnoty.indexOf(value));
  const [stred, setStred] = useState(index);
  const tah = useRef(null); // probíhající tažení myší: { y, top, posl, t, v, posunuto }
  const omez = (i) => Math.min(hodnoty.length - 1, Math.max(0, i));

  // Hodnota se změnila zvenku (kalendář, rychlá volba) nebo při otevření → dojet na ni.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (Math.round(el.scrollTop / RADEK) !== index) el.scrollTo({ top: index * RADEK, behavior: prvni.current ? 'auto' : 'smooth' });
    setStred(index);
    prvni.current = false;
  }, [index]);
  useEffect(() => () => clearTimeout(konec.current), []);

  // Po doběhnutí rolování (snap) vybrat hodnotu uprostřed.
  function onScroll() {
    const i = omez(Math.round(ref.current.scrollTop / RADEK));
    setStred(i);
    clearTimeout(konec.current);
    konec.current = setTimeout(() => !tah.current && hodnoty[i] !== value && onChange(hodnoty[i]), 120);
  }

  // Swipe: prst roluje nativně (overflow + snap). Myš a pero táhneme sami: během tažení bez snapu,
  // po puštění doběh podle rychlosti a dojetí na nejbližší řádek.
  function onPointerDown(e) {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    tah.current = { y: e.clientY, top: ref.current.scrollTop, posl: e.clientY, t: e.timeStamp, v: 0, posunuto: false, id: e.pointerId };
  }
  function onPointerMove(e) {
    const d = tah.current;
    if (!d) return;
    if (!d.posunuto && Math.abs(e.clientY - d.y) > 4) {
      // Až teď je to tažení (ne kliknutí): chytit ukazatel, i když vyjede z kola.
      d.posunuto = true;
      ref.current.setPointerCapture(d.id);
      ref.current.classList.add('tazeno');
    }
    if (!d.posunuto) return;
    d.v = (d.posl - e.clientY) / Math.max(1, e.timeStamp - d.t); // px/ms, + = dolů v seznamu
    d.posl = e.clientY;
    d.t = e.timeStamp;
    ref.current.scrollTop = d.top + d.y - e.clientY;
  }
  function onPointerUp(e) {
    const d = tah.current;
    tah.current = null;
    if (!d?.posunuto) return;
    const el = ref.current;
    el.classList.remove('tazeno');
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    const v = e.timeStamp - d.t > 80 ? 0 : d.v; // chvíli držel na místě → bez doběhu
    const cil = omez(Math.round((el.scrollTop + v * 220) / RADEK));
    if (Math.abs(el.scrollTop - cil * RADEK) < 1) {
      if (hodnoty[cil] !== value) onChange(hodnoty[cil]);
    } else el.scrollTo({ top: cil * RADEK, behavior: 'smooth' }); // onChange po doběhnutí v onScroll
  }

  function onKeyDown(e) {
    const o = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key];
    if (!o) return;
    e.preventDefault();
    onChange(hodnoty[Math.min(hodnoty.length - 1, Math.max(0, index + o))]);
  }

  return (
    <div
      ref={ref}
      className="cv-kolo"
      role="listbox"
      aria-label={label}
      tabIndex={0}
      onScroll={onScroll}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {hodnoty.map((h, i) => (
        <div
          key={h}
          role="option"
          aria-selected={i === index}
          className={`cv-kolo-polozka ${i === stred ? 'stred' : Math.abs(i - stred) === 1 ? 'vedle' : ''}`}
          onClick={() => onChange(h)}
        >
          {format(h)}
        </div>
      ))}
    </div>
  );
}

/**
 * @param value     ISO; null = „zatím nevíme“ (v kartě null = neznámé); undefined = nevyplněno
 * @param onChange  (iso | null | undefined) => void; null = zvoleno „Zatím nevíme“, undefined = smazáno křížkem
 * @param prazdne   jde hodnotu smazat (nepovinné pole)
 * @param nevime    jde zvolit „Zatím nevíme“ (výchozí: u nepovinného pole ano)
 */
export default function CasVyber({ id, value, onChange, prazdne = true, nevime = prazdne }) {
  const tedPacienta = useContext(CasPacientaContext);
  const [open, setOpen] = useState(false);
  const [nahoru, setNahoru] = useState(false); // málo místa pod polem → okénko nad ním
  const [vpravo, setVpravo] = useState(false); // málo místa vpravo → okénko zarovnané k pravému okraji pole
  const obal = useRef(null);
  const mistni = doInputu(value); // „2026-11-28T13:00“ nebo ''
  const vychozi = mistni || doInputu(tedPacienta) || doInputu(new Date().toISOString());
  const [mesic, setMesic] = useState(() => rozloz(vychozi)); // zobrazený měsíc v kalendáři

  useEffect(() => {
    if (!open) return undefined;
    setMesic(rozloz(vychozi));
    const r = obal.current?.getBoundingClientRect();
    setNahoru(Boolean(r) && window.innerHeight - r.bottom < 470 && r.top > 470);
    setVpravo(Boolean(r) && r.left + 600 > document.documentElement.clientWidth);
    const venku = (e) => !obal.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', venku);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', venku);
      document.removeEventListener('keydown', esc);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const nastav = (s) => onChange(zInputu(s));
  const jeNevime = nevime && value === null; // čas zatím neznámý (ne jen nevyplněný)
  const text = value ? popis.format(new Date(value)) : jeNevime ? 'Zatím nevíme' : null;
  const vybrane = mistni ? rozloz(mistni) : null;
  const zaklad = rozloz(vychozi);

  // Kalendář: dny měsíce, týden od pondělí.
  const prvni = new Date(Date.UTC(mesic.r, mesic.m - 1, 1));
  const posunPrvniho = (prvni.getUTCDay() + 6) % 7;
  const dnuVMesici = new Date(Date.UTC(mesic.r, mesic.m, 0)).getUTCDate();
  const policka = [...Array(posunPrvniho).fill(null), ...Array.from({ length: dnuVMesici }, (_, i) => i + 1)];
  const tedD = tedPacienta ? rozloz(doInputu(tedPacienta)) : null;
  const jeDen = (x, den) => x && x.r === mesic.r && x.m === mesic.m && x.den === den;
  const zmenMesic = (o) => setMesic((x) => {
    const d = new Date(Date.UTC(x.r, x.m - 1 + o, 1));
    return { ...x, r: d.getUTCFullYear(), m: d.getUTCMonth() + 1 };
  });

  const rychle = [
    tedPacienta && ['Teď pacienta', doInputu(tedPacienta)],
    ['+1 hodina', posun(vychozi, { hodin: 1 })],
    ['+1 den', posun(vychozi, { dni: 1 })],
    ['Zítra 8:00', slozit({ ...rozloz(posun(doInputu(tedPacienta) || vychozi, { dni: 1 })), h: 8, min: 0 })],
  ].filter(Boolean);

  return (
    <div className="cv" ref={obal}>
      <button
        id={id}
        type="button"
        className={`cv-tlacitko ${value ? '' : jeNevime ? 'nevime' : 'prazdne'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {jeNevime ? (
          // otazník = čas neznámý
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M9.4 9.4a2.7 2.7 0 1 1 3.8 2.5c-.8.4-1.2.9-1.2 1.7M12 17h.01" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3.5" y="5" width="17" height="15" rx="3" />
            <path d="M3.5 10h17M8 3v4M16 3v4" />
          </svg>
        )}
        <span>{text ?? 'Vybrat datum a čas'}</span>
      </button>
      {(value || jeNevime) && prazdne && (
        <button type="button" className="cv-smazat" aria-label="Smazat čas" onClick={() => onChange(undefined)}>
          ×
        </button>
      )}

      {open && (
        <div className={`cv-okno ${nahoru ? 'nahoru' : ''} ${vpravo ? 'vpravo' : ''}`} role="dialog" aria-label="Vybrat datum a čas">
          <div className="cv-rychle">
            {rychle.map(([label, s]) => (
              <button key={label} type="button" className="cv-chip" onClick={() => nastav(s)}>
                {label}
              </button>
            ))}
            {nevime && (
              <button
                type="button"
                className={`cv-chip nevime ${jeNevime ? 'on' : ''}`}
                aria-pressed={jeNevime}
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
              >
                ? Zatím nevíme
              </button>
            )}
          </div>

          <div className="cv-telo">
            <div className="cv-kalendar">
              <div className="cv-mesic">
                <button type="button" className="cv-sipka" aria-label="Předchozí měsíc" onClick={() => zmenMesic(-1)}>
                  ‹
                </button>
                <strong>
                  {MESICE[mesic.m - 1]} {mesic.r}
                </strong>
                <button type="button" className="cv-sipka" aria-label="Další měsíc" onClick={() => zmenMesic(1)}>
                  ›
                </button>
              </div>
              <div className="cv-mrizka">
                {DNY.map((d) => (
                  <span key={d} className="cv-den-nazev">
                    {d}
                  </span>
                ))}
                {policka.map((den, i) =>
                  den ? (
                    <button
                      key={i}
                      type="button"
                      className={`cv-den ${jeDen(vybrane, den) ? 'vybrany' : ''} ${jeDen(tedD, den) ? 'ted' : ''}`}
                      aria-pressed={jeDen(vybrane, den)}
                      onClick={() => nastav(slozit({ r: mesic.r, m: mesic.m, den, h: (vybrane ?? zaklad).h, min: (vybrane ?? zaklad).min }))}
                    >
                      {den}
                    </button>
                  ) : (
                    <span key={i} />
                  ),
                )}
              </div>
            </div>

            <div className="cv-cas">
              <p className="cv-nadpis">Čas</p>
              <div className="cv-kola">
                <Kolo label="Hodina" hodnoty={HODINY} value={(vybrane ?? zaklad).h} onChange={(h) => nastav(slozit({ ...(vybrane ?? zaklad), h }))} />
                <span className="cv-dvojtecka" aria-hidden="true">
                  :
                </span>
                <Kolo
                  label="Minuta"
                  hodnoty={minuty((vybrane ?? zaklad).min)}
                  value={(vybrane ?? zaklad).min}
                  onChange={(min) => nastav(slozit({ ...(vybrane ?? zaklad), min }))}
                  format={(m) => String(m).padStart(2, '0')}
                />
              </div>
            </div>
          </div>

          <div className="cv-paticka">
            <span>{text ?? 'Zatím nevybráno'}</span>
            <button type="button" className="s-btn s-btn-sm s-btn-primary" onClick={() => setOpen(false)}>
              Hotovo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
