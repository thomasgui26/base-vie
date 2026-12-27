import { beforeEach, describe, expect, test } from 'vitest';
import { createRace } from './race';
import { deleteRace, exportBackup, loadRaces, loadTrack, readBackup, saveRace, saveTrack } from './storage';
import { buildTrack } from './track';

const track = buildTrack(Array.from({ length: 20 }, (_, i) => ({ lat: 45 + i * 0.01, lng: 6, ele: 500 + i * 10 })));
const race = () =>
  createRace({ name: 'Tour', sport: 'trail', runner: 'Léa', liveUrl: '', startAt: 0, targetMin: 60, marginMin: 15 }, track);

beforeEach(() => localStorage.clear());

describe('mémoire du téléphone', () => {
  test('retrouve une course et son tracé', () => {
    const r = race();
    saveRace(r);
    saveTrack(r.id, track);
    expect(loadRaces()).toEqual([r]);
    expect(loadTrack(r.id)).toEqual(track);
  });

  test('supprime la course et son tracé', () => {
    const r = race();
    saveRace(r);
    saveTrack(r.id, track);
    deleteRace(r.id);
    expect(loadRaces()).toEqual([]);
    expect(loadTrack(r.id)).toBeNull();
  });

  test('ne perd pas les autres courses si une donnée est abîmée', () => {
    const r = race();
    saveRace(r);
    localStorage.setItem('basevie:race:casse', '{oups');
    expect(loadRaces()).toEqual([r]);
  });
});

describe('sauvegarde', () => {
  test('relit un fichier exporté', () => {
    const r = race();
    const back = readBackup(exportBackup(r, track));
    expect(back.race.name).toBe('Tour');
    expect(back.race.stops).toEqual(r.stops);
    expect(back.track).toEqual(track);
  });

  test('complète une sauvegarde à qui il manque des champs', () => {
    const r = race();
    const [start, finish] = r.stops;
    const old = { id: r.id, name: r.name, startAt: 5, stops: [{ id: start.id, kind: 'depart', name: 'Départ' }, { ...finish, items: [{ label: 'Gel' }] }] };
    const back = readBackup(JSON.stringify({ format: 'base-vie', version: 1, race: old, track })).race;
    expect(back.sport).toBe('trail');
    expect(back.log).toEqual({});
    expect(back.stops[0]).toMatchObject({ km: 0, assist: true, items: [], notes: '' });
    expect(back.stops[1].items[0]).toMatchObject({ label: 'Gel', qty: 1, group: 'donner', done: false });
  });

  test('refuse un fichier qui ne vient pas de l’app', () => {
    expect(() => readBackup('{"a":1}')).toThrow('Ce fichier n’est pas une sauvegarde Base Vie.');
    expect(() => readBackup('pas du json')).toThrow('Ce fichier n’est pas une sauvegarde Base Vie.');
  });
});
