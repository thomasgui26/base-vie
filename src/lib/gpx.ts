import { haversineKm } from './geo';

export interface RawPoint {
  lat: number;
  lng: number;
  ele: number | null;
}

export interface Waypoint {
  name: string;
  lat: number;
  lng: number;
}

export interface Gpx {
  name: string;
  points: RawPoint[];
  waypoints: Waypoint[];
}

/** Erreur dont le message est écrit pour être montré tel quel. */
export class GpxError extends Error {}

/** Deux segments séparés de moins que ça sont considérés comme un seul parcours. */
const JOIN_KM = 0.3;

const byTag = (root: Document | Element, tag: string) => Array.from(root.getElementsByTagNameNS('*', tag));

const childText = (el: Element, tag: string) =>
  Array.from(el.children)
    .find((c) => c.localName === tag)
    ?.textContent?.trim() ?? '';

function readPoint(el: Element): RawPoint | null {
  const lat = Number.parseFloat(el.getAttribute('lat') ?? '');
  const lng = Number.parseFloat(el.getAttribute('lon') ?? '');
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const ele = Number.parseFloat(childText(el, 'ele'));
  return { lat, lng, ele: Number.isFinite(ele) ? ele : null };
}

const readPoints = (parent: Element, tag: string) =>
  byTag(parent, tag)
    .map(readPoint)
    .filter((p) => p !== null);

const lengthKm = (points: RawPoint[]) =>
  points.reduce((sum, p, i) => (i ? sum + haversineKm(points[i - 1], p) : 0), 0);

export function parseGpx(text: string): Gpx {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const root = doc.documentElement;
  if (!root || root.localName !== 'gpx' || doc.getElementsByTagName('parsererror').length) {
    throw new GpxError('Ce fichier n’est pas un GPX lisible.');
  }

  let lines: { name: string; points: RawPoint[] }[] = byTag(doc, 'trk').flatMap((trk) =>
    byTag(trk, 'trkseg').map((seg) => ({ name: childText(trk, 'name'), points: readPoints(seg, 'trkpt') })),
  );
  if (!lines.some((l) => l.points.length > 1)) {
    lines = byTag(doc, 'rte').map((rte) => ({ name: childText(rte, 'name'), points: readPoints(rte, 'rtept') }));
  }

  // Les montres coupent souvent une trace en segments : on recolle ceux qui se suivent.
  const joined: typeof lines = [];
  for (const line of lines) {
    if (!line.points.length) continue;
    const previous = joined.at(-1);
    const last = previous?.points.at(-1);
    if (previous && last && haversineKm(last, line.points[0]) < JOIN_KM) previous.points.push(...line.points);
    else joined.push({ ...line, points: [...line.points] });
  }

  // Plusieurs parcours dans le même fichier : on garde le plus long.
  const best = joined
    .filter((l) => l.points.length > 1)
    .sort((a, b) => lengthKm(b.points) - lengthKm(a.points))[0];
  if (!best) throw new GpxError('Ce GPX ne contient pas de tracé.');

  const metadata = byTag(doc, 'metadata')[0];
  return {
    name: best.name || (metadata ? childText(metadata, 'name') : ''),
    points: best.points,
    waypoints: byTag(doc, 'wpt').flatMap((wpt) => {
      const p = readPoint(wpt);
      return p ? [{ name: childText(wpt, 'name'), lat: p.lat, lng: p.lng }] : [];
    }),
  };
}
