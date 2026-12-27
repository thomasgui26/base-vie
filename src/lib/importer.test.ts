import { describe, expect, test } from 'vitest';
import { waypointStops } from './importer';
import { buildTrack } from './track';

const track = buildTrack(Array.from({ length: 101 }, (_, i) => ({ lat: 45 + i * 0.001, lng: 6, ele: 500 })));

describe('waypointStops', () => {
  test('transforme en ravitos les points du GPX proches du tracé', () => {
    const stops = waypointStops(track, [{ name: 'Ravito 1', lat: 45.03, lng: 6.001 }]);
    expect(stops).toHaveLength(1);
    expect(stops[0].name).toBe('Ravito 1');
    expect(stops[0].km).toBeCloseTo(3.34, 1);
  });

  test('ignore les points loin du tracé, le départ et l’arrivée', () => {
    const stops = waypointStops(track, [
      { name: 'Parking P3', lat: 45.03, lng: 6.05 },
      { name: 'Départ', lat: 45, lng: 6 },
      { name: 'Arrivée', lat: 45.1, lng: 6 },
    ]);
    expect(stops).toEqual([]);
  });

  test('donne un nom aux points qui n’en ont pas', () => {
    expect(waypointStops(track, [{ name: '', lat: 45.05, lng: 6 }])[0].name).toBe('Ravito 1');
  });

  test('ne garde qu’un point quand deux tombent au même endroit', () => {
    const twice = [
      { name: 'Ravito', lat: 45.05, lng: 6 },
      { name: 'Ravito (eau)', lat: 45.0501, lng: 6 },
    ];
    expect(waypointStops(track, twice)).toHaveLength(1);
  });
});
