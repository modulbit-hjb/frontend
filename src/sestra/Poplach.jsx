// Poplach „Je mi špatně“ přes celou obrazovku sestry. („Zavolat sestru“ obrazovku nemá, jen se
// rozsvítí oranžová ikona s otazníkem ve sloupci Upozornění – Sestra.jsx.)
// Chodí živě přes SSE /api/udalosti, pro jistotu se upozornění načítají i každých 10 s.
// Zmizí, až sestra klikne „Jdu tam“ (POST /api/upozorneni/{id}/prijmout, tablet ukáže „Sestra už jde“)
// nebo když ho pacient odvolá. Upozornění tím ale nekončí: červený trojúhelník v tabulce svítí dál,
// dokud ho sestra nevyřídí (Sestra.jsx). Obnovení stránky poplach nesmaže (je v backendu).
import { useCallback, useEffect, useRef, useState } from 'react';
import { otevrenaUpozorneni, prijmout, vyridit } from './api.js';
import { Hodiny } from './Nacitani.jsx';

const TYPY = {
  je_mi_zle: { nadpis: 'Je mi špatně', trida: 'zle' },
};

const hodiny = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', hour: 'numeric', minute: '2-digit' });

/** Před kolika minutami: „právě teď“ / „před 3 min“. */
function predChvili(iso, ted) {
  const min = Math.floor((ted - Date.parse(iso)) / 60000);
  return min < 1 ? 'právě teď' : `před ${min} min`;
}

/** Krátké pípnutí (Web Audio). Prohlížeč ho pustí až po prvním kliknutí na stránku. */
function pipni() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35].forEach((zacatek) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.25, ctx.currentTime + zacatek);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + zacatek + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + zacatek);
      osc.stop(ctx.currentTime + zacatek + 0.3);
    });
    setTimeout(() => ctx.close(), 1000);
  } catch {
    // bez zvuku – poplach je i tak vidět
  }
}

export default function Poplach({ onZmena }) {
  const [upozorneni, setUpozorneni] = useState([]);
  const [ted, setTed] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const znamaId = useRef(new Set());

  const nacti = useCallback(async () => {
    try {
      const u = (await otevrenaUpozorneni()).filter((x) => TYPY[x.typ] && !x.prijato_at);
      // Nové upozornění → pípnout.
      if (u.some((x) => !znamaId.current.has(x.id))) pipni();
      znamaId.current = new Set(u.map((x) => x.id));
      setUpozorneni(u);
    } catch {
      // backend neběží – seznam pacientů to hlásí sám
    }
  }, []);

  useEffect(() => {
    nacti();
    const id = setInterval(nacti, 10000);
    let es;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/udalosti');
      ['pripojeno', 'upozorneni', 'upozorneni_prijato', 'upozorneni_vyrizeno'].forEach((e) => es.addEventListener(e, nacti));
      // Cokoli se změní (reakce pacienta, plán, upozornění, zápis do NIS) → stránka sestry se hned obnoví.
      ['upozorneni', 'upozorneni_prijato', 'upozorneni_vyrizeno', 'reakce', 'plan', 'pacient', 'iris', 'vzato'].forEach((e) =>
        es.addEventListener(e, () => {
          window.dispatchEvent(new Event('planno-zmena'));
          onZmena?.();
        }),
      );
    }
    return () => {
      clearInterval(id);
      es?.close();
    };
  }, [nacti, onZmena]);

  // Hodiny pro „před 3 min“ + blikající titulek záložky, dokud poplach trvá.
  const prvni = upozorneni[0];
  useEffect(() => {
    if (!prvni) {
      document.title = 'planno – sestra';
      return undefined;
    }
    const puvodni = 'planno – sestra';
    const varovani = `⚠ ${TYPY[prvni.typ].nadpis} – pokoj ${prvni.pokoj ?? '?'}`;
    let sudy = false;
    const id = setInterval(() => {
      setTed(Date.now());
      sudy = !sudy;
      document.title = sudy ? varovani : puvodni;
    }, 1000);
    return () => {
      clearInterval(id);
      document.title = puvodni;
    };
  }, [prvni]);

  if (!prvni) return null;
  const typ = TYPY[prvni.typ];

  async function jduTam() {
    setBusy(true);
    try {
      await prijmout(prvni.id);
    } catch (e) {
      // 404 = starší backend bez „prijmout“ → aspoň vyřídit, ať poplach nezůstane viset.
      // 409 = už vyřízené (jiná sestra / pacient odvolal) – stejně načteme znovu.
      if (e.status === 404) await vyridit(prvni.id).catch(() => {});
    }
    setBusy(false);
    nacti();
    onZmena?.();
  }

  return (
    <div className={`poplach ${typ.trida}`} role="alertdialog" aria-modal="true" aria-labelledby="poplach-nadpis" aria-describedby="poplach-kdo">
      <div className="poplach-obsah">
        <svg className="poplach-ikona" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </svg>
        <h2 id="poplach-nadpis">{typ.nadpis}</h2>
        <p id="poplach-kdo" className="poplach-kdo">
          {prvni.pokoj && <span className="poplach-pokoj">Pokoj {prvni.pokoj}</span>}
          <span>{prvni.jmeno}</span>
        </p>
        <p className="poplach-cas">
          {hodiny.format(new Date(prvni.vytvoreno_at))} · {predChvili(prvni.vytvoreno_at, ted)}
        </p>
        {prvni.veta_text && <p className="poplach-veta">U věty: „{prvni.veta_text}“</p>}
        <button type="button" className="poplach-btn" onClick={jduTam} disabled={busy} autoFocus>
          {busy ? <><Hodiny /> Potvrzuji…</> : 'Jdu tam'}
        </button>
        {upozorneni.length > 1 && <p className="poplach-dalsi">Další upozornění: {upozorneni.length - 1}</p>}
      </div>
    </div>
  );
}
