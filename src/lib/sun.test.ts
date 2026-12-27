import { describe, expect, test } from 'vitest';
import { isNight } from './sun';

const annecy = { lat: 45.9, lng: 6.13 };

describe('isNight', () => {
  test.each([
    ['midi en juin', '2026-06-21T11:30:00Z', false],
    ['21 h 45 en juin, encore clair', '2026-06-21T19:45:00Z', false],
    ['23 h 30 en juin', '2026-06-21T21:30:00Z', true],
    ['18 h en décembre', '2026-12-21T17:00:00Z', true],
    ['9 h en décembre', '2026-12-21T08:00:00Z', false],
    ['3 h en août', '2026-08-29T01:00:00Z', true],
  ])('%s', (_, iso, night) => {
    expect(isNight(Date.parse(iso), annecy)).toBe(night);
  });
});
