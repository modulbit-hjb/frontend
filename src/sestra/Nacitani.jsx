// Načítání a ukládání: místo samotného „Načítám…“ běžící hodiny (ručičky se točí).
// <Nacitani text="Načítám kartu…" /> = blok na místo obsahu, <Hodiny /> = malá ikona do tlačítka.

/** Hodiny s točícími se ručičkami. Velikost podle písma (1em), barva podle textu. */
export function Hodiny({ className = '' }) {
  return (
    <svg className={`s-hodiny ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" />
      <line className="s-hodiny-hodinova" x1="12" y1="12" x2="12" y2="7.5" />
      <line className="s-hodiny-minutova" x1="12" y1="12" x2="12" y2="5" />
    </svg>
  );
}

/** Blok „něco se načítá“: velké hodiny a text. */
export default function Nacitani({ text = 'Načítám…' }) {
  return (
    <p className="s-nacitani" role="status">
      <Hodiny className="velke" />
      {text}
    </p>
  );
}
