// Jméno sestry v hlavičce. Přihlášení není (mimo zadání): jméno jde do auditní stopy
// (kdo schválil, kdo opravil větu, kdo vyřídil upozornění…). Pamatuje si ho prohlížeč.
import { useEffect, useState } from 'react';
import { jmenoSestry, nastavitJmeno } from './api.js';

export default function Jmeno() {
  const [jmeno, setJmeno] = useState(jmenoSestry);
  const [upravuji, setUpravuji] = useState(false);
  const [text, setText] = useState('');

  useEffect(() => {
    const on = () => setJmeno(jmenoSestry());
    window.addEventListener('planno-jmeno', on);
    window.addEventListener('storage', on); // jiná záložka
    return () => {
      window.removeEventListener('planno-jmeno', on);
      window.removeEventListener('storage', on);
    };
  }, []);

  if (upravuji) {
    return (
      <form
        className="s-jmeno"
        onSubmit={(e) => {
          e.preventDefault();
          nastavitJmeno(text);
          setUpravuji(false);
        }}
      >
        <label htmlFor="s-jmeno-pole" className="sr-only">
          Vaše jméno
        </label>
        <input
          id="s-jmeno-pole"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setUpravuji(false)}
          placeholder="Např. Jana Nováková"
          maxLength={60}
          autoComplete="name"
        />
        <button type="submit" className="s-btn s-btn-sm s-btn-primary">
          Uložit
        </button>
      </form>
    );
  }

  return (
    <button
      type="button"
      className={`s-jmeno-tlacitko${jmeno ? '' : ' prazdne'}`}
      onClick={() => {
        setText(jmeno);
        setUpravuji(true);
      }}
      title="Jméno se zapisuje do historie změn"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
      </svg>
      {jmeno ? (
        <span>
          <span className="sr-only">Vaše jméno: </span>
          {jmeno}
        </span>
      ) : (
        <span>Zadejte své jméno</span>
      )}
    </button>
  );
}
