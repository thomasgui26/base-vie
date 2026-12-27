export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_KM = 6371.0088;
const rad = (deg: number) => (deg * Math.PI) / 180;

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Cap en degrés, 0 = nord, 90 = est. */
export function bearingDeg(a: LatLng, b: LatLng): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Projection plane locale, en mètres : exacte à l'échelle d'une course. */
export function planar(lat0: number) {
  const kx = (Math.cos(rad(lat0)) * Math.PI * EARTH_KM * 1000) / 180;
  const ky = (Math.PI * EARTH_KM * 1000) / 180;
  return (lng: number, lat: number): [x: number, y: number] => [lng * kx, lat * ky];
}

/** Position d'un point sur la carte du monde Web Mercator, de 0 à 1. */
export function mercator(lng: number, lat: number): [x: number, y: number] {
  const r = rad(lat);
  return [(lng + 180) / 360, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2];
}
