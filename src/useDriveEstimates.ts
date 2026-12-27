import { useEffect, useState } from 'react';
import { fetchDriveMin } from './lib/drive';
import { driveLegs, updateStop } from './lib/race';
import type { Track } from './lib/track';
import type { Race } from './lib/types';
import { changeRace } from './store';

/**
 * Remplit tout seul les temps de trajet manquants, un par un, et les refait
 * quand un point GPS bouge. Une durée saisie à la main n'est jamais remplacée.
 */
export function useDriveEstimates(race: Race | undefined, track: Track | null, online: boolean) {
  const [failed, setFailed] = useState<string[]>([]);
  const leg =
    race &&
    track &&
    driveLegs(race, track).find(
      (l) => l.to.assist && !l.to.drive?.manual && l.to.drive?.key !== l.key && !failed.includes(l.key),
    );
  const key = leg?.key;

  useEffect(() => {
    if (!leg || !race || !track || !online) return;
    const abort = new AbortController();
    // Petite pause : on ne calcule pas à chaque lettre tapée, et on ménage le serveur public.
    const timer = setTimeout(async () => {
      try {
        const min = await fetchDriveMin(leg.a, leg.b, abort.signal);
        changeRace(race.id, (r) => updateStop(r, track, leg.to.id, { drive: { min, manual: false, key: leg.key } }));
      } catch {
        // Pas de réseau ou pas de route : on passe au trajet suivant, celui-ci sera retenté à la prochaine ouverture.
        if (!abort.signal.aborted) setFailed((keys) => [...keys, leg.key]);
      }
    }, 1200);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [key, online, race?.id]);
}
