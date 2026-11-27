// Vstupní bod aplikace.
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { applySettings } from './lib/settings.js';
import './styles/tokens.css';
import './styles/app.css';

// Uloženou velikost písma nastavíme ještě před prvním vykreslením.
applySettings();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
