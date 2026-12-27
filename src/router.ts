import { useSyncExternalStore } from 'react';

export type Tab = 'suivi' | 'ravitos' | 'recap' | 'reglages';

export type Route =
  | { name: 'courses' }
  | { name: 'nouvelle' }
  | { name: 'course'; raceId: string; tab: Tab; stopId: string | null };

const TABS: Tab[] = ['suivi', 'ravitos', 'recap', 'reglages'];

export function parseRoute(hash: string): Route {
  const [root, raceId, tab, stopId] = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (root === 'nouvelle') return { name: 'nouvelle' };
  if (root === 'c' && raceId) {
    return {
      name: 'course',
      raceId,
      tab: TABS.find((t) => t === tab) ?? 'suivi',
      stopId: (tab === 'ravitos' && stopId) || null,
    };
  }
  return { name: 'courses' };
}

/** Adresse d'un écran d'une course. */
export const raceHref = (raceId: string, tab: Tab = 'suivi', stopId?: string) =>
  `#/c/${raceId}/${tab}${stopId ? `/${stopId}` : ''}`;

export const go = (href: string, replace = false) => {
  if (replace) location.replace(href);
  else location.hash = href;
};

const subscribe = (notify: () => void) => {
  addEventListener('hashchange', notify);
  return () => removeEventListener('hashchange', notify);
};

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, () => location.hash));
}
