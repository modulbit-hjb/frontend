// Obrazovky podle adresy:
//   /sestra…  sestra / lékař (desktop)
//   /pacient… tablet pacienta (bez spárování jen obrazovka s kódem)
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import SestraLayout from './pages/sestra/SestraLayout.jsx';
import SeznamPacientu from './pages/sestra/SeznamPacientu.jsx';
import DetailPacienta from './pages/sestra/DetailPacienta.jsx';
import Simulace from './pages/sestra/Simulace.jsx';
import PacientLayout from './pages/pacient/PacientLayout.jsx';
import PacientDomu from './pages/pacient/PacientDomu.jsx';
import PacientPlan from './pages/pacient/PacientPlan.jsx';
import PacientNastaveni from './pages/pacient/PacientNastaveni.jsx';
import Logo from './components/Logo.jsx';
import Icon from './components/Icon.jsx';

function Rozcestnik() {
  return (
    <main className="rozcestnik">
      <Logo height={56} />
      <p className="rozcestnik-claim">Co mě dnes čeká: srozumitelně, pohromadě a nahlas.</p>
      <div className="rozcestnik-volby">
        <Link to="/sestra" className="rozcestnik-volba">
          <Icon name="sestra" size={40} />
          <strong>Sestra a lékař</strong>
          <span>Pacienti, schvalování plánu, simulace</span>
        </Link>
        <Link to="/pacient" className="rozcestnik-volba">
          <Icon name="tablet" size={40} />
          <strong>Tablet pacienta</strong>
          <span>Plán dne u lůžka</span>
        </Link>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Rozcestnik />} />
      <Route path="/sestra" element={<SestraLayout />}>
        <Route index element={<SeznamPacientu />} />
        <Route path="archiv" element={<SeznamPacientu archiv />} />
        <Route path="simulace" element={<Simulace />} />
        <Route path="pacient/:id" element={<DetailPacienta />} />
      </Route>
      <Route path="/pacient" element={<PacientLayout />}>
        <Route index element={<PacientDomu />} />
        <Route path="plan" element={<PacientPlan />} />
        <Route path="nastaveni" element={<PacientNastaveni />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
