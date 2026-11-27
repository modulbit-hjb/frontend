// Domů: další vás čeká → plán stravy, léky, pití → Je mi špatně.
import { useEffect, useState } from 'react';
import { pacient } from '../pacient.js';
import { t } from '../i18n/index.js';
import { Lek, Menu, Skupina, Stav, useVzato } from '../components.jsx';

// Je noc (20:00–6:00 podle hodin tabletu)? Pro ukázku jde vynutit ?noc=1 nebo ?noc=0.
function jeNoc() {
  const vynutit = new URLSearchParams(location.search).get('noc');
  if (vynutit !== null) return vynutit === '1';
  const h = new Date().getHours();
  return h >= 20 || h < 6;
}

function useNoc() {
  const [noc, setNoc] = useState(jeNoc);
  useEffect(() => {
    const id = setInterval(() => setNoc(jeNoc()), 60000);
    return () => clearInterval(id);
  }, []);
  return noc;
}

export default function Domu() {
  const { dalsi, jidlo, strava, leky } = pacient;
  const [zavolano, setZavolano] = useState(false);
  const [vzato, prepnout] = useVzato();
  const noc = useNoc();
  const procText = `${t('proc', { text: jidlo.proc })} ${t('zeptejteSe')}`;

  return (
    <>
      <section className="dalsi" aria-labelledby="dalsi-label">
        <span className={`nebe ${noc ? 'mesic' : 'slunce'}`} aria-hidden="true" />
        <p id="dalsi-label" className="dalsi-label">
          {t('dalsi.label')}
        </p>
        <p className="dalsi-cas">
          {dalsi.cas}
          <span>{dalsi.kdy}</span>
        </p>
        <p className="dalsi-co">{dalsi.co}</p>
        <p className="dalsi-popis">{dalsi.popis}</p>
      </section>

      <div className="menus">
        <Menu nadpis={t('menu.strava')} stav={<Stav ano={jidlo.jist.ted}>{t('stav.jist')}</Stav>}>
          <div className="dieta">
            <p className="radek-nazev">{strava.dieta}</p>
            <p>{strava.text}</p>
          </div>
          <Skupina sloveso={t('sloveso.jist')} data={jidlo.jist} />
          <p className="pozn">{procText}</p>
        </Menu>

        <Menu nadpis={t('menu.leky')}>
          <ol className="osa">
            {leky.map((skupina) => (
              <li key={skupina.cas} className={`osa-bod ${skupina.ted ? 'ted' : ''}`}>
                <p className="osa-cas">
                  {skupina.cas} <span>{skupina.kdy}</span>
                </p>
                <ul className="seznam">
                  {skupina.polozky.map((l) => (
                    <Lek key={l.zdroj[0]} lek={l} vzato={vzato.has(l.zdroj[0])} onPrepnout={() => prepnout(l.zdroj[0])} />
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Menu>

        <Menu nadpis={t('menu.piti')} stav={<Stav ano={jidlo.pit.ted}>{t('stav.pit')}</Stav>}>
          <Skupina sloveso={t('sloveso.pit')} data={jidlo.pit} />
          <p className="pozn">{procText}</p>
        </Menu>
      </div>

      {/* TODO backend: POST /api/pacient/upozorneni { typ: 'je_mi_zle' }, odvolání DELETE téhož upozornění */}
      {zavolano ? (
        <div className="zavolano" role="status">
          <p className="zavolano-text">{t('spatne.zavolano')}</p>
          <button type="button" className="odvolat" onClick={() => setZavolano(false)}>
            {t('spatne.odvolat')}
          </button>
        </div>
      ) : (
        <button type="button" className="spatne" onClick={() => setZavolano(true)}>
          {t('spatne.tlacitko')}
        </button>
      )}
    </>
  );
}
