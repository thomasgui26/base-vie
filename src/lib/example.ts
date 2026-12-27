import { timeline } from './plan';
import { addItem, addStop, createRace, packingList, setPacked, toggleItem, updateStop } from './race';
import type { Track } from './track';
import type { Waypoint } from './gpx';
import { waypointStops } from './importer';
import type { ItemGroup, Race } from './types';

const MIN = 60_000;
const HOUR = 60 * MIN;

type List = Partial<Record<ItemGroup, string[]>>;

const LISTS: Record<string, List> = {
  Départ: { donner: ['1 Flasque pleine'], verifier: ['Dossard accroché', 'Montre chargée'] },
  Semnoz: { donner: ['2 Flasques pleines', '3 Gels', '1 Banane'], recuperer: ['Frontale'] },
  Doussard: {
    donner: ['2 Flasques pleines', '4 Gels', '2 Compotes', '1 Sandwich', '1 Chaussettes sèches'],
    recuperer: ['Bâtons', 'Déchets'],
    verifier: ['Regarder l’état des pieds', 'Recharger la montre'],
  },
  'Col de la Forclaz': { donner: ['1 Frontale', '1 Veste chaude', '1 Bouillon'], verifier: ['Remettre de la crème'] },
  'Menthon-Saint-Bernard': { donner: ['1 Coca', '2 Gels'], recuperer: ['Déchets'] },
  Arrivée: { donner: ['1 Veste sèche', '1 Claquettes', '1 Boisson de récup'] },
};

/** Course de démonstration, déjà en cours, pour voir l'app en situation. */
export function exampleRace(track: Track, waypoints: Waypoint[], now: number): Race {
  const startAt = Math.floor((now - 5.75 * HOUR) / (5 * MIN)) * 5 * MIN;
  let race = createRace(
    { name: 'Tour du lac d’Annecy', sport: 'trail', runner: 'Camille', liveUrl: '', startAt, targetMin: 750, marginMin: 15 },
    track,
  );
  for (const stop of waypointStops(track, waypoints)) race = addStop(race, track, stop).race;

  const id = (name: string) => race.stops.find((s) => s.name === name)?.id ?? '';
  const drive = (min: number) => ({ min, manual: false, key: '' });
  race = updateStop(race, track, id('Semnoz'), { drive: drive(32) });
  race = updateStop(race, track, id('Col de Leschaux'), { assist: false, pauseMin: 0 });
  race = updateStop(race, track, id('Doussard'), {
    pauseMin: 12,
    drive: drive(38),
    cutoffAt: startAt + 9.5 * HOUR,
    notes: 'Se garer au parking du stade puis finir à pied, 300 m. Prévoir de la monnaie pour la buvette.',
  });
  race = updateStop(race, track, id('Col de la Forclaz'), { drive: drive(24) });
  race = updateStop(race, track, id('Menthon-Saint-Bernard'), { drive: drive(29), cutoffAt: startAt + 13 * HOUR });
  race = updateStop(race, track, race.stops.at(-1)!.id, { drive: drive(18), cutoffAt: startAt + 15 * HOUR });

  for (const stop of race.stops) {
    for (const [group, labels] of Object.entries(LISTS[stop.name] ?? {}) as [ItemGroup, string[]][]) {
      for (const text of labels) {
        const [, qty, label] = text.match(/^(\d+) (.+)$/) ?? [null, '1', text];
        race = addItem(race, stop.id, { label, qty: Number(qty), group });
      }
    }
  }
  for (const line of packingList(race)) race = setPacked(race, line.key, true);

  const plan = timeline(race, track, startAt - 1).stops;
  const [start, semnoz] = race.stops;
  race.log = { [start.id]: { out: startAt }, [semnoz.id]: { in: plan[1].planIn + 7 * MIN, out: plan[1].planOut + 9 * MIN } };
  const tick = (stopId: string, count: number) => {
    const items = race.stops.find((s) => s.id === stopId)?.items ?? [];
    for (const item of items.slice(0, count)) race = toggleItem(race, stopId, item.id);
  };
  tick(start.id, 9);
  tick(semnoz.id, 9);
  tick(id('Doussard'), 3);
  return race;
}
