import { Check, Moon, UsersRound } from 'lucide-react';
import { fmtDayClock, fmtInt, fmtKm, fmtOffset } from '../lib/format';
import type { StopTiming, Timeline } from '../lib/plan';
import { accessOf } from '../lib/race';
import { isNight } from '../lib/sun';
import { pointAt, type Track } from '../lib/track';
import type { Race, Stop } from '../lib/types';
import { raceHref } from '../router';

export const isLate = (offset: number) => offset > 5 * 60_000;

export const stageState = (stop: Stop, timing: StopTiming, tl: Timeline) =>
  timing.done ? 'fait' : stop.id === tl.crewNextId ? 'prochain' : 'a-venir';

/** Toutes les étapes, du départ à l'arrivée, avec ce que le coureur parcourt entre elles. */
export function StageList({ race, track, tl }: { race: Race; track: Track; tl: Timeline }) {
  const live = tl.status !== 'avant';
  return (
    <ol className="etapes">
      {race.stops.map((stop, i) => {
        const t = tl.stops[i];
        const state = stageState(stop, t, tl);
        const previous = race.stops[i - 1];
        const from = previous && pointAt(track, previous.km);
        const to = pointAt(track, stop.km);
        const legShare = previous
          ? Math.min(1, Math.max(0, (tl.runner.km - previous.km) / Math.max(0.01, stop.km - previous.km)))
          : 0;
        const night = isNight(t.etaIn, accessOf(stop, track));
        return (
          <li key={stop.id}>
            {from && (
              <div className="jambe" style={{ '--fait': `${(live ? legShare : 0) * 100}%` } as React.CSSProperties}>
                <i aria-hidden="true" />
                <span>{fmtKm(stop.km - previous.km)} km</span>
                {track.hasEle && (
                  <>
                    <span>+{fmtInt(to.up - from.up)} m</span>
                    <span>−{fmtInt(to.down - from.down)} m</span>
                  </>
                )}
              </div>
            )}
            <a className={`etape-ligne est-${state}`} href={raceHref(race.id, 'ravitos', stop.id)}>
              <span className="etape-rond">{state === 'fait' && <Check size={13} strokeWidth={3} aria-hidden="true" />}</span>
              <span className="etape-texte">
                <b>{stop.name}</b>
                <small>
                  km {fmtKm(stop.km)}
                  {!stop.assist && <span className="etape-note">Sans assistance</span>}
                  {t.done && live && stop.kind !== 'depart' && t.in === undefined && t.out === undefined && (
                    <span className="etape-note">Non pointé</span>
                  )}
                  {t.tooFar && !t.done && (
                    <span className="etape-note en-retard">
                      <UsersRound size={13} aria-hidden="true" /> Trajet trop long
                    </span>
                  )}
                </small>
              </span>
              <span className="etape-heures">
                <b>
                  {night && <Moon size={14} aria-label="De nuit" />}
                  {fmtDayClock(t.etaIn, race.startAt)}
                </b>
                {live && <small className={isLate(t.offset) ? 'en-retard' : ''}>{fmtOffset(t.offset)}</small>}
              </span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}
