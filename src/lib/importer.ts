import type { Waypoint } from './gpx';
import { locate, totals, type Track } from './track';

/** Au-delà, un point du GPX n'est pas sur le parcours. */
const NEAR_M = 400;
const MIN_GAP_KM = 0.2;

/** Points nommés du GPX qui peuvent devenir des ravitos. */
export function waypointStops(track: Track, waypoints: Waypoint[]): { name: string; km: number }[] {
  const end = totals(track).km;
  const stops: { name: string; km: number }[] = [];
  for (const w of waypoints) {
    const [hit] = locate(track, w.lng, w.lat);
    if (hit.distanceM > NEAR_M || hit.km < MIN_GAP_KM || hit.km > end - MIN_GAP_KM) continue;
    if (stops.some((s) => Math.abs(s.km - hit.km) < MIN_GAP_KM)) continue;
    stops.push({ name: w.name.trim(), km: hit.km });
  }
  return stops
    .sort((a, b) => a.km - b.km)
    .map((s, i) => ({ ...s, name: s.name || `Ravito ${i + 1}` }));
}
