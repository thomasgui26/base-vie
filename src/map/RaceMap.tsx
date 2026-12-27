import { Box, Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '../lib/geo';
import type { Track } from '../lib/track';
import type { MapMode } from './style';
import { MapView, type MapStop, type Zone } from './view';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface Props {
  track: Track;
  trackKey: string;
  mode: MapMode;
  stops: MapStop[];
  selectedId: string | null;
  runnerKm: number | null;
  /** Portion à cadrer ; null = tout le parcours. */
  zone: Zone | null;
  /** Point d'accès de l'équipe, montré quand il est à l'écart du tracé. */
  parking: LatLng | null;
  /** Endroit à montrer de près (ravito ouvert). */
  focus: LatLng | null;
  /** Zoom assez fort pour viser un parking. */
  close: boolean;
  ghostKm: number | null;
  insets: Insets;
  onSelect: (stopId: string) => void;
  onPick: ((p: LatLng) => void) | null;
  onMode: () => void;
}

export default function RaceMap(props: Props) {
  const { track, trackKey, mode, stops, selectedId, runnerKm, zone, parking, focus, close, ghostKm, insets, onPick } = props;
  const container = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<MapView | null>(null);
  const [relief, setRelief] = useState(false);
  const [whole, setWhole] = useState(false);
  const [failed, setFailed] = useState(false);
  const onSelect = useRef(props.onSelect);
  onSelect.current = props.onSelect;

  useEffect(() => {
    let created: MapView;
    try {
      created = new MapView(container.current!, track, trackKey, (id) => onSelect.current(id), () => {});
    } catch {
      setFailed(true);
      return;
    }
    setView(created);
    if (import.meta.env.DEV) Object.assign(window, { carte: created });
    return () => {
      created.destroy();
      setView(null);
    };
    // La carte n'est créée qu'une fois ; les effets suivants la tiennent à jour.
  }, []);

  useEffect(() => view?.setPadding(insets), [view, insets]);
  useEffect(() => view?.setTrack(track, trackKey), [view, track, trackKey]);
  useEffect(() => view?.setMode(mode), [view, mode]);
  useEffect(() => view?.setRelief(relief), [view, relief]);
  useEffect(() => view?.setStops(stops, selectedId), [view, stops, selectedId]);
  useEffect(() => view?.setRunner(runnerKm ?? 0, runnerKm !== null), [view, runnerKm, track]);
  useEffect(() => view?.setParking(parking), [view, parking]);
  useEffect(() => view?.setGhost(ghostKm), [view, ghostKm]);
  useEffect(() => view?.setPicking(onPick), [view, onPick]);

  const zoneKey = zone ? `${zone.from.toFixed(1)}-${zone.to.toFixed(1)}` : '';
  const focusKey = focus ? `${focus.lat},${focus.lng}` : '';
  useEffect(() => {
    if (!view) return;
    setWhole(false);
    view.resize();
    if (focus) view.goTo(focus, close ? 16 : 13.5);
    else if (zone) view.showZone(zone, ...(parking ? [parking] : []));
    else view.showAll();
    // Recadre quand l'étape ou le ravito change, pas à chaque pas du coureur.
  }, [view, zoneKey, focusKey, close, insets]);

  const recenter = () => {
    if (!view) return;
    if (zone && whole) view.showZone(zone);
    else view.showAll();
    setWhole(!whole);
  };

  return (
    <>
      <div className="carte-monde" ref={container} />
      {failed && (
        <p className="carte-panne aide">
          La carte ne peut pas s’afficher sur cet appareil (WebGL indisponible). Les heures, les listes et le bouton
          « Y aller » fonctionnent quand même.
        </p>
      )}
      <div className="commandes">
        <button type="button" className="btn-rond commande-zoom" aria-label="Zoomer" onClick={() => view?.zoom(1)}>
          <Plus size={19} />
        </button>
        <button
          type="button"
          className="btn-rond"
          aria-label={zone && whole ? 'Voir l’étape en cours' : 'Voir tout le parcours'}
          onClick={recenter}
        >
          <LocateFixed size={19} />
        </button>
        <button type="button" className="btn-rond commande-zoom" aria-label="Dézoomer" onClick={() => view?.zoom(-1)}>
          <Minus size={19} />
        </button>
        <button type="button" className="btn-rond" aria-label="Vue en relief" aria-pressed={relief} onClick={() => setRelief(!relief)}>
          <Box size={19} />
        </button>
        <button
          type="button"
          className="btn-rond commande-plan"
          aria-label={mode === 'plan' ? 'Passer en satellite' : 'Passer en plan'}
          onClick={props.onMode}
        >
          <Layers size={19} />
        </button>
      </div>
    </>
  );
}
