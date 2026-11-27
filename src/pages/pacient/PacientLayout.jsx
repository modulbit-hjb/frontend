// Tablet pacienta. Bez platné session (cookie) ukáže JEN obrazovku párování.
// Plán se načte při otevření a pak se obnovuje každých 15 s.
import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { planPacienta, sparovat, upozornit } from '../../api.js';
import { useLive } from '../../live.js';
import Icon from '../../components/Icon.jsx';
import Logo from '../../components/Logo.jsx';
import { dayText } from '../../lib/time.js';

const PacientContext = createContext(null);
export const usePacient = () => useContext(PacientContext);

function Parovani({ onPaired, chybaZUrl }) {
  const [kod, setKod] = useState('');
  const [chyba, setChyba] = useState(chybaZUrl);
  const [busy, setBusy] = useState(false);

  async function odeslat(e) {
    e.preventDefault();
    setBusy(true);
    setChyba(null);
    try {
      await sparovat(kod);
      onPaired();
    } catch {
      setChyba('Kód nesedí nebo už neplatí. Požádejte sestru o nový.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="pacient parovani-obrazovka">
      <Logo height={44} />
      <h1>Naskenujte QR kód nebo zadejte kód od sestry</h1>
      <form onSubmit={odeslat} className="kod-form">
        <label htmlFor="kod" className="sr-only">
          Kód od sestry
        </label>
        <input
          id="kod"
          className="kod-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          placeholder="000000"
          value={kod}
          onChange={(e) => setKod(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <button type="submit" className="btn btn-primary btn-xl" disabled={kod.length !== 6 || busy}>
          Potvrdit
        </button>
      </form>
      {chyba && (
        <p className="box tone-pozor" role="alert">
          {chyba}
        </p>
      )}
    </main>
  );
}

/** Velké tlačítko „Je mi špatně“ → upozornění do sesterny. */
function JeMiSpatne() {
  const [odeslano, setOdeslano] = useState(false);
  const [chyba, setChyba] = useState(false);

  async function poslat() {
    setChyba(false);
    try {
      await upozornit('je_mi_zle');
      setOdeslano(true);
    } catch {
      setChyba(true);
    }
  }

  if (odeslano) {
    return (
      <div className="spatne-potvrzeni tone-ok" role="status">
        <Icon name="check" size={32} />
        <div>
          <strong>Sestra o vás ví.</strong> Zůstaňte v klidu, přijde za vámi.
        </div>
        <button type="button" className="btn btn-text" onClick={() => setOdeslano(false)}>
          Zavřít
        </button>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="btn-spatne" onClick={poslat}>
        <Icon name="zvonek" size={36} />
        Je mi špatně
      </button>
      {chyba && (
        <p className="box tone-lacneni" role="alert">
          Nepodařilo se to odeslat. Zazvoňte prosím na sestru tlačítkem u postele.
        </p>
      )}
    </>
  );
}

export default function PacientLayout() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const kodZUrl = params.get('kod');
  const [paruji, setParuji] = useState(Boolean(kodZUrl));
  const [chybaUrl, setChybaUrl] = useState(null);
  const live = useLive(planPacienta, { interval: 15000 });
  const { data, error, loading, reload } = live;

  // QR kód vede na /pacient?kod=123456 → spárujeme hned.
  useEffect(() => {
    if (!kodZUrl) return;
    sparovat(kodZUrl)
      .then(reload)
      .catch(() => setChybaUrl('Kód z QR už neplatí. Požádejte sestru o nový.'))
      .finally(() => {
        setParuji(false);
        params.delete('kod');
        setParams(params, { replace: true });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (paruji || (loading && !data && !error)) return <main className="pacient"><p className="hint">Načítám…</p></main>;
  if (error?.status === 401 || error?.message === 'unauthorized') {
    return <Parovani onPaired={() => { reload(); navigate('/pacient'); }} chybaZUrl={chybaUrl} />;
  }

  const domu = location.pathname === '/pacient';

  return (
    <PacientContext.Provider value={live}>
      <div className="pacient">
        <header className="pacient-head">
          {domu ? (
            <Logo variant="mark" height={44} />
          ) : (
            <Link to="/pacient" className="btn btn-secondary btn-zpet">
              <Icon name="zpet" /> Zpět
            </Link>
          )}
          <div className="pacient-kdo">
            <strong>{data?.pacient.jmeno}</strong>
            {data && <span>{velkePrvni(dayText(data.sim_cas))}</span>}
          </div>
          <Link to="/pacient/nastaveni" className="btn btn-icon" aria-label="Nastavení">
            <Icon name="nastaveni" size={30} />
          </Link>
        </header>

        {error && data && (
          <p className="box tone-pozor" role="status">
            Spojení se serverem vypadlo. Ukazuji poslední známý plán. Když si nejste jistí, zeptejte se sestry.
          </p>
        )}
        {data?.ceka_zmena && (
          <div className="banner-zmena tone-pozor" role="alert">
            <Icon name="zmena" size={32} />
            <strong>Váš plán se mění, zeptejte se sestry.</strong>
          </div>
        )}

        <main className="pacient-main">{data && <Outlet />}</main>

        <footer className="pacient-foot">
          <JeMiSpatne />
        </footer>
      </div>
    </PacientContext.Provider>
  );
}

const velkePrvni = (t) => t.charAt(0).toUpperCase() + t.slice(1);
