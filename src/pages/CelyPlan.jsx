// Celý plán: všechny věty plánu po oblastech v pevném pořadí, nahoře co se změnilo.
// U každé věty „Rozumím“ / „Nerozumím“ (POST /api/pacient/vety/{id}/reakce):
//   Rozumím → zeleně (u sestry se zavře upozornění „nerozumí“),
//   Nerozumím → oranžově + jednodušší vysvětlení, sestra vidí ikonu,
//   po 3. pokusu (nebo když varianty dojdou) → „Zavolat sestru“.
import { useState } from 'react';
import { t } from '../i18n/index.js';
import { useTablet } from '../tablet.jsx';
import { OBLASTI, cas, den, rozdel } from '../plan.js';
import { Znacka, smi } from '../components.jsx';
import { reaguj, upozorni } from '../api.js';

/** Jednodušší varianta pro n-té „Nerozumím“ (1 = první varianta). Když varianty dojdou, zůstane
 *  poslední. null = věta žádnou nemá. */
const varianta = (v, n) => (n > 0 && v.jednodussi?.length ? v.jednodussi[Math.min(n, v.jednodussi.length) - 1] : null);

function Reakce({ veta }) {
  const { setPlan, demo, obnov } = useTablet();
  const [nabidnout, setNabidnout] = useState(false);
  const [zavolano, setZavolano] = useState(false);
  const [busy, setBusy] = useState(false);
  const n = veta.nerozumim ?? 0;
  const jednodussi = veta.reakce === 'nerozumim' ? varianta(veta, n) : null;
  const sestru = veta.reakce === 'nerozumim' && (nabidnout || n >= 3 || n > (veta.jednodussi?.length ?? 0));

  // Změna věty v plánu hned v UI (barva i po obnovení stránky přijde z backendu).
  const uloz = (zmena) => setPlan((p) => ({ ...p, vety: p.vety.map((x) => (x.id === veta.id ? { ...x, ...zmena } : x)) }));

  async function klik(typ) {
    setBusy(true);
    const nerozumim = typ === 'nerozumim' ? n + 1 : n;
    uloz({ reakce: typ, nerozumim });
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

  async function zavolat() {
    setZavolano(true);
    if (!demo) await upozorni('zavolat_sestru', veta.id).catch(() => setZavolano(false));
  }

  return (
    <div className="reakce">
      {jednodussi && (
        <p className="reakce-jednodussi">
          <span>{t('reakce.jinymiSlovy')}</span> {jednodussi}
        </p>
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
            <span className="reakce-zavolano" role="status">
              {t('reakce.sestraJde')}
            </span>
          ) : (
            <button type="button" className="reakce-btn sestra" onClick={zavolat}>
              {t('reakce.zavolatSestru')}
            </button>
          ))}
      </div>
    </div>
  );
}

/** „Rozumím všemu“: pošle Rozumím ke všem větám, u kterých ještě není. */
function RozumimVsemu({ vety }) {
  const { setPlan, demo, obnov } = useTablet();
  const [busy, setBusy] = useState(false);
  const zbyva = vety.filter((v) => v.id && v.reakce !== 'rozumim');

  if (!vety.some((v) => v.id)) return null;
  if (!zbyva.length) {
    return (
      <p className="rozumim-vsemu hotovo" role="status">
        <Znacka ano male /> {t('reakce.vsemuRozumite')}
      </p>
    );
  }

  async function klik() {
    setBusy(true);
    const ids = new Set(zbyva.map((v) => v.id));
    setPlan((p) => ({ ...p, vety: p.vety.map((x) => (ids.has(x.id) ? { ...x, reakce: 'rozumim' } : x)) }));
    if (!demo) {
      const vysledky = await Promise.allSettled(zbyva.map((v) => reaguj(v.id, 'rozumim')));
      if (vysledky.some((r) => r.status === 'rejected')) obnov(); // 409 = plán se změnil
    }
    setBusy(false);
  }

  return (
    <button type="button" className="rozumim-vsemu" onClick={klik} disabled={busy}>
      <Znacka ano male /> {busy ? t('reakce.odesilam') : t('reakce.rozumimVsemu')}
    </button>
  );
}

export default function CelyPlan() {
  const { plan, ja } = useTablet();
  const ted = plan?.sim_cas ?? ja?.sim_cas;
  const p = rozdel(plan);

  // Čas u věty: kdy událost proběhne (cas), nebo odkdy pokyn platí (od).
  const kdy = (v) => {
    const iso = v.cas ?? v.od;
    if (!iso) return null;
    const d = den(iso, ted);
    return { cas: cas(iso), den: d === 'dnes' ? null : d === 'zitra' ? t('den.zitra') : d };
  };

  return (
    <>
      <div>
        <h1 className="nadpis">{t('plan.title')}</h1>
        <p className="podnadpis">{t('plan.subtitle')}</p>
      </div>

      <RozumimVsemu vety={p.vse} />

      {p.upozorneni && (
        <p className="plan-upozorneni" role="status">
          {p.upozorneni}
        </p>
      )}

      {p.zmeny.length > 0 && (
        <section className="zmeny" aria-labelledby="zmeny-plan">
          <h2 id="zmeny-plan">{t('zmeny.nadpis')}</h2>
          <ul>
            {p.zmeny.map((z) => (
              <li key={z.id ?? z.text}>{z.text}</li>
            ))}
          </ul>
        </section>
      )}

      {OBLASTI.map((o) => {
        const vety = p.vse.filter((v) => v.oblast === o);
        if (!vety.length) return null;
        return (
          <section key={o} className="den" aria-label={t(`oblast.${o}`)}>
            <h2 className="den-nadpis">{t(`oblast.${o}`)}</h2>
            <ol className="den-body">
              {vety.map((v) => {
                const k = kdy(v);
                const ano = smi(v.stav);
                return (
                  <li key={v.id ?? v.text} className={`bod ${v.reakce === 'rozumim' ? 'rozumi' : v.reakce === 'nerozumim' ? 'nerozumi' : ''}`}>
                    <p className="bod-cas">
                      {k?.cas ?? ''}
                      {k?.den && <span>{k.den}</span>}
                    </p>
                    <Znacka ano={ano} />
                    <div className="bod-obsah">
                      <p className={ano === false ? 'bod-text ne' : 'bod-text'}>{v.text}</p>
                      {/* Věta bez id (např. „zeptejte se sestry“ při změně plánu) reagovat nejde. */}
                      {v.id && <Reakce veta={v} />}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </>
  );
}
