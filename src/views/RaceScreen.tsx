import { ArrowUpRight, FolderOpen, Layers, Settings2, WifiOff, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { ChartStop } from '../components/ElevationChart';
import { Logo } from '../components/Logo';
import { OffsetBoard } from '../components/OffsetBoard';
import { stageState } from '../components/StageList';
import { useNow, useOnline, useWide } from '../hooks';
import { fmtDuration, fmtKm, fmtStopwatch } from '../lib/format';
import { haversineKm, type LatLng } from '../lib/geo';
import { timeline, type Timeline } from '../lib/plan';
import { webUrl } from '../lib/nav';
import { accessOf, addStop, updateStop } from '../lib/race';
import { locate, pointAt } from '../lib/track';
import type { Race } from '../lib/types';
import type { Insets } from '../map/RaceMap';
import type { MapStop, Zone } from '../map/view';
import { go, raceHref, type Tab } from '../router';
import { changeRace, getTrack, putRace, setPrefs, toast, usePrefs, useRaces } from '../store';
import { useDriveEstimates } from '../useDriveEstimates';
import { Ravitos } from './Ravitos';
import { Recap } from './Recap';
import { Settings } from './Settings';
import { StopEditor } from './StopEditor';
import { Suivi } from './Suivi';

// La carte pèse lourd : le reste de l'écran s'affiche sans l'attendre.
const RaceMap = lazy(() => import('../map/RaceMap'));

const TABS: { id: Tab; label: string }[] = [
  { id: 'suivi', label: 'Suivi' },
  { id: 'ravitos', label: 'Ravitos' },
  { id: 'recap', label: 'Récap' },
];

/** Pendant un placement, seul le bandeau du haut couvre la carte. */
const PLACING_INSETS: Insets = { top: 80, right: 0, bottom: 70, left: 0 };

type Placing = { what: 'ravito' } | { what: 'acces'; stopId: string };

export function RaceScreen({ raceId, tab, stopId }: { raceId: string; tab: Tab; stopId: string | null }) {
  const race = useRaces().find((r) => r.id === raceId);
  const track = getTrack(raceId);
  const now = useNow(5000);
  const { mapMode } = usePrefs();
  const online = useOnline();
  const insets = useInsets(tab);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [ghostKm, setGhostKm] = useState<number | null>(null);
  const [otherKms, setOtherKms] = useState<number[]>([]);
  useDriveEstimates(race, track, online);

  const tl = useMemo(() => (race && track ? timeline(race, track, now) : null), [race, track, now]);

  useEffect(() => {
    document.title = race ? `${race.name}, Base Vie` : 'Base Vie';
    return () => void (document.title = 'Base Vie');
  }, [race?.name]);

  // Chaque écran s'ouvre en haut, sauf au retour en arrière où le navigateur gère.
  useEffect(() => {
    document.querySelector('.panneau')?.scrollTo(0, 0);
    scrollTo(0, 0);
  }, [tab, stopId]);

  const states = race && tl ? race.stops.map((s, i) => stageState(s, tl.stops[i], tl)).join() : '';
  const mapStops = useMemo<MapStop[]>(() => {
    if (!race || !track) return [];
    const list = states.split(',') as MapStop['state'][];
    return race.stops.map((s, i) => {
      const { lat, lng } = pointAt(track, s.km);
      return { id: s.id, name: s.name, kind: s.kind, assist: s.assist, state: list[i], lat, lng };
    });
  }, [race?.stops, track, states]);
  const chartStops: ChartStop[] = useMemo(
    () => (race?.stops ?? []).map((s, i) => ({ id: s.id, name: s.name, km: s.km, state: mapStops[i].state })),
    [race?.stops, mapStops],
  );

  const selected = race?.stops.find((s) => s.id === stopId) ?? null;
  const shown = selected ?? (tab === 'suivi' ? race?.stops.find((s) => s.id === tl?.crewNextId) : null) ?? null;
  const access = shown && track ? accessOf(shown, track) : null;
  const parking = useMemo<LatLng | null>(() => {
    if (!shown?.access || !track) return null;
    return haversineKm(shown.access, pointAt(track, shown.km)) > 0.04 ? shown.access : null;
  }, [shown?.access, shown?.km, track]);
  const focus = useMemo<LatLng | null>(
    () => (selected && access ? { lat: access.lat, lng: access.lng } : null),
    [selected?.id, access?.lat, access?.lng],
  );

  if (!race || !track || !tl) {
    return (
      <div className="page page-etroite">
        <main>
          <h1 className="titre-1">Course introuvable</h1>
          <p className="aide accroche">Elle a été supprimée, ou elle se trouve sur un autre appareil.</p>
          <a className="btn btn-clair" href="#/">
            Voir tes courses
          </a>
        </main>
      </div>
    );
  }

  const zone = tab === 'suivi' && tl.status === 'course' ? currentZone(race, tl) : null;

  const pick = (p: LatLng) => {
    if (placing?.what === 'acces') {
      changeRace(race.id, (r) => updateStop(r, track, placing.stopId, { access: p }));
      setPlacing(null);
      toast('Point GPS de l’équipe placé');
      return;
    }
    const hits = locate(track, p.lng, p.lat);
    if (hits[0].distanceM > 1500) {
      toast('Trop loin du tracé : zoome et touche plus près de la ligne blanche.', { tone: 'erreur' });
      return;
    }
    create(hits[0].km, hits.map((h) => h.km));
  };

  const create = (km: number, passages: number[] = []) => {
    const count = race.stops.filter((s) => s.kind === 'ravito').length;
    const { race: next, id } = addStop(race, track, { km, name: `Ravito ${count + 1}` });
    putRace(next);
    setOtherKms(passages);
    setPlacing(null);
    go(raceHref(race.id, 'ravitos', id));
  };

  const toggleMode = () => setPrefs({ mapMode: mapMode === 'plan' ? 'satellite' : 'plan' });
  const live = tl.status !== 'avant';
  const liveUrl = webUrl(race.liveUrl);
  return (
    <div className={`course onglet-${tab} ${placing ? 'en-placement' : ''}`}>
      <header className="barre">
        <a className="marque" href="#/" aria-label="Base Vie, toutes les courses">
          <Logo />
        </a>
        <nav className="onglets" aria-label="Écrans de la course">
          {TABS.map(({ id, label }) => (
            <a key={id} href={raceHref(race.id, id)} aria-current={tab === id ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <a className="btn-rond barre-reglages" href={raceHref(race.id, 'reglages')} aria-label="Réglages de la course" aria-current={tab === 'reglages' ? 'page' : undefined}>
          <Settings2 size={19} />
        </a>
      </header>

      <section className="scene" aria-label="Carte">
        <Suspense fallback={null}>
          <RaceMap
            track={track}
            trackKey={`${race.id}-${track.pts.length}-${track.pts.at(-1)![3].toFixed(2)}`}
            mode={mapMode}
            stops={mapStops}
            selectedId={selected?.id ?? null}
            runnerKm={live ? tl.runner.km : null}
            zone={zone}
            parking={parking}
            focus={placing?.what === 'ravito' ? null : focus}
            close={placing?.what === 'acces'}
            ghostKm={ghostKm}
            insets={placing ? PLACING_INSETS : insets}
            onSelect={(id) => go(raceHref(race.id, 'ravitos', id))}
            onPick={placing ? pick : null}
            onMode={toggleMode}
          />
        </Suspense>

        <div className="titre">
          <h1 className="titre-1">{race.name}</h1>
          <p className="titre-etat">
            <RaceStatus race={race} tl={tl} now={now} />
          </p>
        </div>
        <div className="titre-puces">
          <a className="puce puce-courses" href="#/" aria-label="Toutes les courses">
            <FolderOpen size={17} aria-hidden="true" />
            <span>Courses</span>
          </a>
          <button type="button" className="puce puce-plan" onClick={toggleMode}>
            <Layers size={16} aria-hidden="true" />
            {mapMode === 'plan' ? 'Plan' : 'Satellite'}
          </button>
          {liveUrl && (
            <a className="puce" href={liveUrl} target="_blank" rel="noopener noreferrer">
              Suivi live
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          )}
          {!online && (
            <span className="puce">
              <WifiOff size={15} aria-hidden="true" />
              Hors réseau
            </span>
          )}
        </div>

        {placing && (
          <div className="placement" role="status">
            <p>{placing.what === 'ravito' ? 'Touche le tracé à l’endroit du ravito' : 'Touche l’endroit où l’équipe doit se garer'}</p>
            <button type="button" className="btn btn-petit" onClick={() => setPlacing(null)}>
              <X size={16} aria-hidden="true" />
              Annuler
            </button>
          </div>
        )}

        {tab === 'suivi' && <OffsetBoard race={race} tl={tl} />}
      </section>

      <main className="panneau">
        {tab === 'suivi' && <Suivi race={race} track={track} tl={tl} now={now} chartStops={chartStops} onHoverKm={setGhostKm} />}
        {tab === 'ravitos' &&
          (selected ? (
            <StopEditor
              race={race}
              track={track}
              tl={tl}
              stop={selected}
              otherKms={otherKms}
              onPlaceAccess={() => setPlacing({ what: 'acces', stopId: selected.id })}
            />
          ) : (
            <Ravitos
              race={race}
              track={track}
              tl={tl}
              chartStops={chartStops}
              onHoverKm={setGhostKm}
              onPlace={() => setPlacing({ what: 'ravito' })}
              onAddKm={create}
            />
          ))}
        {(tab === 'recap' || tab === 'reglages') && (
          <header className="panneau-tete">
            <p className="etiquette">{race.name}</p>
            <h1 className="titre-1">{tab === 'recap' ? 'Récap' : 'Réglages'}</h1>
          </header>
        )}
        {tab === 'recap' && <Recap race={race} track={track} tl={tl} />}
        {tab === 'reglages' && <Settings race={race} track={track} />}
      </main>
    </div>
  );
}

function RaceStatus({ race, tl, now }: { race: Race; tl: Timeline; now: number }) {
  if (tl.status === 'avant') return <>Départ dans {fmtDuration(race.startAt - now)}</>;
  if (tl.status === 'fini') return <>Terminée en {fmtDuration(tl.elapsedMs)}</>;
  const at = race.stops.find((s) => s.id === tl.runner.atStopId);
  const who = race.runner || 'Le coureur';
  return (
    <>
      <Stopwatch since={tl.startedAt} />
      <span>{at ? `${who} est à ${at.name}` : `${who}, vers le km ${fmtKm(tl.runner.km)}`}</span>
    </>
  );
}

function Stopwatch({ since }: { since: number }) {
  const now = useNow(1000);
  return <b>{fmtStopwatch(now - since)}</b>;
}

/** Étape en cours : du dernier point passé au prochain ravito de l'équipe. */
function currentZone(race: Race, tl: Timeline): Zone | null {
  const next = race.stops.findIndex((s) => s.id === tl.crewNextId);
  if (next < 1) return null;
  let from = next - 1;
  while (from > 0 && !race.stops[from].assist) from--;
  return { from: race.stops[from].km, to: race.stops[next].km };
}

/** Place occupée sur la carte par le panneau et le tableau, pour cadrer dans ce qui reste visible. */
function useInsets(tab: Tab): Insets {
  const wide = useWide();
  const [size, setSize] = useState('0,0');
  useEffect(() => {
    const update = () => {
      const panel = document.querySelector('.panneau')?.getBoundingClientRect().width ?? 0;
      const board = document.querySelector('.tableau')?.getBoundingClientRect().height ?? 0;
      setSize(`${Math.round(panel)},${Math.round(board)}`);
    };
    update();
    addEventListener('resize', update);
    return () => removeEventListener('resize', update);
  }, [wide, tab]);
  return useMemo(() => {
    const [panel, board] = size.split(',').map(Number);
    return wide
      ? { left: panel + 40, right: 10, top: 150, bottom: board ? board + 30 : 60 }
      : { left: 0, right: 0, top: 62, bottom: 74 };
  }, [wide, size]);
}
