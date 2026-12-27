const NBSP = '\u202f';
const MIN = 60_000;

const oneDecimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const clock = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
const longDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const fmtKm = (km: number) => oneDecimal.format(km);
export const fmtInt = (n: number) => integer.format(n);
export const fmtClock = (ms: number) => clock.format(ms);
export const fmtDate = (ms: number) => longDate.format(ms);
export const fmtWeekday = (ms: number) => weekday.format(ms);

export const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/** Heure, précédée du jour quand ce n'est pas le même que la référence. */
export const fmtDayClock = (ms: number, ref: number) =>
  sameDay(ms, ref) ? fmtClock(ms) : `${fmtWeekday(ms)}${NBSP}${fmtClock(ms)}`;

const pad = (n: number) => String(n).padStart(2, '0');

export function fmtDuration(ms: number): string {
  if (Math.abs(ms) < MIN) return 'moins d’une minute';
  const min = Math.round(Math.abs(ms) / MIN);
  if (min < 60) return `${min}${NBSP}min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h}${NBSP}h${NBSP}${pad(min % 60)}` : `${h}${NBSP}h`;
  const rest = h % 24;
  return rest ? `${Math.floor(h / 24)}${NBSP}j ${rest}${NBSP}h` : `${h / 24}${NBSP}j`;
}

/** Écart signé au plan. */
export function fmtOffset(ms: number): string {
  if (Math.abs(ms) < MIN / 2) return 'à l’heure';
  return `${ms > 0 ? '+' : '−'}${fmtDuration(Math.max(Math.abs(ms), MIN))}`;
}

/** Chronomètre h:mm:ss. */
export function fmtStopwatch(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const tail = `${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return h ? `${h}:${tail}` : tail;
}

export const fmtLatLng = (p: { lat: number; lng: number }) => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
