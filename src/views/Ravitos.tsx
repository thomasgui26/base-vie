import { MapPin, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ElevationChart, type ChartStop } from '../components/ElevationChart';
import { StageList } from '../components/StageList';
import { fmtDayClock, fmtKm } from '../lib/format';
import type { Timeline } from '../lib/plan';
import { totals, type Track } from '../lib/track';
import type { Race } from '../lib/types';
import { go, raceHref } from '../router';

interface Props {
  race: Race;
  track: Track;
  tl: Timeline;
  chartStops: ChartStop[];
  onHoverKm: (km: number | null) => void;
  onPlace: () => void;
  onAddKm: (km: number) => void;
}

export function Ravitos({ race, track, tl, chartStops, onHoverKm, onPlace, onAddKm }: Props) {
  const [km, setKm] = useState('');
  const value = Number.parseFloat(km.replace(',', '.'));
  const end = totals(track).km;
  const ok = value > 0 && value < end;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    onAddKm(value);
    setKm('');
  };

  const none = race.stops.every((s) => s.kind !== 'ravito');

  return (
    <div className="ravitos">
      <section className="carte ajout-ravito" aria-label="Ajouter un ravito">
        {none && (
          <p className="aide">
            Aucun ravito pour l’instant. Touche le tracé à l’endroit voulu, ou tape le kilomètre donné par l’organisateur.
          </p>
        )}
        <button type="button" className="btn btn-clair" onClick={onPlace}>
          <MapPin size={18} aria-hidden="true" />
          Placer un ravito sur la carte
        </button>
        <form onSubmit={submit}>
          <label htmlFor="km">ou au km</label>
          <input
            id="km"
            className="saisie"
            inputMode="decimal"
            placeholder={fmtKm(end / 2)}
            value={km}
            onChange={(e) => setKm(e.target.value)}
          />
          <button type="submit" className="btn-rond" aria-label="Ajouter à ce kilomètre" disabled={!ok}>
            <Plus size={19} />
          </button>
        </form>
      </section>

      <section className="carte" aria-label="Étapes">
        <header className="entete-carte">
          <h2 className="titre-2">Étapes</h2>
          <span className="etiquette">Départ {fmtDayClock(race.startAt, Date.now())}</span>
        </header>
        <StageList race={race} track={track} tl={tl} />
      </section>

      <section className="carte" aria-label="Profil">
        <ElevationChart
          track={track}
          stops={chartStops}
          runnerKm={tl.status === 'avant' ? null : tl.runner.km}
          timeAt={tl.timeAt}
          startAt={race.startAt}
          onSelect={(id) => go(raceHref(race.id, 'ravitos', id))}
          onHover={onHoverKm}
        />
      </section>
    </div>
  );
}
