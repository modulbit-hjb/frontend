// Čas v pražském pásmu pro <input type="datetime-local">.
// Karta má časy jako RFC 3339 s posunem ("2026-11-23T13:00:00+01:00").
const TZ = 'Europe/Prague';
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const rozloz = (d) => Object.fromEntries(parts.formatToParts(d).map((p) => [p.type, p.value]));

/** ISO → "2026-11-23T13:00" (pražský čas). Neplatné nebo prázdné → "". */
export function doInputu(iso) {
  const t = Date.parse(iso);
  if (!iso || Number.isNaN(t)) return '';
  const p = rozloz(new Date(t));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** "2026-11-23T13:00" (pražský čas) → "2026-11-23T13:00:00+01:00". */
export function zInputu(hodnota) {
  if (!hodnota) return null;
  const jakoUtc = Date.parse(`${hodnota}:00Z`);
  const p = rozloz(new Date(jakoUtc));
  const posun = Math.round((Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - jakoUtc) / 60000);
  const abs = Math.abs(posun);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${hodnota}:00${posun >= 0 ? '+' : '-'}${hh}:${mm}`;
}

const datumCas = new Intl.DateTimeFormat('cs-CZ', { timeZone: TZ, day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' });
/** ISO → "23. 11. 13:00" */
export const kratce = (iso) => (iso && !Number.isNaN(Date.parse(iso)) ? datumCas.format(new Date(iso)) : '–');
