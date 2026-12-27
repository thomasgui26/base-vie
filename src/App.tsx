import { useEffect } from 'react';
import { Toasts } from './components/Toasts';
import { timeline } from './lib/plan';
import { go, raceHref, useRoute } from './router';
import { getTrack, useRaces } from './store';
import { Courses, NewRacePage } from './views/Courses';
import { RaceScreen } from './views/RaceScreen';

/** Une course en cours s'ouvre directement : le jour J, on n'a pas le temps de chercher. */
function useOpenLiveRace() {
  const races = useRaces();
  useEffect(() => {
    if (location.hash) return;
    const now = Date.now();
    const live = races.find((race) => {
      const track = getTrack(race.id);
      return track && timeline(race, track, now).status === 'course' && now - race.startAt < (race.targetMin + 1440) * 60_000;
    });
    if (live) go(raceHref(live.id), true);
    // Seulement à l'ouverture de l'app.
  }, []);
}

export function App() {
  const route = useRoute();
  useOpenLiveRace();
  return (
    <>
      {route.name === 'courses' && <Courses />}
      {route.name === 'nouvelle' && <NewRacePage />}
      {route.name === 'course' && <RaceScreen key={route.raceId} raceId={route.raceId} tab={route.tab} stopId={route.stopId} />}
      <Toasts />
    </>
  );
}
