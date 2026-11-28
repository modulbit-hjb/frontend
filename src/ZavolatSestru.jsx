// „Potřebujete něco?“ na Domů: nespěchavé zavolání sestry (otázka, pomoc), odlišené od červeného
// „Je mi špatně“. POST /api/pacient/upozorneni s typ `zavolat_sestru` bez věty, jde odvolat.
// Po obnovení stránky stav z GET /api/pacient/upozorneni. Když sestra upozornění vyřídí,
// na minutu „Sestra už jde k vám“, pak se tlačítko vrátí.
import { useEffect, useState } from 'react';
import { t } from './i18n/index.js';
import { useTablet } from './tablet.jsx';
import { mojeUpozorneni, odvolat, upozorni } from './api.js';
import { Ikona } from './components.jsx';

const JDE_MS = 60000;
const ZVONEK = 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0';

export default function ZavolatSestru() {
  const { demo, vyrizeno, vyrizeni } = useTablet();
  const [otevrene, setOtevrene] = useState(null); // id otevřeného upozornění (demo: true)
  const [jde, setJde] = useState(false);
  const [chyba, setChyba] = useState(false);
  const [busy, setBusy] = useState(false);

  // Jen zavolání bez věty (zavolání po „Nerozumím“ patří k větě v Celém plánu).
  useEffect(() => {
    if (demo) return;
    mojeUpozorneni()
      .then((u) => setOtevrene(u.find((x) => x.typ === 'zavolat_sestru' && !x.veta_id)?.id ?? null))
      .catch(() => {});
  }, [demo, vyrizeno]);

  useEffect(() => {
    if (!vyrizeni || vyrizeni.odvolano || vyrizeni.typ !== 'zavolat_sestru') return;
    if (otevrene && (otevrene === true || vyrizeni.upozorneni_id === otevrene)) {
      setOtevrene(null);
      setJde(true);
    }
  }, [vyrizeni]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!jde) return undefined;
    const id = setTimeout(() => setJde(false), JDE_MS);
    return () => clearTimeout(id);
  }, [jde]);

  async function zavolat() {
    setChyba(false);
    setJde(false);
    if (demo) return setOtevrene(true);
    setBusy(true);
    try {
      const r = await upozorni('zavolat_sestru');
      setOtevrene(r.upozorneni?.id ?? true);
    } catch {
      setChyba(true);
    }
    setBusy(false);
  }

  async function zrusit() {
    if (!demo && typeof otevrene === 'string') await odvolat(otevrene).catch(() => {}); // 409 = už vyřízené
    setOtevrene(null);
  }

  return (
    <section className="potrebujete" aria-labelledby="potrebujete-nadpis">
      <Ikona className="potrebujete-ikona" d={ZVONEK} />
      <div className="potrebujete-text">
        <h2 id="potrebujete-nadpis" className="potrebujete-nadpis">
          {t('sestra.nadpis')}
        </h2>
        {jde ? (
          <p className="potrebujete-stav" role="status">{t('sestra.jde')}</p>
        ) : otevrene ? (
          <p className="potrebujete-stav" role="status">{t('sestra.vi')}</p>
        ) : (
          <p>{t('sestra.popis')}</p>
        )}
        {chyba && (
          <p className="parovani-chyba" role="alert">
            {t('sestra.chyba')}
          </p>
        )}
      </div>
      {!jde &&
        (otevrene ? (
          <button type="button" className="odvolat potrebujete-btn" onClick={zrusit}>
            {t('sestra.odvolat')}
          </button>
        ) : (
          <button type="button" className="potrebujete-btn zavolat" onClick={zavolat} disabled={busy}>
            <Ikona className="potrebujete-btn-ikona" d={ZVONEK} />
            {t('sestra.zavolat')}
          </button>
        ))}
      {!otevrene && !jde && <p className="pozn potrebujete-pozn">{t('sestra.spatne')}</p>}
    </section>
  );
}
