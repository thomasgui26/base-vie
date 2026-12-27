import { describe, expect, test } from 'vitest';
import type { RawPoint } from './gpx';
import { costProfile, estimateTargetMin, timeline } from './plan';
import { buildTrack, totals, type Track } from './track';
import type { Race, Stop, StopLog } from './types';

const H = 3_600_000;
const MIN = 60_000;
const START = new Date(2026, 7, 28, 6, 0).getTime();

/** Parcours plat de 100 km plein nord. */
const flat = buildTrack(
  Array.from({ length: 101 }, (_, i): RawPoint => ({ lat: 40 + i * 0.0089932, lng: 6, ele: 500 })),
);

const stop = (id: string, km: number, extra: Partial<Stop> = {}): Stop => ({
  id,
  kind: 'ravito',
  name: id,
  km,
  assist: true,
  access: null,
  pauseMin: 0,
  plannedAt: null,
  cutoffAt: null,
  drive: null,
  notes: '',
  items: [],
  ...extra,
});

function race(ravitos: Stop[], log: Record<string, StopLog> = {}, extra: Partial<Race> = {}, track: Track = flat): Race {
  return {
    id: 'r',
    name: 'Course',
    sport: 'trail',
    runner: '',
    liveUrl: '',
    startAt: START,
    targetMin: 600,
    marginMin: 15,
    stops: [stop('depart', 0, { kind: 'depart' }), ...ravitos, stop('arrivee', totals(track).km, { kind: 'arrivee' })],
    log,
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  };
}

const at = (r: Race, now: number, track = flat) => {
  const t = timeline(r, track, now);
  return { ...t, get: (id: string) => t.stops.find((s) => s.id === id)! };
};

describe('coût de l’effort', () => {
  const climb = (gainPerKm: number) =>
    buildTrack(Array.from({ length: 101 }, (_, i): RawPoint => ({ lat: 45 + i * 0.0009, lng: 6, ele: 500 + i * (gainPerKm / 10) })));

  test('en trail, 100 m de montée coûtent comme 1 km de plat', () => {
    const track = climb(100);
    const cost = costProfile(track, 'trail').at(-1)!;
    expect(cost).toBeGreaterThan(totals(track).km + 9.3);
    expect(cost).toBeLessThan(totals(track).km + 10.7);
  });

  test('une descente raide de trail coûte plus que du plat', () => {
    const track = climb(-300);
    expect(costProfile(track, 'trail').at(-1)!).toBeGreaterThan(totals(track).km * 1.2);
  });

  test('propose un temps visé réaliste selon le sport', () => {
    expect(estimateTargetMin(flat, 'velo')).toBeLessThan(estimateTargetMin(flat, 'route'));
    expect(estimateTargetMin(flat, 'route')).toBeLessThan(estimateTargetMin(flat, 'trail'));
  });
});

describe('heures prévues', () => {
  test('arrive pile au temps visé, pauses comprises', () => {
    const t = at(race([stop('a', 30, { pauseMin: 10 }), stop('b', 60, { pauseMin: 20 })]), START - H);
    expect(t.get('arrivee').planIn).toBe(START + 10 * H);
    expect(t.get('a').planOut - t.get('a').planIn).toBe(10 * MIN);
  });

  test('prévoit un départ un peu plus rapide que la fin', () => {
    const t = at(race([stop('mi', 50)]), START - H);
    expect(t.get('mi').planIn).toBeGreaterThan(START + 4.6 * H);
    expect(t.get('mi').planIn).toBeLessThan(START + 5 * H);
  });

  test('respecte une heure saisie à la main et répartit le reste autour', () => {
    const manual = START + 4 * H;
    const t = at(race([stop('a', 25), stop('b', 50, { plannedAt: manual }), stop('c', 75)]), START - H);
    expect(t.get('b').planIn).toBe(manual);
    expect(t.get('a').planIn).toBeLessThan(START + 2 * H);
    expect(t.get('c').planIn).toBeGreaterThan(START + 6.5 * H);
    expect(t.get('arrivee').planIn).toBe(START + 10 * H);
  });

  test('ignore une heure saisie impossible, avant le passage précédent', () => {
    const t = at(race([stop('a', 25), stop('b', 50, { plannedAt: START - H })]), START - H);
    expect(t.get('b').planIn).toBeGreaterThan(t.get('a').planIn);
  });
});

describe('avant le départ', () => {
  test('attend au départ', () => {
    const t = at(race([stop('a', 30)]), START - H);
    expect(t.status).toBe('avant');
    expect(t.runner.km).toBe(0);
    expect(t.crewNextId).toBe('depart');
  });

  test('considère la course lancée à l’heure prévue même sans pointage', () => {
    const t = at(race([stop('a', 30)]), START + MIN);
    expect(t.status).toBe('course');
    expect(t.crewNextId).toBe('a');
  });

  test('décale tout quand le départ est donné en retard', () => {
    const r = race([stop('a', 30)], { depart: { out: START + 20 * MIN } });
    const t = at(r, START + 30 * MIN);
    expect(t.get('a').offset).toBe(20 * MIN);
  });
});

describe('pendant la course', () => {
  const ravitos = () => [stop('a', 25, { pauseMin: 10 }), stop('b', 50, { pauseMin: 10 }), stop('c', 75)];

  test('fait avancer le coureur entre deux pointages', () => {
    const r = race(ravitos());
    const k1 = at(r, START + H).runner.km;
    const k2 = at(r, START + 2 * H).runner.km;
    expect(k1).toBeGreaterThan(8);
    expect(k2).toBeGreaterThan(k1 + 8);
  });

  test('repousse les heures suivantes quand le coureur est plus lent que prévu', () => {
    const plan = at(race(ravitos()), START - H);
    const late = plan.get('a').planIn + 40 * MIN;
    const t = at(race(ravitos(), { a: { in: late, out: late + 10 * MIN } }), late + 11 * MIN);
    expect(t.get('a').offset).toBe(40 * MIN);
    expect(t.get('b').offset).toBeGreaterThan(50 * MIN);
    expect(t.get('arrivee').offset).toBeGreaterThan(t.get('b').offset);
    expect(t.crewNextId).toBe('b');
  });

  test('reste sur place entre « Arrivé » et « Reparti »', () => {
    const r = race(ravitos(), { a: { in: START + 2.5 * H } });
    const t = at(r, START + 2.5 * H + 4 * MIN);
    expect(t.runner.atStopId).toBe('a');
    expect(t.runner.km).toBe(25);
    expect(t.crewNextId).toBe('a');
    expect(t.get('a').here).toBe(true);
    expect(t.get('a').etaOut).toBe(START + 2.5 * H + 10 * MIN);
  });

  test('repousse le départ du ravito quand la pause dure plus que prévu', () => {
    const now = START + 2.5 * H + 25 * MIN;
    const t = at(race(ravitos(), { a: { in: START + 2.5 * H } }), now);
    expect(t.get('a').etaOut).toBe(now);
    expect(t.get('b').etaIn).toBeGreaterThan(now);
  });

  test('attend le coureur en retard juste avant le ravito', () => {
    const r = race(ravitos());
    const now = at(r, START - H).get('a').planIn + 30 * MIN;
    const t = at(r, now);
    expect(t.runner.overdueMs).toBe(30 * MIN);
    expect(t.get('a').etaIn).toBe(now);
    expect(t.runner.km).toBeLessThan(25);
    expect(t.runner.km).toBeGreaterThan(24);
    expect(t.crewNextId).toBe('a');
  });

  test('passe tout seul un ravito où l’équipe ne va pas', () => {
    const r = race([stop('col', 25, { assist: false }), stop('b', 50)]);
    const now = at(r, START - H).get('col').planIn + 30 * MIN;
    const t = at(r, now);
    expect(t.get('col').done).toBe(true);
    expect(t.runner.km).toBeGreaterThan(25);
    expect(t.runner.overdueMs).toBe(0);
    expect(t.crewNextId).toBe('b');
  });

  test('accepte un ravito non pointé quand le suivant l’est', () => {
    const t = at(race(ravitos(), { b: { in: START + 5 * H, out: START + 5.2 * H } }), START + 5.3 * H);
    expect(t.get('a').done).toBe(true);
    expect(t.get('a').in).toBeUndefined();
    expect(t.get('a').etaIn).toBeGreaterThan(START + 2 * H);
    expect(t.get('a').etaIn).toBeLessThan(START + 3 * H);
    expect(t.crewNextId).toBe('c');
  });

  test('termine la course à l’arrivée', () => {
    const t = at(race(ravitos(), { arrivee: { in: START + 11 * H } }), START + 12 * H);
    expect(t.status).toBe('fini');
    expect(t.elapsedMs).toBe(11 * H);
    expect(t.runner.km).toBeCloseTo(100, 0);
    expect(t.crewNextId).toBeNull();
  });
});

describe('heure de passage à un kilomètre', () => {
  const r = race([stop('a', 25, { pauseMin: 10 }), stop('b', 50)]);

  test('retombe sur les heures des ravitos', () => {
    const t = at(r, START - H);
    expect(t.timeAt(0)).toBe(START);
    expect(t.timeAt(25)).toBeCloseTo(t.get('a').etaIn, -3);
    expect(t.timeAt(50)).toBeCloseTo(t.get('b').etaIn, -3);
  });

  test('avance avec le tracé, pauses comprises', () => {
    const t = at(r, START - H);
    expect(t.timeAt(26)).toBeGreaterThan(t.get('a').etaOut);
    expect(t.timeAt(40)).toBeGreaterThan(t.timeAt(30));
  });
});

describe('équipe d’assistance', () => {
  test('donne l’heure de départ : arrivée du coureur, moins le trajet, moins la marge', () => {
    const r = race([stop('a', 25), stop('b', 50, { drive: { min: 40, manual: true, key: '' } })]);
    const t = at(r, START - H);
    expect(t.get('b').onSiteAt).toBe(t.get('b').etaIn - 15 * MIN);
    expect(t.get('b').leaveAt).toBe(t.get('b').etaIn - 55 * MIN);
    expect(t.get('b').tooFar).toBe(false);
  });

  test('ne fait jamais partir l’équipe avant que le coureur soit reparti du ravito précédent', () => {
    const r = race([stop('a', 25), stop('b', 30, { drive: { min: 25, manual: true, key: '' } })]);
    const t = at(r, START - H);
    expect(t.get('b').leaveAt).toBe(t.get('a').etaOut);
  });

  test('prévient quand le trajet est plus long que l’étape', () => {
    const r = race([stop('a', 25), stop('b', 30, { drive: { min: 90, manual: true, key: '' } })]);
    expect(at(r, START - H).get('b').tooFar).toBe(true);
  });

  test('mesure la marge sur la barrière horaire', () => {
    const r = race([stop('a', 25, { cutoffAt: START + 4 * H })]);
    const a = at(r, START - H).get('a');
    expect(a.cutoffMarginMs).toBe(START + 4 * H - a.etaIn);
  });
});
