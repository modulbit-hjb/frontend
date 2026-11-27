// Práce s časem. Všechno se zobrazuje v čase nemocnice (Europe/Prague),
// ať je prohlížeč nastavený jakkoli.
// Pravidlo z postupu: v textech jen ABSOLUTNÍ časy („v 7:30“), nikdy „za 2 hodiny“.

const TZ = 'Europe/Prague';

const hm = new Intl.DateTimeFormat('cs-CZ', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const dm = new Intl.DateTimeFormat('cs-CZ', { timeZone: TZ, day: 'numeric', month: 'numeric' });
const wd = new Intl.DateTimeFormat('cs-CZ', { timeZone: TZ, weekday: 'long' });
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** ISO text → milisekundy, nebo null (null, prázdné, nebo nejde přečíst, např. „plánovaný příjem…“). */
export function ms(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
}

/** „7:30“ */
export const timeText = (iso) => hm.format(new Date(iso));

/** „24. 11.“ */
export const dateText = (iso) => dm.format(new Date(iso)).replace(/\.\s*/g, '. ').trim();

/** „úterý 24. 11.“ */
export const dayText = (iso) => `${wd.format(new Date(iso))} ${dateText(iso)}`;

/** „úterý 24. 11. 7:30“ */
export const dateTimeText = (iso) => `${dayText(iso)} ${timeText(iso)}`;

/** Kalendářní den v Praze jako „2026-11-24“ (pro porovnání „stejný den“). */
export const dayKey = (iso) => ymd.format(new Date(iso));

/**
 * Čas pro větu pacientovi: „v 7:30“, nebo „24. 11. v 7:30“, když jde o jiný den než `now`.
 * Úmyslně ne „zítra“: plán může zůstat schválený i přes půlnoc a „zítra“ by pak lhalo.
 */
export function atText(iso, nowIso) {
  if (nowIso && dayKey(iso) !== dayKey(nowIso)) return `${dateText(iso)} v ${timeText(iso)}`;
  return `v ${timeText(iso)}`;
}

/** ISO → hodnota pro <input type="datetime-local"> v pražském čase („2026-11-24T07:30“). */
export function toLocalInput(iso) {
  const p = Object.fromEntries(parts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Hodnota z <input type="datetime-local"> (pražský čas) → ISO s posunem, např. „…T07:30:00+01:00“. */
export function fromLocalInput(value) {
  if (!value) return null;
  // Posun Prahy pro daný okamžik zjistíme tak, že čas vyložíme jako UTC a podíváme se, co z něj Praha udělá.
  const asUtc = Date.parse(`${value}:00Z`);
  const p = Object.fromEntries(parts.formatToParts(new Date(asUtc)).map((x) => [x.type, x.value]));
  const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
  const offsetMin = Math.round((shown - asUtc) / 60000);
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const off = `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  return `${value}:00${off}`;
}
