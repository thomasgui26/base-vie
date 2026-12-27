import { describe, expect, test } from 'vitest';
import { parseGpx } from './gpx';

const wrap = (body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">${body}</gpx>`;
const pt = (lat: number, lon: number, ele?: number) =>
  `<trkpt lat="${lat}" lon="${lon}">${ele === undefined ? '' : `<ele>${ele}</ele>`}</trkpt>`;

describe('parseGpx', () => {
  test('lit les points, l’altitude et le nom de la trace', () => {
    const gpx = parseGpx(wrap(`<trk><name>Tour du lac</name><trkseg>${pt(45.9, 6.13, 447)}${pt(45.91, 6.14, 460.5)}</trkseg></trk>`));
    expect(gpx.name).toBe('Tour du lac');
    expect(gpx.points).toEqual([
      { lat: 45.9, lng: 6.13, ele: 447 },
      { lat: 45.91, lng: 6.14, ele: 460.5 },
    ]);
  });

  test('laisse l’altitude vide quand le fichier n’en a pas', () => {
    const gpx = parseGpx(wrap(`<trk><trkseg>${pt(45, 6)}${pt(45.1, 6)}</trkseg></trk>`));
    expect(gpx.points.map((p) => p.ele)).toEqual([null, null]);
  });

  test('recolle deux segments qui se suivent', () => {
    const gpx = parseGpx(
      wrap(`<trk><trkseg>${pt(45, 6)}${pt(45.01, 6)}</trkseg><trkseg>${pt(45.0101, 6)}${pt(45.02, 6)}</trkseg></trk>`),
    );
    expect(gpx.points).toHaveLength(4);
  });

  test('garde la trace la plus longue quand le fichier contient plusieurs parcours', () => {
    const court = `<trk><name>10 km</name><trkseg>${pt(45, 6)}${pt(45.01, 6)}</trkseg></trk>`;
    const long = `<trk><name>80 km</name><trkseg>${pt(46, 6)}${pt(46.5, 6)}${pt(46.7, 6)}</trkseg></trk>`;
    const gpx = parseGpx(wrap(court + long));
    expect(gpx.name).toBe('80 km');
    expect(gpx.points).toHaveLength(3);
  });

  test('accepte un itinéraire (rte) à la place d’une trace', () => {
    const gpx = parseGpx(wrap('<rte><rtept lat="45" lon="6"/><rtept lat="45.1" lon="6"/></rte>'));
    expect(gpx.points).toHaveLength(2);
  });

  test('récupère les points de passage nommés', () => {
    const gpx = parseGpx(
      wrap(`<wpt lat="45.05" lon="6"><name>Ravito 1</name></wpt><trk><trkseg>${pt(45, 6)}${pt(45.1, 6)}</trkseg></trk>`),
    );
    expect(gpx.waypoints).toEqual([{ name: 'Ravito 1', lat: 45.05, lng: 6 }]);
  });

  test('explique le problème quand le fichier n’est pas un GPX', () => {
    expect(() => parseGpx('bonjour')).toThrow('Ce fichier n’est pas un GPX lisible.');
  });

  test('explique le problème quand le GPX ne contient pas de tracé', () => {
    expect(() => parseGpx(wrap('<wpt lat="45" lon="6"/>'))).toThrow('Ce GPX ne contient pas de tracé.');
  });
});
