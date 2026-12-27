import { Check, Moon } from 'lucide-react';
import { GROUPS } from '../components/Checklist';
import { GoButton } from '../components/GoButton';
import { fmtDayClock, fmtKm } from '../lib/format';
import type { Timeline } from '../lib/plan';
import { accessOf, packingList, setPacked, toggleItem } from '../lib/race';
import { isNight } from '../lib/sun';
import type { Track } from '../lib/track';
import type { ItemGroup, Race } from '../lib/types';
import { raceHref } from '../router';
import { changeRace } from '../store';

/** Tout ce qu'il ne faut pas oublier : dans la voiture, puis à chaque ravito. */
export function Recap({ race, track, tl }: { race: Race; track: Track; tl: Timeline }) {
  const packing = packingList(race);
  const packed = packing.filter((l) => l.packed).length;
  return (
    <div className="recap">
      <section className="carte recap-voiture" aria-label="À charger dans la voiture">
        <header className="entete-carte">
          <h2 className="titre-2">À charger dans la voiture</h2>
          {packing.length > 0 && (
            <span className="etiquette">
              {packed} sur {packing.length}
            </span>
          )}
        </header>
        {packing.length ? (
          <ul className="liste">
            {packing.map((line) => (
              <li key={line.key}>
                <label className="chose">
                  <input
                    type="checkbox"
                    checked={line.packed}
                    onChange={(e) => changeRace(race.id, (r) => setPacked(r, line.key, e.target.checked))}
                  />
                  <span className="case">
                    <Check size={16} strokeWidth={2.6} aria-hidden="true" />
                  </span>
                  <span className="chose-nom">
                    {line.label}
                    <small>{line.stops.map((s) => (line.stops.length > 1 && s.qty > 1 ? `${s.name} (${s.qty})` : s.name)).join(', ')}</small>
                  </span>
                  <span className="chose-qte">{line.qty}</span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="aide">
            Ouvre un ravito et ajoute ce que le coureur doit recevoir : le total à emporter se calcule ici.
          </p>
        )}
      </section>

      {race.stops.map((stop, i) => {
        const t = tl.stops[i];
        const access = accessOf(stop, track);
        const left = stop.items.filter((item) => !item.done).length;
        if (!stop.assist && !stop.items.length) return null;
        return (
          <section
            key={stop.id}
            className={`carte recap-point ${t.done ? 'est-fait' : ''} ${stop.id === tl.crewNextId ? 'est-prochain' : ''}`}
            aria-label={stop.name}
          >
            <header>
              <h2 className="titre-2">
                <a href={raceHref(race.id, 'ravitos', stop.id)}>{stop.name}</a>
              </h2>
              <p className="recap-heure">
                {isNight(t.etaIn, access) && <Moon size={15} aria-label="De nuit" />}
                <b className="chiffre">{fmtDayClock(t.etaIn, race.startAt)}</b>
              </p>
              <p className="etiquette">km {fmtKm(stop.km)}</p>
              <p className="etiquette">
                {stop.items.length > 0 && (left ? `${left} à faire` : 'Tout est fait')}
              </p>
            </header>
            {(Object.keys(GROUPS) as ItemGroup[]).map((group) => {
              const items = stop.items.filter((item) => item.group === group);
              return (
                items.length > 0 && (
                  <div key={group} className="liste">
                    <h3 className="etiquette">{GROUPS[group]}</h3>
                    <ul>
                      {items.map((item) => (
                        <li key={item.id}>
                          <label className="chose">
                            <input
                              type="checkbox"
                              checked={item.done}
                              onChange={() => changeRace(race.id, (r) => toggleItem(r, stop.id, item.id))}
                            />
                            <span className="case">
                              <Check size={16} strokeWidth={2.6} aria-hidden="true" />
                            </span>
                            <span className="chose-nom">{item.label}</span>
                            {item.qty > 1 && <span className="chose-qte">{item.qty}</span>}
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              );
            })}
            {!stop.items.length && (
              <p className="aide">
                Rien de noté. <a className="lien" href={raceHref(race.id, 'ravitos', stop.id)}>Remplir la liste</a>
              </p>
            )}
            {stop.notes && <p className="recap-notes">{stop.notes}</p>}
            <GoButton to={access} compact />
          </section>
        );
      })}
    </div>
  );
}
