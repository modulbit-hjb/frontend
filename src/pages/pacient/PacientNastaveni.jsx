// Nastavení tabletu: velikost textu a rychlost hlasu.
import { FONT_SIZES, VOICE_RATES, setSetting, useSettings } from '../../lib/settings.js';
import { speak } from '../../lib/speech.js';
import { odhlasitTablet, USE_MOCK } from '../../api.js';
import { useNavigate } from 'react-router-dom';

export default function PacientNastaveni() {
  const s = useSettings();
  const navigate = useNavigate();

  return (
    <div className="nastaveni">
      <h1 className="pacient-nadpis">Nastavení</h1>

      <fieldset className="volba">
        <legend>Velikost textu</legend>
        {FONT_SIZES.map((f) => (
          <button key={f.key} type="button" className={`btn btn-volba volba-font-${f.key}`} aria-pressed={s.font === f.key} onClick={() => setSetting('font', f.key)}>
            {f.label}
          </button>
        ))}
      </fieldset>

      <fieldset className="volba">
        <legend>Rychlost hlasu</legend>
        {VOICE_RATES.map((r) => (
          <button
            key={r.key}
            type="button"
            className="btn btn-volba"
            aria-pressed={s.rate === r.key}
            onClick={() => {
              setSetting('rate', r.key);
              speak('Takhle rychle vám budu číst váš plán.', { rate: r.key });
            }}
          >
            {r.label}
          </button>
        ))}
      </fieldset>

      {USE_MOCK && (
        <p className="hint">
          Demo:{' '}
          <button type="button" className="btn-text" onClick={async () => { await odhlasitTablet(); navigate('/pacient'); location.reload(); }}>
            odpojit tento tablet
          </button>
        </p>
      )}
    </div>
  );
}
