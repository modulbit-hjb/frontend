// Nastavení: velikost písma, zobrazení (kontrast, méně pohybu), rychlost hlasu, karty Celého plánu,
// podržení „Je mi špatně“ a jazyk. Vše se ukládá v tabletu (pismo.js, nastaveni.js, i18n/).
// Písmo, kontrast a hlas mají výchozí hodnotu podle karty pacienta (automatika.js, #43).
import { useState } from 'react';
import { FONT_SIZES, applyFontSize, loadFontSize } from '../pismo.js';
import { LANGUAGES, setLang, t, useLang } from '../i18n/index.js';
import { DRZET_VOLBY, HLAS_VOLBY, nastav, useNastaveni } from '../nastaveni.js';
import { rucne, useDuvody } from '../automatika.js';
import { ZamekVolba } from '../Zamek.jsx';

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
              rucne('pismo');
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

// Zapnout / vypnout: řádek s fajfkou (výběr není poznat jen podle barvy), název a krátký popis.
function Vypinac({ klic, zapnuto }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={zapnuto}
      className={`volba volba-jazyk volba-vypinac ${zapnuto ? 'on' : ''}`}
      onClick={() => {
        nastav({ [klic]: !zapnuto });
        rucne(klic);
      }}
    >
      <span className="fajfka" aria-hidden="true">
        {zapnuto ? '✓' : ''}
      </span>
      <span className="volba-popis">
        <span className="volba-nazev">{t(`${klic}.nazev`)}</span>
        <span className="pozn">{t(`${klic}.popis`)}</span>
      </span>
    </button>
  );
}

function Zobrazeni() {
  const { kontrast, klid } = useNastaveni();
  return (
    <div className="prepinac" role="group" aria-labelledby="zobrazeni-label">
      <span id="zobrazeni-label" className="prepinac-label">
        {t('zobrazeni.label')}
      </span>
      <div className="prepinac-jazyk">
        <Vypinac klic="kontrast" zapnuto={kontrast} />
        <Vypinac klic="klid" zapnuto={klid} />
      </div>
    </div>
  );
}

// Rychlost čtení nahlas (#22). U nedoslýchavého pacienta je výchozí „Pomaleji“ podle karty.
function HlasSwitch() {
  const { hlas } = useNastaveni();
  return (
    <div className="prepinac" role="group" aria-labelledby="hlas-label">
      <span id="hlas-label" className="prepinac-label">
        {t('rychlost.label')}
      </span>
      <div className="prepinac-dva">
        {HLAS_VOLBY.map((r) => (
          <button
            key={r}
            type="button"
            className={`volba ${hlas === r ? 'on' : ''}`}
            aria-pressed={hlas === r}
            onClick={() => {
              nastav({ hlas: r });
              rucne('hlas');
            }}
          >
            <span className="volba-nazev">{t(`rychlost.${r === 1 ? 'normalni' : 'pomaleji'}`)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Proč je tablet nastavený, jak je: „Podle vaší karty: větší písmo, pomalejší čtení.“
function PodleKarty() {
  const d = useDuvody();
  if (d.length === 0) return null;
  return (
    <p className="pozn podle-karty" role="note">
      {t('podleKarty.uvod')} {d.map((x) => t(`podleKarty.${x}`)).join(', ')}. {t('podleKarty.zmena')}
    </p>
  );
}

// Celý plán: karty oblastí zavřené (přehled) nebo hned otevřené. Platí při dalším otevření stránky.
function KartySwitch() {
  const { karty } = useNastaveni();
  return (
    <div className="prepinac" role="group" aria-labelledby="karty-label">
      <span id="karty-label" className="prepinac-label">
        {t('karty.label')}
      </span>
      <div className="prepinac-dva">
        {['zavrene', 'otevrene'].map((k) => (
          <button key={k} type="button" className={`volba ${karty === k ? 'on' : ''}`} aria-pressed={karty === k} onClick={() => nastav({ karty: k })}>
            {/* Náhled: zavřená karta = jeden pruh, otevřená = pruh s řádky pod ním */}
            <span className={`volba-karta ${k}`} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="volba-nazev">{t(`karty.${k}`)}</span>
            <span className="pozn">{t(`karty.${k}Popis`)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function DrzetSwitch() {
  const { drzet } = useNastaveni();
  return (
    <div className="prepinac" role="group" aria-labelledby="drzet-label" aria-describedby="drzet-popis">
      <span id="drzet-label" className="prepinac-label">
        {t('drzet.label')}
      </span>
      <p id="drzet-popis" className="pozn">
        {t('drzet.popis')}
      </p>
      <div className="prepinac-font">
        {DRZET_VOLBY.map((s) => (
          <button key={s} type="button" className={`volba ${drzet === s ? 'on' : ''}`} aria-pressed={drzet === s} onClick={() => nastav({ drzet: s })}>
            <span className="volba-vzorek vzorek-1" aria-hidden="true">
              {s} s
            </span>
            <span className="volba-nazev">{t(`drzet.${s}`)}</span>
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
      <PodleKarty />
      <FontSizeSwitch />
      <Zobrazeni />
      <HlasSwitch />
      <KartySwitch />
      <DrzetSwitch />
      <ZamekVolba />
      <LanguageSwitch />
    </>
  );
}
