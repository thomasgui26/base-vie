import { bearingDeg, haversineKm, planar, type LatLng } from './geo';
import type { RawPoint } from './gpx';

/** [lng, lat, altitude m, km depuis le départ, D+ cumulé m, D− cumulé m] */
export type TrackPoint = [lng: number, lat: number, ele: number, km: number, up: number, down: number];

export interface Track {
  hasEle: boolean;
  pts: TrackPoint[];
}

export interface TrackPosition extends LatLng {
  km: number;
  ele: number;
  up: number;
  down: number;
  bearing: number;
}

export interface TrackHit {
  km: number;
  distanceM: number;
  lat: number;
  lng: number;
}

/** Lissage de l'altitude : fenêtre en km de part et d'autre du point. */
const SMOOTH_KM = 0.04;
/** Une bosse plus petite que ça est du bruit de GPS, pas du dénivelé. */
const CLIMB_NOISE_M = 4;
const MAX_POINTS = 3000;

export function buildTrack(raw: RawPoint[]): Track {
  const points = raw.filter((p, i) => !i || p.lat !== raw[i - 1].lat || p.lng !== raw[i - 1].lng);
  const km: number[] = [0];
  for (let i = 1; i < points.length; i++) km.push(km[i - 1] + haversineKm(points[i - 1], points[i]));

  const known = points.filter((p) => p.ele !== null).length;
  const hasEle = known > points.length / 2;
  const ele = hasEle ? smooth(fillGaps(points.map((p) => p.ele)), km) : points.map(() => 0);

  const pts: TrackPoint[] = [];
  let up = 0;
  let down = 0;
  let ref = ele[0];
  for (let i = 0; i < points.length; i++) {
    const d = ele[i] - ref;
    // Sur le dernier point, on solde la montée ou la descente en cours.
    if (Math.abs(d) >= CLIMB_NOISE_M || (i === points.length - 1 && Math.abs(d) > 1)) {
      if (d > 0) up += d;
      else down -= d;
      ref = ele[i];
    }
    pts.push([points[i].lng, points[i].lat, ele[i], km[i], up, down]);
  }
  return { hasEle, pts: compact(pts).map(round) };
}

const to = (digits: number) => {
  const f = 10 ** digits;
  return (v: number) => Math.round(v * f) / f;
};
const [to0, to1, to4, to5] = [to(0), to(1), to(4), to(5)];

/** Précision utile seulement (environ 1 m), pour ne pas remplir la mémoire du téléphone. */
const round = ([lng, lat, ele, km, up, down]: TrackPoint): TrackPoint => [
  to5(lng),
  to5(lat),
  to1(ele),
  to4(km),
  to0(up),
  to0(down),
];

export function totals(track: Track) {
  const last = track.pts[track.pts.length - 1];
  return { km: last[3], up: last[4], down: last[5] };
}

/** Position à un kilomètre donné ; reste sur le tracé si le km dépasse ses bouts. */
export function pointAt(track: Track, km: number): TrackPosition {
  const { pts } = track;
  const target = Math.min(Math.max(km, 0), totals(track).km);
  const i = segmentAt(track, target);
  const a = pts[i];
  const b = pts[i + 1];
  const t = b[3] > a[3] ? (target - a[3]) / (b[3] - a[3]) : 0;
  const mix = (k: 0 | 1 | 2 | 4 | 5) => a[k] + (b[k] - a[k]) * t;
  return {
    km: target,
    lng: mix(0),
    lat: mix(1),
    ele: mix(2),
    up: mix(4),
    down: mix(5),
    bearing: bearingDeg({ lng: a[0], lat: a[1] }, { lng: b[0], lat: b[1] }),
  };
}

/** Coordonnées du tracé entre deux kilomètres, bouts compris. */
export function sliceTrack(track: Track, fromKm: number, toKm: number): [number, number][] {
  const start = pointAt(track, fromKm);
  const end = pointAt(track, toKm);
  const inside = track.pts.filter((p) => p[3] > start.km && p[3] < end.km).map((p): [number, number] => [p[0], p[1]]);
  return [[start.lng, start.lat], ...inside, [end.lng, end.lat]];
}

/**
 * Passages du tracé les plus proches d'un point, du plus proche au plus éloigné.
 * Un aller-retour ou une boucle qui repasse au même endroit donne plusieurs réponses.
 */
export function locate(track: Track, lng: number, lat: number): TrackHit[] {
  const { pts } = track;
  const toXY = planar(lat);
  const [px, py] = toXY(lng, lat);
  const hits: TrackHit[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const [ax, ay] = toXY(a[0], a[1]);
    const [bx, by] = toXY(b[0], b[1]);
    const len2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = len2 ? Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / len2)) : 0;
    hits.push({
      km: a[3] + (b[3] - a[3]) * t,
      distanceM: Math.hypot(ax + (bx - ax) * t - px, ay + (by - ay) * t - py),
      lng: a[0] + (b[0] - a[0]) * t,
      lat: a[1] + (b[1] - a[1]) * t,
    });
  }
  hits.sort((a, b) => a.distanceM - b.distanceM);
  const limit = hits[0].distanceM * 1.5 + 60;
  const kept: TrackHit[] = [];
  for (const hit of hits) {
    if (hit.distanceM > limit) break;
    if (kept.every((k) => Math.abs(k.km - hit.km) > 0.5)) kept.push(hit);
  }
  return kept;
}

/** Index du point qui précède ce kilomètre (toujours suivi d'un autre point). */
export function segmentAt(track: Track, km: number): number {
  const { pts } = track;
  let lo = 0;
  let hi = pts.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid][3] <= km) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function fillGaps(values: (number | null)[]): number[] {
  const known = values.flatMap((v, i) => (v === null ? [] : [i]));
  let next = 0;
  return values.map((v, i) => {
    if (v !== null) return v;
    while (next < known.length && known[next] < i) next++;
    const a = known[next - 1];
    const b = known[next];
    if (a === undefined) return values[b] as number;
    if (b === undefined) return values[a] as number;
    return (values[a] as number) + (((values[b] as number) - (values[a] as number)) * (i - a)) / (b - a);
  });
}

function smooth(ele: number[], km: number[]): number[] {
  let from = 0;
  let to = 0;
  let sum = 0;
  return ele.map((_, i) => {
    while (to < ele.length && km[to] <= km[i] + SMOOTH_KM) sum += ele[to++];
    while (km[from] < km[i] - SMOOTH_KM) sum -= ele[from++];
    return sum / (to - from);
  });
}

/** Retire les points inutiles en gardant la forme, le profil et les distances d'origine. */
function compact(pts: TrackPoint[]): TrackPoint[] {
  for (let tolerance = 3; ; tolerance *= 1.6) {
    const kept = simplify(pts, tolerance);
    if (kept.length <= MAX_POINTS) return kept;
  }
}

/** Douglas-Peucker en 3D (altitude comprise), tolérance en mètres. */
function simplify(pts: TrackPoint[], tolerance: number): TrackPoint[] {
  if (pts.length < 3) return pts;
  const toXY = planar(pts[0][1]);
  const xyz = pts.map((p) => [...toXY(p[0], p[1]), p[2]]);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  for (let range = stack.pop(); range; range = stack.pop()) {
    const [s, e] = range;
    const [ax, ay, az] = xyz[s];
    const [dx, dy, dz] = [xyz[e][0] - ax, xyz[e][1] - ay, xyz[e][2] - az];
    const len2 = dx * dx + dy * dy;
    let worst = tolerance;
    let at = -1;
    for (let i = s + 1; i < e; i++) {
      const [x, y, z] = xyz[i];
      const t = len2 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
      const d = Math.hypot(x - ax - t * dx, y - ay - t * dy, z - az - t * dz);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at > 0) {
      keep[at] = 1;
      stack.push([s, at], [at, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
