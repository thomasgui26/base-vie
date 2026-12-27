import { useSyncExternalStore } from 'react';
import type { NavApp } from './lib/nav';
import { deleteRace, loadRaces, loadTrack, saveRace, saveTrack } from './lib/storage';
import type { Track } from './lib/track';
import type { Race } from './lib/types';
import type { MapMode } from './map/style';

export interface Prefs {
  nav: NavApp;
  mapMode: MapMode;
}

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'erreur';
  action?: { label: string; run: () => void };
}

const PREFS = 'basevie:prefs';

function loadPrefs(): Prefs {
  const defaults: Prefs = { nav: 'google', mapMode: 'satellite' };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') };
  } catch {
    return defaults;
  }
}

let races = loadRaces();
let prefs = loadPrefs();
let toasts: Toast[] = [];
const tracks = new Map<string, Track | null>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// Deux onglets ouverts sur la même course restent d'accord.
addEventListener('storage', () => {
  races = loadRaces();
  prefs = loadPrefs();
  tracks.clear();
  notify();
});

export const useRaces = () => useSyncExternalStore(subscribe, () => races);
export const usePrefs = () => useSyncExternalStore(subscribe, () => prefs);
export const useToasts = () => useSyncExternalStore(subscribe, () => toasts);

export function getTrack(id: string): Track | null {
  if (!tracks.has(id)) tracks.set(id, loadTrack(id));
  return tracks.get(id) ?? null;
}

let toastId = 0;
export function toast(text: string, options: Partial<Pick<Toast, 'tone' | 'action'>> = {}) {
  const id = ++toastId;
  // Un seul message à la fois : « Annuler » concerne toujours la dernière action.
  toasts = [{ id, text, tone: 'info', ...options }];
  notify();
  setTimeout(() => closeToast(id), options.action ? 7000 : 4500);
}

export function closeToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  notify();
}

const persist = (save: () => void) => {
  try {
    save();
    return true;
  } catch {
    toast('Mémoire du navigateur pleine ou bloquée : exporte cette course, puis supprime-en une ancienne.', {
      tone: 'erreur',
    });
    return false;
  }
};

/** Enregistre une course, nouvelle ou modifiée. */
export function putRace(race: Race) {
  races = races.some((r) => r.id === race.id) ? races.map((r) => (r.id === race.id ? race : r)) : [race, ...races];
  persist(() => saveRace(race));
  notify();
}

export function changeRace(id: string, change: (race: Race) => Race) {
  const race = races.find((r) => r.id === id);
  if (race) putRace(change(race));
}

export function putTrack(id: string, track: Track) {
  tracks.set(id, track);
  persist(() => saveTrack(id, track));
  notify();
}

export function dropRace(id: string) {
  races = races.filter((r) => r.id !== id);
  tracks.delete(id);
  deleteRace(id);
  notify();
}

export function setPrefs(patch: Partial<Prefs>) {
  prefs = { ...prefs, ...patch };
  persist(() => localStorage.setItem(PREFS, JSON.stringify(prefs)));
  notify();
}
