// Polštík: maskot dětského režimu (pacient je dítě, viz ../backend/API.md „Dětský režim“).
// Vlastní postavička: polštářek s obličejem, ručičkama a nožičkama. Provází dítě plánem.
// Nálady: 'mava' (vítá), 'ukazuje' (co přijde), 'dycha' (klidné dýchání u „Je mi špatně“),
// 'spi' (noc), 'raduje' (Rozumím, hvězdička), 'premysli' (Nerozumím: zkusí to říct jinak),
// 'stoji' (klidně, bez pohybu). Je jen dekorace (aria-hidden), co říká, je vždy vedle v textu.
// Barvy přes třídy v app.css (.polstik-*), pohyb vypne prefers-reduced-motion i „Méně pohybu“.

// Tělo: polštář s vyboulenými stranami a „zmáčknutými“ rohy.
const TELO = 'M22 26 C45 17 75 17 98 26 C106 48 106 72 98 94 C75 103 45 103 22 94 C14 72 14 48 22 26 Z';

function Oci({ zavrene, nahoru = false }) {
  if (zavrene) {
    return (
      <g className="polstik-cara">
        <path d="M41 57 q6 5 12 0" />
        <path d="M67 57 q6 5 12 0" />
      </g>
    );
  }
  const y = nahoru ? -3 : 0;
  return (
    <g className="polstik-oci" transform={`translate(${nahoru ? 2 : 0} ${y})`}>
      <circle cx="47" cy="56" r="5" />
      <circle cx="73" cy="56" r="5" />
      <circle className="polstik-odlesk" cx="48.6" cy="54.2" r="1.6" />
      <circle className="polstik-odlesk" cx="74.6" cy="54.2" r="1.6" />
    </g>
  );
}

/**
 * @param nalada   'mava' | 'ukazuje' | 'dycha' | 'spi' | 'raduje' | 'premysli' | 'stoji'
 * @param className další třída (velikost, umístění)
 */
export default function Polstik({ nalada = 'mava', className = '' }) {
  const zavrene = nalada === 'dycha' || nalada === 'spi';
  return (
    <svg className={`polstik polstik-${nalada} ${className}`} viewBox="-6 -10 132 124" aria-hidden="true" focusable="false">
      <g className="polstik-postava">
        {/* nožičky */}
        <ellipse className="polstik-ruka" cx="45" cy="101" rx="8" ry="5" />
        <ellipse className="polstik-ruka" cx="75" cy="101" rx="8" ry="5" />
        {/* levá ručička: nahoře, když se raduje, jinak dole */}
        {nalada === 'raduje' ? (
          <ellipse className="polstik-ruka" cx="11" cy="40" rx="6.5" ry="10" transform="rotate(25 11 40)" />
        ) : (
          <ellipse className="polstik-ruka" cx="13" cy="70" rx="6.5" ry="9" transform="rotate(20 13 70)" />
        )}
        {/* pravá ručička podle nálady */}
        {nalada === 'mava' && (
          <g className="polstik-mavani">
            <ellipse className="polstik-ruka" cx="108" cy="42" rx="6.5" ry="10" transform="rotate(-25 108 42)" />
          </g>
        )}
        {nalada === 'ukazuje' && <ellipse className="polstik-ruka" cx="112" cy="62" rx="11" ry="6" transform="rotate(-8 112 62)" />}
        {(zavrene || nalada === 'stoji') && <ellipse className="polstik-ruka" cx="107" cy="70" rx="6.5" ry="9" transform="rotate(-20 107 70)" />}
        {nalada === 'raduje' && <ellipse className="polstik-ruka" cx="109" cy="40" rx="6.5" ry="10" transform="rotate(-25 109 40)" />}

        <path className="polstik-telo" d={TELO} />
        {/* prošití */}
        <path className="polstik-steh" d={TELO} transform="translate(60 60) scale(0.84) translate(-60 -60)" />
        {/* cípky v rozích */}
        <g className="polstik-cara">
          <path d="M22 26 l-6 -5 M22 26 l-7 -1" />
          <path d="M98 26 l6 -5 M98 26 l7 -1" />
          <path d="M22 94 l-6 5 M22 94 l-7 1" />
          <path d="M98 94 l6 5 M98 94 l7 1" />
        </g>

        <ellipse className="polstik-tvare" cx="37" cy="67" rx="6" ry="3.5" />
        <ellipse className="polstik-tvare" cx="83" cy="67" rx="6" ry="3.5" />
        <Oci zavrene={zavrene} nahoru={nalada === 'premysli'} />
        {nalada === 'dycha' ? (
          <ellipse className="polstik-pusa" cx="60" cy="71" rx="4" ry="3" />
        ) : nalada === 'raduje' ? (
          <path className="polstik-pusa-otevrena" d="M50 66 q10 13 20 0 z" />
        ) : nalada === 'premysli' ? (
          <path className="polstik-cara" d="M53 71 q4 -3 8 0 t8 0" />
        ) : (
          <path className="polstik-cara" d="M51 68 q9 8 18 0" />
        )}
        {/* přemýšlí: ručička u brady */}
        {nalada === 'premysli' && <ellipse className="polstik-ruka" cx="80" cy="84" rx="7" ry="6" />}

        {nalada === 'spi' && (
          <g className="polstik-cepice">
            <path className="polstik-cepice-latka" d="M30 30 C36 10 60 0 84 -2 C76 6 72 14 72 24 C58 20 44 22 30 30 Z" />
            <circle className="polstik-bambule" cx="86" cy="-3" r="6" />
          </g>
        )}
      </g>
      {nalada === 'raduje' && (
        <g className="polstik-hvezdy">
          <path className="polstik-hvezda" d="M60 -9 l3.2 6.6 7.2 1 -5.2 5 1.3 7.2 -6.5 -3.4 -6.5 3.4 1.3 -7.2 -5.2 -5 7.2 -1z" />
          <path className="polstik-jiskra" d="M24 4 v8 M20 8 h8 M96 4 v8 M92 8 h8" />
        </g>
      )}
      {nalada === 'premysli' && (
        <g className="polstik-otaznik">
          <circle cx="104" cy="6" r="13" />
          <text x="104" y="12" textAnchor="middle">?</text>
        </g>
      )}
      {nalada === 'spi' && (
        <g className="polstik-zzz">
          <text x="104" y="14">z</text>
          <text x="112" y="2">z</text>
        </g>
      )}
    </svg>
  );
}

/** Polštík a vedle něj bublina s tím, co říká (text je pro čtečku i hlasem dostupný). */
export function PolstikRika({ nalada, children, className = '' }) {
  return (
    <div className={`polstik-rika ${className}`}>
      <Polstik nalada={nalada} />
      <div className="polstik-bublina">{children}</div>
    </div>
  );
}
