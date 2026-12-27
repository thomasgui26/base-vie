import type { LatLng } from './geo';
import { pointAt, totals, type Track } from './track';
import type { Item, ItemGroup, Race, Stop, StopKind, StopLog } from './types';

export const newId = () => Math.random().toString(36).slice(2, 10);

const makeStop = (kind: StopKind, name: string, km: number): Stop => ({
  id: newId(),
  kind,
  name,
  km,
  assist: true,
  access: null,
  pauseMin: kind === 'ravito' ? 5 : 0,
  plannedAt: null,
  cutoffAt: null,
  drive: null,
  notes: '',
  items: [],
});

const touch = (race: Race, patch: Partial<Race>): Race => ({ ...race, ...patch, updatedAt: Date.now() });

export type RaceSettings = Pick<Race, 'name' | 'sport' | 'runner' | 'liveUrl' | 'startAt' | 'targetMin' | 'marginMin'>;

export function createRace(settings: RaceSettings, track: Track): Race {
  const now = Date.now();
  return {
    id: newId(),
    ...settings,
    stops: [makeStop('depart', 'Départ', 0), makeStop('arrivee', 'Arrivée', totals(track).km)],
    log: {},
    createdAt: now,
    updatedAt: now,
  };
}

export const updateRace = (race: Race, patch: Partial<RaceSettings>) => touch(race, patch);

/* ---------- Étapes ---------- */

const KIND_ORDER: Record<StopKind, number> = { depart: 0, ravito: 1, arrivee: 2 };

const sortStops = (stops: Stop[]) =>
  [...stops].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.km - b.km);

/** Un ravito reste toujours entre le départ et l'arrivée. */
const clampKm = (km: number, track: Track) => {
  const end = totals(track).km;
  const edge = Math.min(0.1, end / 100);
  return Math.min(Math.max(km, edge), end - edge);
};

export function addStop(race: Race, track: Track, stop: { km: number; name: string; access?: LatLng | null }) {
  const created: Stop = { ...makeStop('ravito', stop.name, clampKm(stop.km, track)), access: stop.access ?? null };
  return { race: touch(race, { stops: sortStops([...race.stops, created]) }), id: created.id };
}

export function updateStop(race: Race, track: Track, id: string, patch: Partial<Omit<Stop, 'id' | 'kind'>>): Race {
  return touch(race, {
    stops: sortStops(
      race.stops.map((s) => {
        if (s.id !== id) return s;
        const next = { ...s, ...patch };
        next.km = s.kind === 'ravito' ? clampKm(next.km, track) : s.km;
        return next;
      }),
    ),
  });
}

export function removeStop(race: Race, id: string): Race {
  const stop = race.stops.find((s) => s.id === id);
  if (stop?.kind !== 'ravito') return race;
  const { [id]: _, ...log } = race.log;
  return touch(race, { stops: race.stops.filter((s) => s.id !== id), log });
}

/** Change de GPX en gardant les ravitos à leur kilomètre. */
export function replaceTrack(race: Race, track: Track): Race {
  return touch(race, {
    stops: race.stops.map((s) =>
      s.kind === 'depart' ? s : { ...s, km: s.kind === 'arrivee' ? totals(track).km : clampKm(s.km, track) },
    ),
  });
}

/** Point GPS où l'équipe se rend : celui choisi, sinon l'endroit du ravito sur le tracé. */
export function accessOf(stop: Stop, track: Track): LatLng {
  if (stop.access) return stop.access;
  const { lat, lng } = pointAt(track, stop.km);
  return { lat, lng };
}

/* ---------- Pointages ---------- */

const setLog = (race: Race, id: string, entry: StopLog) => touch(race, { log: { ...race.log, [id]: entry } });

export function arrive(race: Race, id: string, at: number): Race {
  const { out } = race.log[id] ?? {};
  return setLog(race, id, out === undefined ? { in: at } : { in: at, out: Math.max(out, at) });
}

export function leave(race: Race, id: string, at: number): Race {
  const { in: arrived } = race.log[id] ?? {};
  return setLog(race, id, arrived === undefined ? { out: at } : { in: Math.min(arrived, at), out: at });
}

export function clearLog(race: Race, id: string): Race {
  const { [id]: _, ...log } = race.log;
  return touch(race, { log });
}

export const resetLogs = (race: Race): Race =>
  touch(race, {
    log: {},
    stops: race.stops.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, done: false })) })),
  });

/* ---------- Choses à ne pas oublier ---------- */

const UNITS = /^(g|kg|mg|ml|cl|dl|l|cm|m|km|min|h|%|€)\b/i;

/** « 2 flasques », « 3x gel », « gel x4 » : sépare la quantité du nom. */
export function parseItem(text: string): { qty: number; label: string } {
  const clean = text.trim().replace(/\s+/g, ' ');
  const before = clean.match(/^(\d{1,2})\s*[x×]?\s+(.+)$/i);
  if (before && !UNITS.test(before[2])) return { qty: Math.max(1, Number(before[1])), label: before[2] };
  const after = clean.match(/^(.+?)\s*[x×]\s*(\d{1,2})$/i);
  if (after) return { qty: Math.max(1, Number(after[2])), label: after[1] };
  return { qty: 1, label: clean };
}

/** « Gel », « gels » et « GEL » sont la même chose. */
export const itemKey = (label: string) =>
  label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .map((word) => (word.length > 3 ? word.replace(/[sx]$/, '') : word))
    .join(' ')
    .trim();

const mapItems = (race: Race, stopId: string, fn: (items: Item[]) => Item[]) =>
  touch(race, { stops: race.stops.map((s) => (s.id === stopId ? { ...s, items: fn(s.items) } : s)) });

export interface NewItem {
  label: string;
  qty: number;
  group: ItemGroup;
}

const mergeItem = (items: Item[], item: NewItem): Item[] => {
  const same = items.find((i) => i.group === item.group && itemKey(i.label) === itemKey(item.label));
  return same
    ? items.map((i) => (i === same ? { ...i, qty: i.qty + item.qty, done: false, packed: false } : i))
    : [...items, { id: newId(), ...item, done: false, packed: false }];
};

export function addItem(race: Race, stopId: string, item: NewItem): Race {
  return item.label.trim() ? mapItems(race, stopId, (items) => mergeItem(items, item)) : race;
}

export const updateItem = (race: Race, stopId: string, itemId: string, patch: Partial<Omit<Item, 'id'>>) =>
  mapItems(race, stopId, (items) => items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)));

export const toggleItem = (race: Race, stopId: string, itemId: string) =>
  mapItems(race, stopId, (items) => items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)));

export const removeItem = (race: Race, stopId: string, itemId: string) =>
  mapItems(race, stopId, (items) => items.filter((i) => i.id !== itemId));

export function copyItems(race: Race, fromId: string, toId: string): Race {
  const source = race.stops.find((s) => s.id === fromId)?.items ?? [];
  return mapItems(race, toId, (items) =>
    source.reduce((acc, { label, qty, group }) => mergeItem(acc, { label, qty, group }), items),
  );
}

export interface PackingLine {
  key: string;
  label: string;
  qty: number;
  packed: boolean;
  stops: { id: string; name: string; qty: number }[];
}

/** Tout ce qu'il faut mettre dans la voiture, additionné sur tous les ravitos. */
export function packingList(race: Race): PackingLine[] {
  const lines = new Map<string, PackingLine>();
  for (const stop of race.stops) {
    for (const item of stop.items) {
      if (item.group !== 'donner') continue;
      const key = itemKey(item.label);
      const line = lines.get(key) ?? { key, label: item.label, qty: 0, packed: true, stops: [] };
      line.qty += item.qty;
      line.packed &&= item.packed;
      line.stops.push({ id: stop.id, name: stop.name, qty: item.qty });
      lines.set(key, line);
    }
  }
  return [...lines.values()];
}

export const setPacked = (race: Race, key: string, packed: boolean) =>
  touch(race, {
    stops: race.stops.map((s) => ({
      ...s,
      items: s.items.map((i) => (i.group === 'donner' && itemKey(i.label) === key ? { ...i, packed } : i)),
    })),
  });

/* ---------- Trajets de l'équipe ---------- */

export interface DriveLeg {
  from: Stop;
  to: Stop;
  a: LatLng;
  b: LatLng;
  key: string;
}

const coordKey = (p: LatLng) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;

export function driveLegs(race: Race, track: Track): DriveLeg[] {
  const crew = race.stops.filter((s) => s.assist || s.kind !== 'ravito');
  return crew.slice(1).map((to, i) => {
    const from = crew[i];
    const a = accessOf(from, track);
    const b = accessOf(to, track);
    return { from, to, a, b, key: `${coordKey(a)}>${coordKey(b)}` };
  });
}
