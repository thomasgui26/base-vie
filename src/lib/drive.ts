import type { LatLng } from './geo';

/**
 * Temps de trajet en voiture, en minutes, donné par le serveur public d'OSRM
 * (données OpenStreetMap). Rejette si le réseau manque ou si aucune route n'existe.
 */
export async function fetchDriveMin(from: LatLng, to: LatLng, signal?: AbortSignal): Promise<number> {
  const at = (p: LatLng) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`;
  const url = `https://router.project-osrm.org/route/v1/driving/${at(from)};${at(to)}?overview=false`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Trajet indisponible (${res.status})`);
  const data = (await res.json()) as { routes?: { duration: number }[] };
  const seconds = data.routes?.[0]?.duration;
  if (seconds === undefined) throw new Error('Aucune route entre ces deux points');
  return Math.ceil(seconds / 60);
}
