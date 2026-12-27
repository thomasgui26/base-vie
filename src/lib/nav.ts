import type { LatLng } from './geo';

export type NavApp = 'google' | 'waze' | 'apple';

export const NAV_APPS: Record<NavApp, string> = {
  google: 'Google Maps',
  waze: 'Waze',
  apple: 'Plans (Apple)',
};

export function navUrl(app: NavApp, { lat, lng }: LatLng): string {
  const at = `${+lat.toFixed(6)},${+lng.toFixed(6)}`;
  switch (app) {
    case 'google':
      return `https://www.google.com/maps/dir/?api=1&destination=${at}&travelmode=driving`;
    case 'waze':
      return `https://waze.com/ul?ll=${at}&navigate=yes`;
    case 'apple':
      return `https://maps.apple.com/?daddr=${at}&dirflg=d`;
  }
}

/** Lien web utilisable tel quel, ou chaîne vide si ce n'en est pas un. */
export function webUrl(input: string): string {
  const text = input.trim();
  if (!text || /\s/.test(text)) return '';
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : '';
  } catch {
    return '';
  }
}

const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)`;

/** Du plus précis au plus vague : le repère d'un lieu avant le centre de la carte. */
const PATTERNS = [
  new RegExp(`!3d${NUM}!4d${NUM}`),
  new RegExp(`[?&]mlat=${NUM}&mlon=${NUM}`),
  new RegExp(`[?&](?:q|ll|query|destination|daddr|center|sll)=(?:loc:)?${NUM},\\s*${NUM}`),
  new RegExp(`^geo:${NUM},${NUM}`),
  new RegExp(`/@${NUM},${NUM}`),
  new RegExp(`#map=\\d+(?:\\.\\d+)?/${NUM}/${NUM}`),
  new RegExp(`^${NUM}\\s*[,;\\s]\\s*${NUM}$`),
];

const DMS = /(\d{1,3})°\s*(\d{1,2})['′’]\s*(\d{1,2}(?:[.,]\d+)?)["″”]?\s*([NSEWO])/gi;

const valid = (lat: number, lng: number): LatLng | null =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;

/** Lit des coordonnées ou un lien de carte collé par l'utilisateur. */
export function parseLatLng(input: string): LatLng | null {
  let text = input.trim();
  try {
    text = decodeURIComponent(text);
  } catch {
    // Texte avec un % isolé : on le lit tel quel.
  }

  const dms = [...text.matchAll(DMS)].map(([, d, m, s, side]) => {
    const value = Number(d) + Number(m) / 60 + Number(s.replace(',', '.')) / 3600;
    return /[SWO]/i.test(side) ? -value : value;
  });
  if (dms.length === 2) return valid(dms[0], dms[1]);

  // Virgules décimales à la française : « 45,8139 ; 6,2467 » ou « 45,8139 6,2467 ».
  const french = text.match(/^(-?\d{1,3}),(\d+)\s*[;\s]\s*(-?\d{1,3}),(\d+)$/);
  if (french) return valid(Number(`${french[1]}.${french[2]}`), Number(`${french[3]}.${french[4]}`));

  for (const pattern of PATTERNS) {
    const m = text.match(pattern);
    if (m) return valid(Number(m[1]), Number(m[2]));
  }
  return null;
}
