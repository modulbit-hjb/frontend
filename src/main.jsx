import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { applyFontSize, loadFontSize } from './pismo.js';
import { applyLang } from './i18n/index.js';
import './styles/tokens.css';
import './styles/app.css';
import './ripple.js'; // vlna při klepnutí

// Uloženou velikost písma a jazyk nastavíme ještě před prvním vykreslením.
applyFontSize(loadFontSize());
applyLang();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
