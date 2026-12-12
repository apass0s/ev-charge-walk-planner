/** Local-time parsing and display. Everything uses the browser's own timezone. */

const pad = (n) => String(n).padStart(2, '0');

export const toDateValue = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toTimeValue = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Combines <input type=date> and <input type=time> values as local time, or returns null. */
export function fromInputValues(dateValue, timeValue) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue ?? '');
  const t = /^(\d{2}):(\d{2})/.exec(timeValue ?? '');
  if (!d || !t || Number(d[1]) < 2000) return null;
  const date = new Date(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  return date.getMonth() === +d[2] - 1 ? date : null;
}

export const roundToMinute = (date) => new Date(Math.round(date.getTime() / 60_000) * 60_000);

export const formatTime = (date) => toTimeValue(roundToMinute(date));

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const formatDay = (date) => dayFormat.format(roundToMinute(date)).replace(',', '');

/** True when the given moments do not all fall on one local calendar day. */
export const spansDays = (...dates) =>
  new Set(dates.filter(Boolean).map((d) => toDateValue(roundToMinute(d)))).size > 1;

export function formatDuration(minutes) {
  if (minutes > 0 && minutes < 1) return 'under 1 min';
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** At most `digits` decimals, without trailing zeros. */
export const formatNumber = (value, digits = 1) => String(Number(value.toFixed(digits)));
export const formatSoc = (soc) => `${formatNumber(soc)}%`;
