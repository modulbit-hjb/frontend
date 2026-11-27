// Karty plánu – stejné komponenty používá tablet pacienta i náhled sestry,
// takže sestra schvaluje přesně to, co pacient uvidí.
import { OBLASTI, STAVY, STAV_JIDLA, JIDLO_CEKA_ZMENA, oblastKarty } from '../../plan.js';
import Icon from '../Icon.jsx';
import Hlas from '../Hlas.jsx';

/** Věty podle karty (oblasti). `jidlo_piti` patří do „Jídlo a pití“. Věty „zmena“ vynechá. */
export function podleOblasti(vety = []) {
  const m = new Map(OBLASTI.map((o) => [o.key, []]));
  for (const v of vety) {
    if (v.oblast === 'zmena') continue;
    m.get(oblastKarty(v.oblast))?.push(v);
  }
  return m;
}

export const vetyZmen = (vety = []) => vety.filter((v) => v.oblast === 'zmena');

/** Nejbližší zákrok: operace, jinak vyšetření, které ještě neskončilo. */
export function nejblizsiZakrok(vety = []) {
  const kandidati = vety.filter((v) => ['operace', 'ct_uzv'].includes(v.oblast) && !/: hotovo\.$/.test(v.text));
  return kandidati.find((v) => v.oblast === 'operace') ?? kandidati[0] ?? null;
}

/** Barva reakce pacienta na větu (zelená = rozumím, oranžová = nerozumím). */
export function reakceClass(reakce, vetaId) {
  const r = reakce?.[vetaId];
  if (!r) return '';
  return r.typ === 'rozumim' ? 'veta-rozumi' : 'veta-nerozumi';
}

/** Karta, která jde otevřít klepnutím i klávesnicí (Enter / mezerník). */
function klik(onOpen) {
  if (!onOpen) return {};
  return {
    onClick: onOpen,
    role: 'button',
    tabIndex: 0,
    onKeyDown: (e) => {
      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        onOpen();
      }
    },
  };
}

/** Štítek stavu: ikona + slovo + barva (barva nikdy sama). */
export function StavStitek({ stav, jidlo = false, big = false }) {
  const s = (jidlo ? STAV_JIDLA : STAVY)[stav];
  if (!s) return null;
  return (
    <span className={`stitek tone-${s.tone} ${big ? 'stitek-big' : ''}`}>
      <Icon name={s.ikona} size={big ? 28 : 20} />
      {s.slovo}
    </span>
  );
}

/**
 * Jedna věta. V náhledu sestry jde kliknout (ukáže zdroj), u pacienta je to jen text.
 */
function Veta({ v, reakce, onSelect, selected, showStav = true }) {
  const cls = `veta ${reakceClass(reakce, v.id)} ${selected ? 'veta-selected' : ''}`;
  const obsah = (
    <>
      {showStav && v.stav && <Icon name={STAVY[v.stav]?.ikona} size={22} className={`veta-ikona tone-text-${STAVY[v.stav]?.tone}`} />}
      <span>{v.text}</span>
    </>
  );
  if (onSelect) {
    return (
      <li>
        <button type="button" className={`${cls} veta-btn`} onClick={(e) => { e.stopPropagation(); onSelect(v); }}>
          {obsah}
        </button>
      </li>
    );
  }
  return <li className={cls}>{obsah}</li>;
}

/**
 * Karta „Jídlo a pití“ – vždy nahoře, nikdy se neskrývá.
 * Když čeká nový plán na schválení, místo starého stavu „Zeptejte se sestry“.
 */
export function JidloKarta({ vety, cekaZmena, reakce, onOpen, onSelect, selectedId }) {
  const hlavni = vety.find((v) => v.klic === 'jidlo_piti');
  const ostatni = vety.filter((v) => v !== hlavni);
  const stav = cekaZmena ? 'zeptat_se' : hlavni?.stav ?? 'zeptat_se';
  const tone = STAV_JIDLA[stav].tone;
  const texty = cekaZmena ? [JIDLO_CEKA_ZMENA] : vety.map((v) => v.text);

  return (
    <section className={`karta karta-jidlo tone-${tone} ${onOpen ? 'klik' : ''}`} {...klik(onOpen)} aria-labelledby="karta-jidlo">
      <header className="karta-head">
        <Icon name="jidlo" size={32} />
        <h2 id="karta-jidlo">Jídlo a pití</h2>
        <StavStitek stav={stav} jidlo big />
      </header>
      {cekaZmena ? (
        <p className="jidlo-lead">{JIDLO_CEKA_ZMENA}</p>
      ) : (
        <>
          {hlavni && (
            <p className={`jidlo-lead ${reakceClass(reakce, hlavni.id)}`}>
              {onSelect ? (
                <button type="button" className={`veta-btn ${selectedId === hlavni.id ? 'veta-selected' : ''}`} onClick={(e) => { e.stopPropagation(); onSelect(hlavni); }}>
                  {hlavni.text}
                </button>
              ) : (
                hlavni.text
              )}
            </p>
          )}
          {ostatni.length > 0 && (
            <ul className="vety">
              {ostatni.map((v) => (
                <Veta key={v.id ?? v.klic} v={v} reakce={reakce} onSelect={onSelect} selected={selectedId === v.id} />
              ))}
            </ul>
          )}
        </>
      )}
      <footer className="karta-foot">
        <Hlas text={texty} small label="Přečíst" />
        {onOpen && (
          <span className="karta-vic">
            Víc informací <Icon name="dal" size={20} />
          </span>
        )}
      </footer>
    </section>
  );
}

/** Karta jedné oblasti (léky, operace, …). */
export function OblastKarta({ oblast, vety, reakce, onOpen, onSelect, selectedId, title, prazdna }) {
  const o = OBLASTI.find((x) => x.key === oblast);
  return (
    <section className={`karta ${onOpen ? 'klik' : ''}`} {...klik(onOpen)} aria-label={title ?? o.nazev}>
      <header className="karta-head">
        <Icon name={o.ikona} size={28} />
        <h2>{title ?? o.nazev}</h2>
      </header>
      {vety.length ? (
        <ul className="vety">
          {vety.map((v) => (
            <Veta key={v.id ?? v.klic} v={v} reakce={reakce} onSelect={onSelect} selected={selectedId === v.id} />
          ))}
        </ul>
      ) : (
        <p className="karta-prazdna">{prazdna ?? 'Zatím tu nic není. Když si nejste jistí, zeptejte se sestry.'}</p>
      )}
      {vety.length > 0 && (
        <footer className="karta-foot">
          <Hlas text={vety.map((v) => v.text)} small label="Přečíst" />
          {onOpen && (
            <span className="karta-vic">
              Víc informací <Icon name="dal" size={20} />
            </span>
          )}
        </footer>
      )}
    </section>
  );
}

/** Oznámení „Co se změnilo“ po schválení nového plánu. */
export function ZmenyKarta({ vety, reakce, onDismiss, onSelect, selectedId }) {
  if (!vety.length) return null;
  return (
    <section className="karta karta-zmena tone-pozor" role="status" aria-label="Co se změnilo">
      <header className="karta-head">
        <Icon name="zmena" size={28} />
        <h2>Co se změnilo</h2>
      </header>
      <ul className="vety">
        {vety.map((v) => (
          <Veta key={v.id ?? v.klic} v={v} reakce={reakce} onSelect={onSelect} selected={selectedId === v.id} showStav={false} />
        ))}
      </ul>
      <footer className="karta-foot">
        <Hlas text={['Co se změnilo.', ...vety.map((v) => v.text)]} small label="Přečíst" />
        {onDismiss && (
          <button type="button" className="btn btn-ok" onClick={onDismiss}>
            <Icon name="check" /> Rozumím
          </button>
        )}
      </footer>
    </section>
  );
}

/**
 * Hlavní obrazovka pacienta (i náhled pro sestru):
 * jídlo a pití → nejbližší zákrok → léky → ostatní oblasti s údaji.
 */
export function HlavniObrazovka({ vety, cekaZmena, reakce, onOpen, onSelect, selectedId, zmenyVidet = true, onDismissZmeny }) {
  const m = podleOblasti(vety);
  const zakrok = nejblizsiZakrok(vety);
  const zakrokOblast = zakrok ? oblastKarty(zakrok.oblast) : null;
  const ostatni = OBLASTI.filter((o) => !['dieta', 'leky'].includes(o.key) && m.get(o.key).length && o.key !== zakrokOblast);

  return (
    <div className="hlavni">
      {zmenyVidet && <ZmenyKarta vety={vetyZmen(vety)} reakce={reakce} onDismiss={onDismissZmeny} onSelect={onSelect} selectedId={selectedId} />}
      <JidloKarta vety={m.get('dieta')} cekaZmena={cekaZmena} reakce={reakce} onOpen={onOpen && (() => onOpen('dieta'))} onSelect={onSelect} selectedId={selectedId} />
      {zakrok && (
        <OblastKarta
          oblast={zakrokOblast}
          title={zakrok.oblast === 'operace' ? 'Operace' : 'Nejbližší vyšetření'}
          vety={m.get(zakrokOblast)}
          reakce={reakce}
          onOpen={onOpen && (() => onOpen(zakrokOblast))}
          onSelect={onSelect}
          selectedId={selectedId}
        />
      )}
      <OblastKarta oblast="leky" vety={m.get('leky')} reakce={reakce} onOpen={onOpen && (() => onOpen('leky'))} onSelect={onSelect} selectedId={selectedId} />
      {ostatni.map((o) => (
        <OblastKarta key={o.key} oblast={o.key} vety={m.get(o.key)} reakce={reakce} onOpen={onOpen && (() => onOpen(o.key))} onSelect={onSelect} selectedId={selectedId} />
      ))}
    </div>
  );
}
