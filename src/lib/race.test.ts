import { describe, expect, test } from 'vitest';
import {
  accessOf,
  addItem,
  addStop,
  arrive,
  clearLog,
  copyItems,
  createRace,
  driveLegs,
  leave,
  packingList,
  parseItem,
  removeStop,
  replaceTrack,
  setPacked,
  toggleItem,
  updateStop,
} from './race';
import { buildTrack, pointAt } from './track';

const track = buildTrack(Array.from({ length: 101 }, (_, i) => ({ lat: 45 + i * 0.001, lng: 6, ele: 500 })));
const base = () =>
  createRace({ name: 'Test', sport: 'trail', runner: '', liveUrl: '', startAt: 0, targetMin: 120, marginMin: 15 }, track);
const withStop = (km: number, name = 'Ravito') => addStop(base(), track, { km, name });

describe('étapes', () => {
  test('crée la course avec un départ et une arrivée aux bouts du tracé', () => {
    const r = base();
    expect(r.stops.map((s) => [s.kind, Math.round(s.km * 10) / 10])).toEqual([
      ['depart', 0],
      ['arrivee', 11.1],
    ]);
  });

  test('range les ravitos par kilomètre, entre le départ et l’arrivée', () => {
    let r = addStop(base(), track, { km: 8, name: 'B' }).race;
    r = addStop(r, track, { km: 3, name: 'A' }).race;
    expect(r.stops.map((s) => s.name)).toEqual(['Départ', 'A', 'B', 'Arrivée']);
  });

  test('replace un ravito quand son kilomètre change', () => {
    const a = withStop(3, 'A');
    const b = addStop(a.race, track, { km: 8, name: 'B' });
    const r = updateStop(b.race, track, a.id, { km: 9 });
    expect(r.stops.map((s) => s.name)).toEqual(['Départ', 'B', 'A', 'Arrivée']);
  });

  test('garde un ravito sur le tracé même avec un kilomètre trop grand', () => {
    const { race, id } = withStop(500);
    const km = race.stops.find((s) => s.id === id)!.km;
    expect(km).toBeGreaterThan(11);
    expect(km).toBeLessThan(race.stops.at(-1)!.km);
  });

  test('ne déplace ni ne supprime le départ', () => {
    const r = base();
    expect(updateStop(r, track, r.stops[0].id, { km: 5 }).stops[0].km).toBe(0);
    expect(removeStop(r, r.stops[0].id).stops).toHaveLength(2);
  });

  test('supprime aussi les pointages du ravito retiré', () => {
    const { race, id } = withStop(3);
    expect(removeStop(arrive(race, id, 1000), id).log).toEqual({});
  });

  test('donne un point GPS sans rien saisir : la position sur le tracé', () => {
    const { race, id } = withStop(5);
    const stop = race.stops.find((s) => s.id === id)!;
    const p = pointAt(track, 5);
    expect(accessOf(stop, track)).toEqual({ lat: p.lat, lng: p.lng });
    expect(accessOf({ ...stop, access: { lat: 1, lng: 2 } }, track)).toEqual({ lat: 1, lng: 2 });
  });
});

describe('nouveau tracé', () => {
  const longer = buildTrack(Array.from({ length: 201 }, (_, i) => ({ lat: 45 + i * 0.001, lng: 6, ele: 500 })));
  const shorter = buildTrack(Array.from({ length: 31 }, (_, i) => ({ lat: 45 + i * 0.001, lng: 6, ele: 500 })));

  test('déplace l’arrivée au bout du nouveau tracé et garde les ravitos', () => {
    const r = replaceTrack(withStop(5).race, longer);
    expect(r.stops.map((s) => Math.round(s.km * 10) / 10)).toEqual([0, 5, 22.2]);
  });

  test('ramène sur le tracé un ravito qui dépasserait la nouvelle arrivée', () => {
    const r = replaceTrack(withStop(8).race, shorter);
    expect(r.stops[1].km).toBeLessThan(r.stops[2].km);
  });
});

describe('pointages', () => {
  test('note l’arrivée puis le départ', () => {
    const { race, id } = withStop(5);
    expect(leave(arrive(race, id, 1000), id, 5000).log[id]).toEqual({ in: 1000, out: 5000 });
  });

  test('corrige une arrivée saisie après le départ', () => {
    const { race, id } = withStop(5);
    expect(arrive(leave(race, id, 5000), id, 9000).log[id]).toEqual({ in: 9000, out: 9000 });
  });

  test('efface un pointage', () => {
    const { race, id } = withStop(5);
    expect(clearLog(arrive(race, id, 1000), id).log[id]).toBeUndefined();
  });
});

describe('choses à ne pas oublier', () => {
  test.each([
    ['2 flasques', 2, 'flasques'],
    ['3x gel', 3, 'gel'],
    ['Gel x4', 4, 'Gel'],
    ['Compote × 2', 2, 'Compote'],
    ['Frontale', 1, 'Frontale'],
    ['500 ml de boisson', 1, '500 ml de boisson'],
    ['20 g de sel', 1, '20 g de sel'],
  ])('lit la quantité dans « %s »', (text, qty, label) => {
    expect(parseItem(text)).toEqual({ qty, label });
  });

  test('additionne une chose déjà dans la liste au lieu de la doubler', () => {
    const { race, id } = withStop(5);
    const once = addItem(race, id, { label: 'Gel', qty: 2, group: 'donner' });
    const twice = addItem(once, id, { label: 'gels', qty: 1, group: 'donner' });
    expect(twice.stops[1].items.map((i) => [i.label, i.qty])).toEqual([['Gel', 3]]);
  });

  test('coche une chose', () => {
    const { race, id } = withStop(5);
    const r = addItem(race, id, { label: 'Gel', qty: 2, group: 'donner' });
    expect(toggleItem(r, id, r.stops[1].items[0].id).stops[1].items[0].done).toBe(true);
  });

  test('reprend la liste d’un autre ravito, décochée', () => {
    const a = withStop(3, 'A');
    const b = addStop(a.race, track, { km: 8, name: 'B' });
    let r = addItem(b.race, a.id, { label: 'Gel', qty: 2, group: 'donner' });
    r = toggleItem(r, a.id, r.stops[1].items[0].id);
    r = copyItems(r, a.id, b.id);
    expect(r.stops[2].items).toHaveLength(1);
    expect(r.stops[2].items[0]).toMatchObject({ label: 'Gel', qty: 2, done: false });
    expect(r.stops[2].items[0].id).not.toBe(r.stops[1].items[0].id);
  });
});

describe('à charger dans la voiture', () => {
  const build = () => {
    const a = withStop(3, 'A');
    const b = addStop(a.race, track, { km: 8, name: 'B' });
    let r = addItem(b.race, a.id, { label: 'Gel', qty: 2, group: 'donner' });
    r = addItem(r, b.id, { label: 'gels', qty: 3, group: 'donner' });
    r = addItem(r, b.id, { label: 'Changer de chaussettes', qty: 1, group: 'verifier' });
    return r;
  };

  test('totalise ce qu’il faut emporter, tous ravitos confondus', () => {
    const list = packingList(build());
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ label: 'Gel', qty: 5, packed: false });
    expect(list[0].stops.map((s) => [s.name, s.qty])).toEqual([
      ['A', 2],
      ['B', 3],
    ]);
  });

  test('coche une chose chargée pour tous les ravitos d’un coup', () => {
    const r = setPacked(build(), packingList(build())[0].key, true);
    expect(packingList(r)[0].packed).toBe(true);
  });
});

describe('trajets en voiture', () => {
  test('relie les points où l’équipe se rend, en sautant ceux sans assistance', () => {
    let r = addStop(base(), track, { km: 3, name: 'A' }).race;
    const col = addStop(r, track, { km: 5, name: 'Col' });
    r = updateStop(col.race, track, col.id, { assist: false });
    r = addStop(r, track, { km: 8, name: 'B' }).race;
    expect(driveLegs(r, track).map((l) => [l.from.name, l.to.name])).toEqual([
      ['Départ', 'A'],
      ['A', 'B'],
      ['B', 'Arrivée'],
    ]);
  });
});
