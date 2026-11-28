// Ručně psané listy (OCR), viz ../backend/API.md „Ručně psané listy (OCR)“.
//   NahratRukopis   „Přidat pacienta“: vyfotit / vybrat fotky listů → backend je přečte → návrh karty do formuláře
//   KontrolaRukopisu  nad formulářem: co z přečtení zkontrolovat, s odkazy na položky
//   PapirPolozky    v položce formuláře: jak je řádek napsaný na papíře + fotka listu
// Návrh se neukládá sám: sestra ho projde ve formuláři a uloží jako každou jinou kartu.
import { useEffect, useRef, useState } from 'react';
import { fotoRukopisu, poslatRukopis, stavRukopisu } from './api.js';
import { Hodiny } from './Nacitani.jsx';

const MAX_STRANA = 2000;

/**
 * Fotka → JPEG do 2000 px. Prohlížeč ji při vykreslení otočí podle EXIF a převede
 * i HEIC z iPhonu (Safari), který backend sám nepřečte. Když to nejde, pošle se originál.
 */
async function pripravit(soubor) {
  try {
    const bmp = await createImageBitmap(soubor, { imageOrientation: 'from-image' });
    const k = Math.min(1, MAX_STRANA / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
    if (blob) return [blob, soubor.name.replace(/\.[^.]+$/, '') + '.jpg'];
  } catch {
    // prohlížeč formát nezná – rozhodne backend
  }
  return [soubor, soubor.name];
}

/**
 * @param onHotovo ({ karta, id, chyby, varovani, cena }) když je návrh karty hotový
 * @param busy  jiný import právě běží
 */
export function NahratRukopis({ onHotovo, busy }) {
  const [stav, setStav] = useState(null); // { text } | { chyba }
  const [bezi, setBezi] = useState(false);
  const input = useRef(null);
  const zruseno = useRef(false);
  // Při odchodu ze stránky přestat čekat. (StrictMode efekt spustí dvakrát, proto i nastavit zpět.)
  useEffect(() => {
    zruseno.current = false;
    return () => {
      zruseno.current = true;
    };
  }, []);

  async function cist(soubory) {
    if (!soubory.length) return;
    setBezi(true);
    setStav({ text: 'Připravuji fotky…' });
    try {
      const fotky = await Promise.all(soubory.map(pripravit));
      setStav({ text: 'Nahrávám fotky…' });
      let u = await poslatRukopis(fotky);
      // Čtení trvá zhruba půl minuty až minutu.
      while (!zruseno.current && (u.stav === 'cte' || u.stav === 'prevadi')) {
        setStav({ text: u.stav === 'cte' ? `Čtu listy… ${u.precteno} z ${u.listu}` : 'Skládám kartu z přečtených listů…' });
        await new Promise((ok) => setTimeout(ok, 2000));
        u = await stavRukopisu(u.id);
      }
      if (zruseno.current) return;
      if (u.stav === 'chyba') throw new Error(`Listy se nepodařilo přečíst: ${u.chyba}`);
      setStav(null);
      onHotovo({ karta: u.karta, id: u.id, chyby: u.chyby ?? [], varovani: u.varovani ?? [], cena: u.cena_usd });
    } catch (e) {
      setStav({
        chyba:
          e.status === 503
            ? 'Čtení ručně psaných listů je na serveru vypnuté.'
            : e.status === 404 && !e.odBackendu
              ? 'Backend čtení listů nezná – je potřeba ho přestavět.'
              : e.message,
      });
    } finally {
      setBezi(false);
    }
  }

  return (
    <section
      className="s-nahrat"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!bezi) cist([...e.dataTransfer.files]);
      }}
    >
      <div className="s-nahrat-text">
        <strong>Nebo vyfoťte ručně psané listy</strong>
        <p className="s-pozn">Ordinace a dekurz, jeden list na fotku. Karta se z nich předvyplní a před uložením ji zkontrolujete.</p>
        {stav?.text && (
          <p className="s-rukopis-stav" role="status">
            <Hodiny /> {stav.text}
          </p>
        )}
        {stav?.chyba && (
          <p className="s-rukopis-chyba" role="alert">
            {stav.chyba}
          </p>
        )}
      </div>
      <div className="s-nahrat-akce">
        <button type="button" className="s-btn s-btn-primary" onClick={() => input.current.click()} disabled={bezi || busy}>
          {bezi ? <><Hodiny /> Čtu…</> : 'Vybrat fotky listů'}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          cist([...e.target.files]);
          e.target.value = '';
        }}
      />
    </section>
  );
}

/** Pro každou položku karty (O01, U03) co zkontrolovat: { [id]: { proc: [], slova: [], radky: [{…}] } } */
export function kontrolaPolozek(prevod) {
  const out = {};
  if (!prevod) return out;
  const pro = (id) => (out[id] ??= { proc: [], slova: [], radky: [] });
  for (const k of prevod.ke_kontrole ?? []) if (k.id) pro(k.id).proc.push(k.proc);
  for (const n of prevod.nejiste ?? []) pro(n.id).slova.push(...n.slova);
  for (const [id, rs] of Object.entries(prevod.puvod ?? {})) if (out[id]) out[id].radky = rs.map((r) => ({ id: r, ...prevod.radky?.[r] }));
  return out;
}

/** Souhrn nad formulářem s odkazy na položky, které je potřeba zkontrolovat. */
export function KontrolaRukopisu({ prevod, chyby, cena }) {
  const polozky = Object.entries(kontrolaPolozek(prevod));
  const bezPolozky = (prevod?.ke_kontrole ?? []).filter((k) => !k.id);
  return (
    <div className="s-box pozor" role="status">
      <strong>Karta je přečtená z ručně psaných listů. Než ji uložíte, porovnejte ji s papírem.</strong>
      {chyby.length > 0 && <p>Zatím nejde uložit – doplňte povinná pole (označená červeně).</p>}
      {polozky.length > 0 && (
        <>
          <p>Zkontrolujte hlavně tyto položky:</p>
          <ul>
            {polozky.map(([id, k]) => (
              <li key={id}>
                <a href={`#polozka-${id}`} onClick={(e) => {
                  e.preventDefault();
                  const el = document.getElementById(`polozka-${id}`);
                  el?.closest('details.s-sekce')?.setAttribute('open', '');
                  el?.setAttribute('open', '');
                  // Až po rozbalení, jinak se stránka posune na místo před ním.
                  requestAnimationFrame(() => el?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
                }}>
                  {id}
                </a>
                {k.proc.length > 0 && <> – {k.proc.map((p) => (/[.!?]$/.test(p) ? p : `${p}.`)).join(' ')}</>}
                {k.slova.length > 0 && <> Nejisté čtení: {k.slova.map((s) => `„${s}“`).join(', ')}.</>}
              </li>
            ))}
          </ul>
        </>
      )}
      {bezPolozky.map((k) => (
        <p key={k.radek}>
          Řádek {k.radek}: {k.proc}
        </p>
      ))}
      {cena > 0 && <p className="s-pozn">Přečtení stálo {cena.toFixed(3).replace('.', ',')} $.</p>}
    </div>
  );
}

/** Jak je položka napsaná na papíře, s odkazem na fotku listu (dokud ji backend drží, 2 hodiny). */
export function PapirPolozky({ kontrola, rukopisId }) {
  if (!kontrola?.radky.length) return null;
  return (
    <div className="s-papir">
      <p className="s-pozn">Na papíře:</p>
      {kontrola.radky.map((r) => (
        <p key={r.id} className="s-papir-radek">
          <span className="s-papir-cas">{r.cas}</span> {zvyraznit(r.napsano ?? '', kontrola.slova)}
          {rukopisId && r.foto_index && (
            <>
              {' '}
              <a href={fotoRukopisu(rukopisId, r.foto_index)} target="_blank" rel="noreferrer" className="s-pozn">
                fotka listu {r.list}
              </a>
            </>
          )}
        </p>
      ))}
    </div>
  );
}

/** Nejistá slova podtržená (<mark>), aby šla na papíře rychle najít. */
function zvyraznit(text, slova) {
  const hledat = slova.filter(Boolean).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!hledat.length) return text;
  return text.split(new RegExp(`(${hledat.join('|')})`, 'g')).map((cast, i) => (i % 2 ? <mark key={i}>{cast}</mark> : cast));
}
