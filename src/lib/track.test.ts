import { describe, expect, test } from 'vitest';
import { buildTrack, locate, pointAt, totals } from './track';
import type { RawPoint } from './gpx';

/** Ligne droite plein nord : 0,01° de latitude fait environ 1,112 km. */
const north = (n: number, ele: (i: number) => number | null = () => 500): RawPoint[] =>
  Array.from({ length: n }, (_, i) => ({ lat: 45 + i * 0.001, lng: 6, ele: ele(i) }));

describe('buildTrack', () => {
  test('mesure la distance le long du tracé', () => {
    expect(totals(buildTrack(north(101))).km).toBeCloseTo(11.12, 1);
  });

  test('compte le dénivelé sans gonfler avec le bruit du GPS', () => {
    const bruit = buildTrack(north(201, (i) => 500 + i * 2 + (i % 2 ? 1.5 : -1.5)));
    expect(totals(bruit).up).toBeGreaterThan(385);
    expect(totals(bruit).up).toBeLessThan(415);
    expect(totals(bruit).down).toBeLessThan(10);
  });

  test('allège le tracé sans changer sa longueur', () => {
    const track = buildTrack(north(5000));
    expect(track.pts.length).toBeLessThan(50);
    expect(totals(track).km).toBeCloseTo(4999 * 0.1112, 0);
  });

  test('reste assez léger pour la mémoire du téléphone', () => {
    const track = buildTrack(
      Array.from({ length: 20_000 }, (_, i) => ({
        lat: 45 + i * 0.00008 + Math.sin(i / 9) * 0.0004,
        lng: 6 + Math.sin(i / 40) * 0.003,
        ele: 900 + Math.sin(i / 300) * 400,
      })),
    );
    expect(track.pts.length).toBeLessThanOrEqual(3000);
    expect(JSON.stringify(track).length).toBeLessThan(180_000);
  });

  test('signale l’absence d’altitude', () => {
    const track = buildTrack(north(10, () => null));
    expect(track.hasEle).toBe(false);
    expect(totals(track).up).toBe(0);
  });

  test('comble quelques altitudes manquantes', () => {
    const track = buildTrack(north(50, (i) => (i === 25 ? null : 800)));
    expect(track.hasEle).toBe(true);
    expect(Math.min(...track.pts.map((p) => p[2]))).toBeGreaterThan(790);
  });
});

describe('pointAt', () => {
  const track = buildTrack(north(101, (i) => 500 + i * 5));

  test('trouve la position au milieu du parcours', () => {
    const p = pointAt(track, totals(track).km / 2);
    expect(p.lat).toBeCloseTo(45.05, 3);
    expect(p.lng).toBeCloseTo(6, 5);
    expect(p.ele).toBeGreaterThan(730);
    expect(p.ele).toBeLessThan(770);
  });

  test('reste sur le tracé avant le départ et après l’arrivée', () => {
    expect(pointAt(track, -5).lat).toBeCloseTo(45, 5);
    expect(pointAt(track, 9999).lat).toBeCloseTo(45.1, 5);
  });

  test('donne le cap du coureur', () => {
    expect(pointAt(track, 3).bearing).toBeCloseTo(0, 0);
  });
});

describe('locate', () => {
  test('ramène un point voisin sur le tracé', () => {
    const track = buildTrack(north(101));
    const [hit] = locate(track, 6.002, 45.05);
    expect(hit.km).toBeCloseTo(5.56, 1);
    expect(hit.distanceM).toBeGreaterThan(140);
    expect(hit.distanceM).toBeLessThan(170);
  });

  test('propose les deux passages d’un aller-retour', () => {
    const aller = north(101);
    const track = buildTrack([...aller, ...aller.slice(0, -1).reverse()]);
    const hits = locate(track, 6, 45.03);
    expect(hits).toHaveLength(2);
    expect(hits.map((h) => Math.round(h.km * 10) / 10).sort((a, b) => a - b)).toEqual([3.3, 18.9]);
  });
});
