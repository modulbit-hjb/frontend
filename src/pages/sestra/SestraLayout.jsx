// Rozvržení pro sestru/lékaře (desktop): hlavička, navigace a vyskakovací
// upozornění „Je mi špatně“ / „Zavolat sestru“ z tabletů.
// Bez přihlášení – vědomé zjednodušení (přihlášení je mimo zadání).
import { NavLink, Outlet, Link } from 'react-router-dom';
import { useState } from 'react';
import { seznamUpozorneni, vyriditUpozorneni, USE_MOCK } from '../../api.js';
import { useLive } from '../../live.js';
import Logo from '../../components/Logo.jsx';
import Icon from '../../components/Icon.jsx';
import { timeText } from '../../lib/time.js';

const SESTRA_KEY = 'planno-sestra';

export function jmenoSestry() {
  try {
    return localStorage.getItem(SESTRA_KEY) || '';
  } catch {
    return '';
  }
}

const TYP_UPOZORNENI = {
  je_mi_zle: { nadpis: 'Je mi špatně', tone: 'lacneni' },
  zavolat_sestru: { nadpis: 'Pacient volá sestru', tone: 'pozor' },
  nerozumi: { nadpis: 'Pacient nerozumí', tone: 'pozor' },
};

function Upozorneni() {
  const { data = [], reload } = useLive(seznamUpozorneni, { interval: 5000, ws: true });
  if (!data.length) return null;
  const u = data[0];
  const t = TYP_UPOZORNENI[u.typ] ?? TYP_UPOZORNENI.zavolat_sestru;

  async function jdu() {
    await vyriditUpozorneni(u.id, { vyridil: jmenoSestry() || 'sestra' });
    reload();
  }

  return (
    <div className="popup-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="upoz-nadpis">
      <div className={`popup tone-${t.tone}`}>
        <div className="popup-ikona">
          <Icon name="zvonek" size={40} />
        </div>
        <h2 id="upoz-nadpis">{t.nadpis}</h2>
        <p className="popup-pacient">
          <strong>{u.pacient.jmeno}</strong>
          {u.pacient.pokoj && <>, pokoj {u.pacient.pokoj}</>}
        </p>
        {u.veta && <p className="popup-veta">U věty: „{u.veta.text}“</p>}
        <p className="popup-cas">Ve {timeText(u.vytvoreno_at)}</p>
        <div className="popup-akce">
          <button type="button" className="btn btn-primary btn-lg" onClick={jdu}>
            Jdu tam
          </button>
          <Link className="btn btn-secondary" to={`/sestra/pacient/${u.pacient.id}`} onClick={jdu}>
            Otevřít pacienta
          </Link>
        </div>
        {data.length > 1 && <p className="popup-dalsi">Další upozornění: {data.length - 1}</p>}
      </div>
    </div>
  );
}

export default function SestraLayout() {
  const [jmeno, setJmeno] = useState(jmenoSestry);

  function zmenJmeno(e) {
    setJmeno(e.target.value);
    try {
      localStorage.setItem(SESTRA_KEY, e.target.value);
    } catch {
      /* nic */
    }
  }

  return (
    <div className="sestra">
      <header className="sestra-head">
        <Link to="/sestra" className="sestra-logo" aria-label="planno – seznam pacientů">
          <Logo height={34} />
        </Link>
        <nav className="sestra-nav" aria-label="Hlavní">
          <NavLink to="/sestra" end>Pacienti</NavLink>
          <NavLink to="/sestra/simulace">Simulace</NavLink>
          <NavLink to="/sestra/archiv">Archiv</NavLink>
        </nav>
        <label className="sestra-jmeno">
          <span>Sestra</span>
          <input value={jmeno} onChange={zmenJmeno} placeholder="Vaše jméno" autoComplete="off" />
        </label>
        {USE_MOCK && <span className="mock-badge" title="Data běží jen v tomto prohlížeči (VITE_MOCK_API)">Ukázková data</span>}
      </header>
      <main className="sestra-main">
        <Outlet />
      </main>
      <Upozorneni />
    </div>
  );
}
