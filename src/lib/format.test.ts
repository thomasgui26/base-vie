import { describe, expect, test } from 'vitest';
import { fmtClock, fmtDayClock, fmtDuration, fmtInt, fmtKm, fmtOffset } from './format';

const MIN = 60_000;
const at = (d: number, h: number, m: number) => new Date(2026, 7, d, h, m).getTime();
/** Les espaces insécables rendent les chaînes illisibles dans un test. */
const plain = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

describe('formats français', () => {
  test('heure', () => expect(fmtClock(at(28, 6, 5))).toBe('06:05'));

  test('ajoute le jour seulement s’il change', () => {
    expect(fmtDayClock(at(28, 14, 32), at(28, 6, 0))).toBe('14:32');
    expect(plain(fmtDayClock(at(29, 2, 10), at(28, 6, 0)))).toBe('sam. 02:10');
  });

  test.each([
    [40_000, 'moins d’une minute'],
    [42 * MIN, '42 min'],
    [72 * MIN, '1 h 12'],
    [120 * MIN, '2 h'],
    [(2 * 24 + 4) * 60 * MIN, '2 j 4 h'],
  ])('durée %d', (ms, text) => expect(plain(fmtDuration(ms))).toBe(text));

  test.each([
    [20_000, 'à l’heure'],
    [12 * MIN, '+12 min'],
    [-3 * MIN, '−3 min'],
    [65 * MIN, '+1 h 05'],
  ])('écart %d', (ms, text) => expect(plain(fmtOffset(ms))).toBe(text));

  test('distance et dénivelé', () => {
    expect(fmtKm(14.44)).toBe('14,4');
    expect(plain(fmtInt(2799.6))).toBe('2 800');
  });
});
