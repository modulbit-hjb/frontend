// Nastavení: velikost písma a jazyk (stejně jako v PillGaze).
import { useState } from 'react';
import { FONT_SIZES, applyFontSize, loadFontSize } from '../pismo.js';
import { LANGUAGES, setLang, t, useLang } from '../i18n/index.js';

function FontSizeSwitch() {
  const [size, setSize] = useState(loadFontSize);
  return (
    <div className="prepinac" role="group" aria-labelledby="font-label">
      <span id="font-label" className="prepinac-label">
        {t('font.label')}
      </span>
      <div className="prepinac-font">
        {FONT_SIZES.map((key, i) => (
          <button
            key={key}
            type="button"
            className={`volba ${size === key ? 'on' : ''}`}
            aria-pressed={size === key}
            onClick={() => {
              setSize(key);
              applyFontSize(key);
            }}
          >
            {/* Písmeno „A“ v rostoucí velikosti jako náhled + slovní popis */}
            <span className={`volba-vzorek vzorek-${i}`} aria-hidden="true">
              A
            </span>
            <span className="volba-nazev">{t(`font.${key}`)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Názvy jazyků jsou vždy v daném jazyce. Nepřeložené jazyky jsou zatím vypnuté.
function LanguageSwitch() {
  const lang = useLang();
  return (
    <div className="prepinac" role="group" aria-labelledby="lang-label">
      <span id="lang-label" className="prepinac-label">
        {t('lang.label')}
      </span>
      <div className="prepinac-jazyk">
        {LANGUAGES.map((l) => (
          <button
            key={l.key}
            type="button"
            lang={l.key}
            className={`volba volba-jazyk ${lang === l.key ? 'on' : ''}`}
            aria-pressed={lang === l.key}
            disabled={!l.hotovo}
            onClick={() => setLang(l.key)}
          >
            {/* Fajfka + podtržení, ať výběr není poznat jen podle barvy */}
            <span className="fajfka" aria-hidden="true">
              {lang === l.key ? '✓' : ''}
            </span>
            <span className="volba-nazev">{l.name}</span>
            {!l.hotovo && <span className="pozn">{t('lang.pripravujeme')}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Nastaveni() {
  return (
    <>
      <div>
        <h1 className="nadpis">{t('settings.title')}</h1>
        <p className="podnadpis">{t('settings.subtitle')}</p>
      </div>
      <FontSizeSwitch />
      <LanguageSwitch />
    </>
  );
}
