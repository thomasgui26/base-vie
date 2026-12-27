import { describe, expect, test } from 'vitest';
import { navUrl, parseLatLng, webUrl } from './nav';

describe('navUrl', () => {
  const p = { lat: 45.8139, lng: 6.2467 };
  test('ouvre l’itinéraire voiture dans l’appli choisie', () => {
    expect(navUrl('google', p)).toBe('https://www.google.com/maps/dir/?api=1&destination=45.8139,6.2467&travelmode=driving');
    expect(navUrl('waze', p)).toBe('https://waze.com/ul?ll=45.8139,6.2467&navigate=yes');
    expect(navUrl('apple', p)).toBe('https://maps.apple.com/?daddr=45.8139,6.2467&dirflg=d');
  });
});

describe('webUrl', () => {
  test('garde un lien complet et complète un lien sans https', () => {
    expect(webUrl('https://livetrack.garmin.com/session/1')).toBe('https://livetrack.garmin.com/session/1');
    expect(webUrl('livetrail.net/coureur?d=12')).toBe('https://livetrail.net/coureur?d=12');
  });

  test.each([[''], ['pas un lien'], ['javascript:alert(1)'], ['file:///etc/passwd']])('refuse « %s »', (text) => {
    expect(webUrl(text)).toBe('');
  });
});

describe('parseLatLng', () => {
  test.each([
    ['45.8139, 6.2467'],
    ['45.8139 6.2467'],
    ['45,8139 ; 6,2467'],
    ['geo:45.8139,6.2467?z=15'],
    ['https://www.google.com/maps?q=45.8139,6.2467'],
    ['https://www.google.com/maps/place/Col/@45.80,6.20,15z/data=!3m1!4b1!8m2!3d45.8139!4d6.2467'],
    ['https://www.google.com/maps/@45.8139,6.2467,15z'],
    ['https://waze.com/ul?ll=45.8139%2C6.2467&navigate=yes'],
    ['https://www.openstreetmap.org/?mlat=45.8139&mlon=6.2467#map=15/45.8/6.2'],
    ['https://www.openstreetmap.org/#map=15/45.8139/6.2467'],
  ])('lit %s', (text) => {
    const p = parseLatLng(text)!;
    expect(p.lat).toBeCloseTo(45.8139, 4);
    expect(p.lng).toBeCloseTo(6.2467, 4);
  });

  test('lit les degrés, minutes, secondes copiés depuis Google Maps', () => {
    const p = parseLatLng(`45°48'50.0"N 6°14'48.1"E`)!;
    expect(p.lat).toBeCloseTo(45.81389, 4);
    expect(p.lng).toBeCloseTo(6.2467, 4);
    expect(parseLatLng(`12°30'00"S 70°00'00"W`)).toEqual({ lat: -12.5, lng: -70 });
  });

  test.each([['bonjour'], ['95.2, 6.1'], ['https://maps.app.goo.gl/abc123'], ['']])('refuse « %s »', (text) => {
    expect(parseLatLng(text)).toBeNull();
  });
});
