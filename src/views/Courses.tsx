import { ChevronLeft, Plus, Upload } from 'lucide-react';
import { useMemo } from 'react';
import { Logo } from '../components/Logo';
import { RouteSketch } from '../components/RouteSketch';
import { exampleRace } from '../lib/example';
import { fmtDate, fmtDuration, fmtInt, fmtKm } from '../lib/format';
import { parseGpx } from '../lib/gpx';
import { timeline } from '../lib/plan';
import { addStop, createRace, type RaceSettings } from '../lib/race';
import { readBackup } from '../lib/storage';
import { buildTrack, totals } from '../lib/track';
import type { Race } from '../lib/types';
import { useNow } from '../hooks';
import { go, raceHref } from '../router';
import { getTrack, putRace, putTrack, toast, useRaces } from '../store';
import { NewRace, type GpxDraft } from './RaceForm';

/** iPhone ou iPad, dans Safari et non depuis l'écran d'accueil. */
const needsInstall = () => {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios && !matchMedia('(display-mode: standalone)').matches;
};

export function Courses() {
  const races = useRaces();
  const now = useNow(30_000);

  const importBackup = async (file: File) => {
    try {
      const { race, track } = readBackup(await file.text());
      putTrack(race.id, track);
      putRace(race);
      go(raceHref(race.id));
      toast(`${race.name} restaurée`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Lecture du fichier impossible', { tone: 'erreur' });
    }
  };

  const openExample = async () => {
    try {
      const gpx = parseGpx(await (await fetch('./exemple.gpx')).text());
      const track = buildTrack(gpx.points);
      const race = exampleRace(track, gpx.waypoints, Date.now());
      putTrack(race.id, track);
      putRace(race);
      go(raceHref(race.id));
    } catch {
      toast('L’exemple n’a pas pu être chargé : vérifie le réseau.', { tone: 'erreur' });
    }
  };

  return (
    <div className={`page ${races.length ? '' : 'page-accueil'}`}>
      {!races.length && <img className="accueil-photo" src="./accueil.webp" alt="" />}
      <header className="page-tete">
        <span className="marque">
          <Logo /> Base Vie
        </span>
        {!races.length && <small className="accueil-credit">Photo © IGN</small>}
      </header>
      <main>
        <h1 className="titre-1">{races.length ? 'Tes courses' : 'Prépare la course, suis chaque étape'}</h1>
        {!races.length && (
          <p className="aide accroche">
            Importe le GPX, place les ravitos et note ce qu’il ne faut pas oublier. Le jour J, l’app te dit où aller, quand
            partir et quoi donner.
          </p>
        )}
        {needsInstall() && (
          <p className="carte aide conseil">
            Sur iPhone, commence par ajouter Base Vie à l’écran d’accueil : bouton Partager, puis « Sur l’écran d’accueil ».
            Sans ça, Safari peut effacer tes courses après quelques jours sans visite.
          </p>
        )}
        <div className="page-actions">
          <a className="btn btn-clair" href="#/nouvelle">
            <Plus size={18} aria-hidden="true" />
            Nouvelle course
          </a>
          <label className="btn">
            <Upload size={17} aria-hidden="true" />
            Restaurer une sauvegarde
            <input
              type="file"
              className="lecteur"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) importBackup(file);
              }}
            />
          </label>
          {!races.length && (
            <button type="button" className="btn" onClick={openExample}>
              Voir un exemple
            </button>
          )}
        </div>
        {races.length > 0 && (
          <ul className="courses">
            {races.map((race) => (
              <RaceCard key={race.id} race={race} now={now} />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

function RaceCard({ race, now }: { race: Race; now: number }) {
  const track = getTrack(race.id);
  const stops = useMemo(() => race.stops.map((s) => s.km), [race.stops]);
  if (!track) return null;
  const tl = timeline(race, track, now);
  const t = totals(track);
  const state =
    tl.status === 'course'
      ? `En course depuis ${fmtDuration(tl.elapsedMs)}`
      : tl.status === 'fini'
        ? `Terminée en ${fmtDuration(tl.elapsedMs)}`
        : `Départ dans ${fmtDuration(race.startAt - now)}`;
  return (
    <li>
      <a className={`carte course-carte est-${tl.status}`} href={raceHref(race.id)}>
        <h2 className="titre-2">{race.name}</h2>
        <p className="etiquette">{fmtDate(race.startAt)}</p>
        <RouteSketch track={track} stops={stops} />
        <p className="course-etat">{state}</p>
        <p className="etiquette course-mesures">
          <span>{fmtKm(t.km)} km</span>
          {track.hasEle && <span>{fmtInt(t.up)} m D+</span>}
        </p>
      </a>
    </li>
  );
}

export function NewRacePage() {
  const create = (settings: RaceSettings, draft: GpxDraft, withStops: boolean) => {
    let race = createRace(settings, draft.track);
    if (withStops) for (const stop of draft.stops) race = addStop(race, draft.track, stop).race;
    putTrack(race.id, draft.track);
    putRace(race);
    // Demande au navigateur de ne pas effacer les données de lui-même.
    navigator.storage?.persist?.().catch(() => false);
    go(raceHref(race.id, 'ravitos'), true);
  };
  return (
    <div className="page page-etroite">
      <header className="page-tete">
        <a className="btn-rond" href="#/" aria-label="Retour aux courses">
          <ChevronLeft size={21} />
        </a>
      </header>
      <main>
        <h1 className="titre-1">Nouvelle course</h1>
        <NewRace onCreate={create} />
      </main>
    </div>
  );
}
