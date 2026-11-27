// Rozkliknutá karta: víc informací, „Rozumím“ / „Nerozumím“ u každé věty.
//   Rozumím → zelená u pacienta i v sesterně.
//   Nerozumím → hned jednodušší vysvětlení, sestra vidí oranžovou značku.
//   Po 3. Nerozumím → nabídka „Zavolat sestru“.
import { useEffect, useRef, useState } from 'react';
import { OBLASTI, STAVY } from '../../plan.js';
import { reagovat, upozornit } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import Hlas from '../../components/Hlas.jsx';
import { podleOblasti, reakceClass, StavStitek } from '../../components/plan/PlanKarty.jsx';
import { JIDLO_CEKA_ZMENA } from '../../plan.js';

function VetaDetail({ v, reakce, onReakce }) {
  const r = reakce?.[v.id];
  const pokus = r?.typ === 'nerozumim' ? r.pokus : 0;
  const [zavolano, setZavolano] = useState(false);
  // Po „Nerozumím“ ukážeme jednodušší variantu (2. a další pokus = další varianta).
  const jednodussi = pokus > 0 ? v.jednodussi[Math.min(pokus, v.jednodussi.length) - 1] : null;
  const texty = [jednodussi ?? v.text, ...(jednodussi ? [] : v.podrobnosti ? [v.podrobnosti] : [])];

  async function zavolat() {
    await upozornit('zavolat_sestru', v.id);
    setZavolano(true);
  }

  return (
    <article className={`veta-detail ${reakceClass(reakce, v.id)}`}>
      {v.stav && <StavStitek stav={v.stav} jidlo={v.klic === 'jidlo_piti'} />}
      {jednodussi ? (
        <>
          <p className="veta-detail-text">{jednodussi}</p>
          <p className="hint">Jinými slovy. Původně: „{v.text}“</p>
        </>
      ) : (
        <>
          <p className="veta-detail-text">{v.text}</p>
          {v.podrobnosti && <p className="veta-detail-vic">{v.podrobnosti}</p>}
        </>
      )}
      <Hlas text={texty} small label="Přečíst" />
      <div className="reakce">
        <button type="button" className={`btn btn-ok ${r?.typ === 'rozumim' ? 'is-active' : ''}`} onClick={() => onReakce(v.id, 'rozumim')} aria-pressed={r?.typ === 'rozumim'}>
          <Icon name="check" /> Rozumím
        </button>
        <button type="button" className={`btn btn-nerozumim ${r?.typ === 'nerozumim' ? 'is-active' : ''}`} onClick={() => onReakce(v.id, 'nerozumim')}>
          <Icon name="otaznik" /> Nerozumím
        </button>
      </div>
      {pokus >= 3 &&
        (zavolano ? (
          <p className="box tone-ok" role="status">
            <Icon name="check" /> Sestra je zavolaná. Přijde vám to vysvětlit.
          </p>
        ) : (
          <button type="button" className="btn btn-primary btn-xl" onClick={zavolat}>
            <Icon name="sestra" /> Zavolat sestru
          </button>
        ))}
    </article>
  );
}

export default function KartaDetail({ oblast, vety, cekaZmena, reakce, onClose, onChanged }) {
  const o = OBLASTI.find((x) => x.key === oblast);
  const seznam = podleOblasti(vety).get(oblast) ?? [];
  const closeRef = useRef(null);
  const [lokalni, setLokalni] = useState({});

  useEffect(() => {
    closeRef.current?.focus();
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  // Reakci ukážeme hned (optimisticky), server ji potvrdí při dalším načtení.
  const vsechnyReakce = { ...reakce, ...lokalni };

  async function onReakce(vetaId, typ) {
    const predchozi = vsechnyReakce[vetaId];
    const pokus = typ === 'nerozumim' ? (predchozi?.typ === 'nerozumim' ? predchozi.pokus : 0) + 1 : 1;
    setLokalni((x) => ({ ...x, [vetaId]: { typ, pokus } }));
    try {
      const out = await reagovat(vetaId, typ);
      setLokalni((x) => ({ ...x, [vetaId]: { typ, pokus: out.pokus } }));
      onChanged?.();
    } catch {
      /* zůstane lokálně, příště se zkusí znovu */
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="detail-nadpis" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <Icon name={o.ikona} size={32} />
          <h2 id="detail-nadpis">{o.nazev}</h2>
          <button ref={closeRef} type="button" className="btn btn-secondary" onClick={onClose}>
            <Icon name="zavrit" /> Zavřít
          </button>
        </header>
        {oblast === 'dieta' && cekaZmena ? (
          <article className="veta-detail">
            <StavStitek stav="zeptat_se" jidlo />
            <p className="veta-detail-text">{JIDLO_CEKA_ZMENA}</p>
          </article>
        ) : (
          seznam.map((v) => <VetaDetail key={v.id} v={v} reakce={vsechnyReakce} onReakce={onReakce} />)
        )}
        {!seznam.length && <p className="hint">Zatím tu nic není. Když si nejste jistí, zeptejte se sestry.</p>}
        <p className="hint modal-pozn">{STAVY.zeptat_se.slovo}, když vám něco není jasné. Poslední slovo má vždy zdravotník.</p>
      </div>
    </div>
  );
}
