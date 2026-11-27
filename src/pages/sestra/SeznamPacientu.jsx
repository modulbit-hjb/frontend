// Seznam aktivních (nebo archivovaných) pacientů: stav schválení plánu,
// kdo čemu nerozumí (oranžová), upozornění, spárovaný tablet.
import { Link } from 'react-router-dom';
import { seznamPacientu, nahratUkazky, smazatVse, archivovat, USE_MOCK } from '../../api.js';
import { useLive } from '../../live.js';
import Icon from '../../components/Icon.jsx';
import NahratKartu from './NahratKartu.jsx';
import { dateTimeText } from '../../lib/time.js';

export default function SeznamPacientu({ archiv = false }) {
  const { data, error, loading, reload } = useLive(() => seznamPacientu({ archiv }), { interval: 5000, ws: true, deps: [archiv] });

  return (
    <div className="stranka">
      <div className="stranka-head">
        <h1>{archiv ? 'Archiv pacientů' : 'Pacienti na oddělení'}</h1>
        {!archiv && <NahratKartu onDone={reload} />}
      </div>

      {error && <p className="box tone-lacneni">Seznam se nepodařilo načíst ({error.message}).</p>}
      {loading && !data && <p className="hint">Načítám…</p>}

      {data && !data.length && (
        <div className="prazdno">
          {archiv ? (
            <p>Archiv je prázdný.</p>
          ) : (
            <>
              <p>Zatím tu nikdo není. Nahrajte kartu pacienta (JSON).</p>
              {USE_MOCK && (
                <button type="button" className="btn btn-secondary" onClick={async () => { await nahratUkazky(); reload(); }}>
                  Nahrát 5 modelových pacientů z podkladů
                </button>
              )}
            </>
          )}
        </div>
      )}

      {data?.length > 0 && (
        <table className="tabulka">
          <thead>
            <tr>
              <th>Pokoj</th>
              <th>Pacient</th>
              <th>Plán</th>
              <th>Pacient a plán</th>
              <th>Simulovaný čas</th>
              <th aria-label="Akce" />
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.id} className={p.upozorneni ? 'radek-lacneni' : p.nerozumi ? 'radek-pozor' : ''}>
                <td className="cislo">{p.pokoj ?? '–'}</td>
                <td>
                  <Link to={`/sestra/pacient/${p.id}`} className="pacient-odkaz">
                    {p.jmeno}
                  </Link>
                  <div className="hint">
                    {p.karta_id} · karta v{p.karta_verze}
                  </div>
                </td>
                <td>
                  {p.plan_stav === 'ceka' && (
                    <span className="stitek tone-pozor">
                      <Icon name="hodiny" size={18} /> Čeká na schválení
                    </span>
                  )}
                  {p.plan_stav === 'schvaleno' && (
                    <span className="stitek tone-ok">
                      <Icon name="check" size={18} /> Schváleno
                    </span>
                  )}
                </td>
                <td className="znacky">
                  {p.upozorneni > 0 && (
                    <span className="stitek tone-lacneni">
                      <Icon name="zvonek" size={18} /> Volá ({p.upozorneni})
                    </span>
                  )}
                  {p.nerozumi > 0 && (
                    <span className="stitek tone-pozor">
                      <Icon name="otaznik" size={18} /> Nerozumí ({p.nerozumi})
                    </span>
                  )}
                  {p.rozumi > 0 && (
                    <span className="stitek tone-ok">
                      <Icon name="check" size={18} /> Rozumí ({p.rozumi})
                    </span>
                  )}
                  <span className={`stitek ${p.sparovano ? 'tone-info' : 'tone-neutral'}`}>
                    <Icon name="tablet" size={18} /> {p.sparovano ? 'Tablet' : 'Bez tabletu'}
                  </span>
                </td>
                <td className="hint">{dateTimeText(p.sim_cas)}</td>
                <td>
                  {archiv ? (
                    <button type="button" className="btn btn-text" onClick={async () => { await archivovat(p.id, false); reload(); }}>
                      Vrátit z archivu
                    </button>
                  ) : (
                    <Link to={`/sestra/pacient/${p.id}`} className="btn btn-secondary btn-sm">
                      Otevřít
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {USE_MOCK && !archiv && data?.length > 0 && (
        <p className="hint demo-reset">
          Demo:{' '}
          <button type="button" className="btn-text" onClick={async () => { if (confirm('Smazat všechna ukázková data v tomto prohlížeči?')) { await smazatVse(); reload(); } }}>
            smazat všechna data
          </button>
        </p>
      )}
    </div>
  );
}
