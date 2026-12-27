import { Clock } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { fmtDayClock, fmtOffset } from '../lib/format';
import type { Timeline } from '../lib/plan';
import type { Race } from '../lib/types';
import { raceHref } from '../router';
import { isLate, stageState } from './StageList';

/** Écart au plan, étape par étape, sur toute la largeur de la carte (ordinateur). */
export function OffsetBoard({ race, tl }: { race: Race; tl: Timeline }) {
  const live = tl.status !== 'avant';
  const current = tl.stops.find((s) => s.id === tl.crewNextId) ?? tl.stops.at(-1)!;
  const [sign, ...rest] = live ? splitOffset(current.offset) : [''];
  const scroller = useRef<HTMLDivElement>(null);

  // Sur une longue course, le tableau défile tout seul jusqu'au prochain ravito.
  useEffect(() => {
    const box = scroller.current;
    const cell = box?.querySelector<HTMLElement>('th.est-prochain');
    if (box && cell) box.scrollLeft = cell.offsetLeft - box.clientWidth / 2;
  }, [tl.crewNextId]);
  return (
    <section className="tableau carte" aria-label="Écart au plan">
      <header>
        <h2 className="etiquette">{live ? 'Écart au plan' : 'Heures prévues'}</h2>
        {live && (
          <p className={`tableau-ecart chiffre ${isLate(current.offset) ? 'en-retard' : ''}`}>
            {sign}
            <small>{rest.join(' ')}</small>
          </p>
        )}
      </header>
      <div className="tableau-defile" ref={scroller}>
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span className="lecteur">Heure</span>
              </th>
              {race.stops.map((stop, i) => {
                const previous = race.stops[i - 1];
                const share = previous
                  ? Math.min(1, Math.max(0, (tl.runner.km - previous.km) / Math.max(0.01, stop.km - previous.km)))
                  : 1;
                return (
                  <th
                    key={stop.id}
                    scope="col"
                    className={`est-${stageState(stop, tl.stops[i], tl)}`}
                    style={{ '--fait': `${(live ? share : 0) * 100}%` } as React.CSSProperties}
                  >
                    <i aria-hidden="true" />
                    <a href={raceHref(race.id, 'ravitos', stop.id)}>{stop.name}</a>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <tr className="est-prevu">
              <th scope="row">Prévu</th>
              {tl.stops.map((t) => (
                <td key={t.id}>{fmtDayClock(t.planIn, race.startAt)}</td>
              ))}
            </tr>
            {live && (
              <tr>
                <th scope="row">Réel, estimé</th>
                {tl.stops.map((t) => (
                  <td key={t.id} className={(t.in ?? t.out) === undefined && t.id !== tl.crewNextId ? 'est-estime' : ''}>
                    {fmtDayClock(t.etaIn, race.startAt)}
                  </td>
                ))}
              </tr>
            )}
            {live && (
              <tr>
                <th scope="row">Écart</th>
                {tl.stops.map((t) => (
                  <td key={t.id} className={isLate(t.offset) ? 'en-retard' : ''}>
                    {isLate(t.offset) && <Clock size={13} aria-hidden="true" />}
                    {fmtOffset(t.offset)}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** « +12 min » → grand chiffre puis petite unité. */
function splitOffset(offset: number): string[] {
  return fmtOffset(offset).split(/[\u202f\u00a0 ]/);
}
