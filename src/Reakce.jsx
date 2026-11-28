// Rozumím / Nerozumím u věty plánu (POST /api/pacient/vety/{id}/reakce), dospělý Celý plán
// (src/pages/CelyPlan.jsx) i rozšířená cesta dne u dítěte (src/CestaDne.jsx):
//   Rozumím → zeleně (u sestry se zavře upozornění „nerozumí“), u dítěte se Polštík raduje,
//   Nerozumím → jednodušší vysvětlení (u dítěte v bublině Polštíka), sestra vidí ikonu,
//   po 3. pokusu (nebo když varianty dojdou) → „Zavolat sestru“, znovu jde zavolat po 5 minutách.
import { useEffect, useState } from 'react';
import { jeDite, t } from './i18n/index.js';
import { useTablet } from './tablet.jsx';
import { Ikona } from './components.jsx';
import { reaguj, upozorni } from './api.js';
import { PolstikRika } from './Polstik.jsx';

/** Jednodušší varianta pro n-té „Nerozumím“ (1 = první varianta). Když varianty dojdou, zůstane
 *  poslední. null = věta žádnou nemá. */
const varianta = (v, n) => (n > 0 && v.jednodussi?.length ? v.jednodussi[Math.min(n, v.jednodussi.length) - 1] : null);

/** Po jak dlouhé době jde sestru zavolat znovu (když nepřišla). */
const ZNOVU_ZAVOLAT_MS = 5 * 60 * 1000;

/** onRozumim = po klepnutí na Rozumím. */
export default function Reakce({ veta, onRozumim }) {
  const { setPlan, demo, obnov } = useTablet();
  const [nabidnout, setNabidnout] = useState(false);
  const [zavolano, setZavolano] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pochvala, setPochvala] = useState(false); // dítě: Polštík se po „Rozumím“ chvíli raduje
  const dite = jeDite();
  const n = veta.nerozumim ?? 0;
  const jednodussi = veta.reakce === 'nerozumim' ? varianta(veta, n) : null;
  const sestru = veta.reakce === 'nerozumim' && (nabidnout || n >= 3 || n > (veta.jednodussi?.length ?? 0));

  // Změna věty v plánu hned v UI (barva i po obnovení stránky přijde z backendu).
  const uloz = (zmena) => setPlan((p) => ({ ...p, vety: p.vety.map((x) => (x.id === veta.id ? { ...x, ...zmena } : x)) }));

  async function klik(typ) {
    setBusy(true);
    const nerozumim = typ === 'nerozumim' ? n + 1 : n;
    uloz({ reakce: typ, nerozumim });
    setPochvala(dite && typ === 'rozumim');
    if (typ === 'rozumim') onRozumim?.();
    if (!demo) {
      try {
        const r = await reaguj(veta.id, typ);
        uloz({ reakce: typ, nerozumim: r.pokus ?? nerozumim });
        setNabidnout(Boolean(r.nabidnout_sestru));
      } catch {
        obnov(); // 409 = plán se změnil
      }
    }
    setBusy(false);
  }

  useEffect(() => {
    if (!pochvala) return undefined;
    const id = setTimeout(() => setPochvala(false), 4000);
    return () => clearTimeout(id);
  }, [pochvala]);

  // Po 5 minutách se místo „Sestra o vás ví“ vrátí tlačítko „Zavolat sestru“.
  useEffect(() => {
    if (!zavolano) return undefined;
    const id = setTimeout(() => setZavolano(false), ZNOVU_ZAVOLAT_MS);
    return () => clearTimeout(id);
  }, [zavolano]);

  async function zavolat() {
    setZavolano(true);
    if (!demo) await upozorni('zavolat_sestru', veta.id).catch(() => setZavolano(false));
  }

  return (
    <div className="reakce">
      {jednodussi &&
        (dite ? (
          <PolstikRika nalada="premysli" className="reakce-polstik">
            <span className="reakce-polstik-uvod">{t('reakce.jinak')}</span>
            <p>{jednodussi}</p>
          </PolstikRika>
        ) : (
          <div className="reakce-jednodussi">
            <span>{t('reakce.jinymiSlovy')}</span>
            <p>{jednodussi}</p>
          </div>
        ))}
      {dite && veta.reakce === 'nerozumim' && !jednodussi && (
        <PolstikRika nalada="premysli" className="reakce-polstik">
          <p>{t('reakce.nevim')}</p>
        </PolstikRika>
      )}
      {pochvala && veta.reakce === 'rozumim' && (
        <PolstikRika nalada="raduje" className="reakce-polstik">
          <p role="status">{t('reakce.super')}</p>
        </PolstikRika>
      )}
      <div className="reakce-tlacitka">
        <button type="button" className={`reakce-btn ano ${veta.reakce === 'rozumim' ? 'on' : ''}`} aria-pressed={veta.reakce === 'rozumim'} disabled={busy} onClick={() => klik('rozumim')}>
          {t('reakce.rozumim')}
        </button>
        <button type="button" className={`reakce-btn ne ${veta.reakce === 'nerozumim' ? 'on' : ''}`} aria-pressed={veta.reakce === 'nerozumim'} disabled={busy} onClick={() => klik('nerozumim')}>
          {t('reakce.nerozumim')}
        </button>
        {sestru &&
          (zavolano ? (
            <p className="reakce-zavolano" role="status">
              {t('reakce.sestraJde')}
            </p>
          ) : (
            <button type="button" className="reakce-btn sestra" onClick={zavolat}>
              <Ikona className="reakce-ikona" d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />
              {t('reakce.zavolatSestru')}
            </button>
          ))}
      </div>
    </div>
  );
}
