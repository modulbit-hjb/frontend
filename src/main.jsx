import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import Sestra from './sestra/Sestra.jsx';
import { applyFontSize, loadFontSize } from './pismo.js';
import { applyLang } from './i18n/index.js';
import { aplikujNastaveni } from './nastaveni.js';
import './styles/tokens.css';
import './styles/app.css';
import './styles/sestra.css';
import './ripple.js'; // vlna při klepnutí

// Uloženou velikost písma, jazyk a vzhled nastavíme ještě před prvním vykreslením.
applyFontSize(loadFontSize());
applyLang();
aplikujNastaveni();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* /sestra = pohled sestry (desktop), všechno ostatní = tablet pacienta */}
    {location.pathname.startsWith('/sestra') ? <Sestra /> : <App />}
  </React.StrictMode>,
);
