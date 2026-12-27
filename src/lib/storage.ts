import { newId } from './race';
import type { Track } from './track';
import type { Item, Race, Stop } from './types';

const RACE = 'basevie:race:';
const TRACK = 'basevie:track:';

const reviveItem = (raw: Partial<Item>): Item => ({
  id: raw.id ?? newId(),
  label: String(raw.label ?? ''),
  qty: raw.qty ?? 1,
  group: raw.group ?? 'donner',
  done: raw.done ?? false,
  packed: raw.packed ?? false,
});

const reviveStop = (raw: Partial<Stop>): Stop => ({
  id: raw.id ?? newId(),
  kind: raw.kind ?? 'ravito',
  name: raw.name ?? 'Ravito',
  km: raw.km ?? 0,
  assist: raw.assist ?? true,
  access: raw.access ?? null,
  pauseMin: raw.pauseMin ?? 0,
  plannedAt: raw.plannedAt ?? null,
  cutoffAt: raw.cutoffAt ?? null,
  drive: raw.drive ?? null,
  notes: raw.notes ?? '',
  items: (raw.items ?? []).map(reviveItem),
});

/** Relit une course en complétant ce qui manque : une ancienne sauvegarde reste utilisable. */
function reviveRace(value: unknown): Race | null {
  const raw = value as Partial<Race> | null;
  if (!raw || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  if (!Array.isArray(raw.stops) || raw.stops.length < 2) return null;
  return {
    id: raw.id,
    name: raw.name,
    sport: raw.sport ?? 'trail',
    runner: raw.runner ?? '',
    liveUrl: raw.liveUrl ?? '',
    startAt: raw.startAt ?? 0,
    targetMin: raw.targetMin ?? 60,
    marginMin: raw.marginMin ?? 15,
    stops: raw.stops.map(reviveStop),
    log: raw.log ?? {},
    createdAt: raw.createdAt ?? 0,
    updatedAt: raw.updatedAt ?? 0,
  };
}

const isTrack = (v: unknown): v is Track => {
  const t = v as Track | null;
  return !!t && Array.isArray(t.pts) && t.pts.length >= 2 && t.pts.every((p) => Array.isArray(p) && p.length === 6);
};

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function loadRaces(): Race[] {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(RACE))
    .map((key) => reviveRace(read(key)))
    .filter((race) => race !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadTrack(id: string): Track | null {
  const track = read(TRACK + id);
  return isTrack(track) ? track : null;
}

/** Lève une erreur si la mémoire du navigateur est pleine ou bloquée. */
export const saveRace = (race: Race) => localStorage.setItem(RACE + race.id, JSON.stringify(race));
export const saveTrack = (id: string, track: Track) => localStorage.setItem(TRACK + id, JSON.stringify(track));

export function deleteRace(id: string) {
  localStorage.removeItem(RACE + id);
  localStorage.removeItem(TRACK + id);
}

/* ---------- Fichier de sauvegarde ---------- */

const FORMAT = 'base-vie';

export const exportBackup = (race: Race, track: Track) => JSON.stringify({ format: FORMAT, version: 1, race, track });

export function readBackup(text: string): { race: Race; track: Track } {
  let data: { format?: string; race?: unknown; track?: unknown } | null = null;
  try {
    data = JSON.parse(text);
  } catch {
    // Traité juste en dessous.
  }
  const race = reviveRace(data?.race);
  if (data?.format !== FORMAT || !race || !isTrack(data.track)) {
    throw new Error('Ce fichier n’est pas une sauvegarde Base Vie.');
  }
  return { race, track: data.track };
}
