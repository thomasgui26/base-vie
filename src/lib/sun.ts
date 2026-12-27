import type { LatLng } from './geo';

const rad = Math.PI / 180;

/** Hauteur du soleil au-dessus de l'horizon, en degrés (formules simplifiées, précises à ~0,5°). */
export function sunElevation(ms: number, { lat, lng }: LatLng): number {
  const d = ms / 86_400_000 - 10_957.5; // jours depuis le 1er janvier 2000 à midi UTC
  const g = (357.529 + 0.98560028 * d) * rad;
  const lambda = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const tilt = (23.439 - 0.00000036 * d) * rad;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(lambda));
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(lambda), Math.cos(lambda));
  const sidereal = (280.46061837 + 360.98564736629 * d + lng) * rad;
  const hour = sidereal - ascension;
  return (
    Math.asin(
      Math.sin(lat * rad) * Math.sin(declination) + Math.cos(lat * rad) * Math.cos(declination) * Math.cos(hour),
    ) / rad
  );
}

/** Assez sombre pour avoir besoin d'une frontale. */
export const isNight = (ms: number, at: LatLng) => sunElevation(ms, at) < -4;
