import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
  type GeoJSONSource,
  type PaddingOptions,
  type RasterTileSource,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { LatLng } from '../lib/geo';
import { pointAt, sliceTrack, totals, type Track } from '../lib/track';
import type { StopKind } from '../lib/types';
import { buildStyle, MODE_LAYERS, type MapMode } from './style';
import { photoTiles } from './tiles';

setWorkerUrl(workerUrl);

export interface MapStop extends LatLng {
  id: string;
  name: string;
  kind: StopKind;
  state: 'fait' | 'prochain' | 'a-venir';
  assist: boolean;
}

export type Zone = { from: number; to: number };

const make = (className: string, html = '') => {
  const el = document.createElement('div');
  el.className = className;
  el.innerHTML = html;
  return el;
};

const RUNNER = `
  <svg class="coureur-radar" viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="56" />
    <circle cx="60" cy="60" r="42" />
  </svg>
  <svg class="coureur-fleche" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5 18 19l-6-3.2L6 19z" /></svg>`;

const PARKING = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6h4.2a3.7 3.7 0 0 1 0 7.4H9" /></svg>';

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Tout ce qui touche à MapLibre ; React ne voit que ces méthodes. */
export class MapView {
  readonly map: MapLibreMap;
  private readonly runner: Marker;
  private readonly parking: Marker;
  private readonly ghost: Marker;
  private readonly stops = new Map<string, { marker: Marker; el: HTMLElement; stop: MapStop; labelWidth: number }>();
  private ready = false;
  private queue: (() => void)[] = [];
  private pick: ((p: LatLng) => void) | null = null;
  private relief = false;

  constructor(
    container: HTMLElement,
    private track: Track,
    trackKey: string,
    private readonly onSelect: (stopId: string) => void,
    onError: () => void,
  ) {
    this.map = new MapLibreMap({
      container,
      style: buildStyle(photoTiles(track, trackKey)),
      bounds: this.boundsOf(0, totals(track).km),
      fitBoundsOptions: { padding: 40 },
      attributionControl: false,
      maxPitch: 70,
      minZoom: 4,
      maxZoom: 18,
      dragRotate: true,
      canvasContextAttributes: { antialias: true },
    });
    this.map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    this.map.touchZoomRotate.disableRotation();

    this.runner = new Marker({
      element: make('coureur', RUNNER),
      rotationAlignment: 'map',
      pitchAlignment: 'viewport',
      opacityWhenCovered: '0.6',
    });
    this.parking = new Marker({ element: make('parking', PARKING), opacityWhenCovered: '0.4' });
    this.ghost = new Marker({ element: make('fantome') });

    // Dès que le style est prêt, sans attendre les photos : le tracé s'affiche tout de suite.
    this.map.once('style.load', () => {
      this.ready = true;
      this.queue.forEach((run) => run());
      this.queue = [];
    });
    this.foldCredits(container);
    this.map.on('error', onError);
    this.map.on('click', (e) => this.pick?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    this.map.on('move', this.untangleLabels);
  }

  destroy() {
    this.map.remove();
  }

  /** MapLibre déplie les crédits au chargement ; ils restent à un toucher, derrière le « i ». */
  private foldCredits(container: HTMLElement) {
    const credits = container.querySelector('.maplibregl-ctrl-attrib');
    const fold = () => {
      credits?.classList.remove('maplibregl-compact-show');
      credits?.removeAttribute('open');
    };
    credits?.addEventListener('click', () => this.map.off('sourcedata', fold));
    this.map.on('sourcedata', fold);
    this.map.once('idle', () => this.map.off('sourcedata', fold));
  }

  /** Attend que le style soit chargé avant d'y toucher. */
  private whenReady(run: () => void) {
    if (this.ready) run();
    else this.queue.push(run);
  }

  setTrack(track: Track, trackKey: string) {
    this.track = track;
    this.whenReady(() => (this.map.getSource('photo') as RasterTileSource).setTiles(photoTiles(track, trackKey)));
  }

  setMode(mode: MapMode) {
    this.whenReady(() => {
      for (const [key, layers] of Object.entries(MODE_LAYERS)) {
        for (const id of layers) this.map.setLayoutProperty(id, 'visibility', key === mode ? 'visible' : 'none');
      }
      this.map.setPaintProperty('ombrage', 'hillshade-exaggeration', mode === 'plan' ? 0.42 : 0.3);
    });
  }

  setRelief(on: boolean) {
    this.whenReady(() => {
      if (on === this.relief) return;
      this.relief = on;
      this.map.setTerrain(on ? { source: 'relief3d', exaggeration: 1.25 } : null);
      this.map.easeTo({ pitch: on ? 58 : 0, bearing: on ? -20 : 0, duration: reducedMotion() ? 0 : 900 });
    });
  }

  /** Trace pleine jusqu'au coureur, pointillée ensuite. */
  setRunner(km: number, visible: boolean) {
    const p = pointAt(this.track, km);
    this.runner.setLngLat([p.lng, p.lat]).setRotation(p.bearing);
    if (visible) this.runner.addTo(this.map);
    else this.runner.remove();
    this.whenReady(() => {
      this.draw('fait', visible ? sliceTrack(this.track, 0, km) : []);
      this.draw('reste', sliceTrack(this.track, visible ? km : 0, totals(this.track).km));
    });
  }

  private draw(source: string, coordinates: [number, number][]) {
    (this.map.getSource(source) as GeoJSONSource).setData(
      coordinates.length > 1
        ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }
        : { type: 'FeatureCollection', features: [] },
    );
  }

  setStops(stops: MapStop[], selectedId: string | null) {
    const seen = new Set(stops.map((s) => s.id));
    for (const [id, { marker }] of this.stops) {
      if (seen.has(id)) continue;
      marker.remove();
      this.stops.delete(id);
    }
    for (const stop of stops) {
      let entry = this.stops.get(stop.id);
      if (!entry) {
        const el = document.createElement('button');
        el.type = 'button';
        el.append(make('etape-point'), make('etape-nom'));
        el.addEventListener('click', (e) => {
          if (this.pick) return;
          e.stopPropagation();
          this.onSelect(stop.id);
        });
        const marker = new Marker({ element: el, opacityWhenCovered: '0.35' }).setLngLat(stop).addTo(this.map);
        entry = { el, stop, marker, labelWidth: 0 };
        this.stops.set(stop.id, entry);
      }
      entry.stop = stop;
      entry.marker.setLngLat(stop);
      entry.el.setAttribute('aria-label', stop.name);
      entry.el.classList.add('etape');
      for (const state of ['fait', 'prochain', 'a-venir']) entry.el.classList.toggle(`est-${state}`, stop.state === state);
      entry.el.classList.toggle('est-choisi', stop.id === selectedId);
      entry.el.classList.toggle('sans-equipe', !stop.assist);
      entry.el.classList.remove('nom-cache');
      const label = entry.el.querySelector<HTMLElement>('.etape-nom')!;
      label.textContent = stop.name;
      // Le nom du prochain ravito a une étiquette, plus éloignée du point.
      entry.labelWidth = label.offsetWidth + (stop.state === 'prochain' || stop.id === selectedId ? 34 : 22);
    }
    this.untangleLabels();
  }

  setParking(at: LatLng | null) {
    if (at) this.parking.setLngLat(at).addTo(this.map);
    else this.parking.remove();
  }

  /** Repère du kilomètre survolé sur le profil. */
  setGhost(km: number | null) {
    if (km === null) this.ghost.remove();
    else this.ghost.setLngLat(pointAt(this.track, km)).addTo(this.map);
  }

  /** Prochain toucher sur la carte = choix d'un endroit. */
  setPicking(onPick: ((p: LatLng) => void) | null) {
    this.pick = onPick;
    this.map.getCanvas().style.cursor = onPick ? 'crosshair' : '';
  }

  setPadding(padding: PaddingOptions) {
    this.map.setPadding(padding);
  }

  private boundsOf(fromKm: number, toKm: number, ...extra: LatLng[]) {
    const bounds = new LngLatBounds();
    for (const c of sliceTrack(this.track, fromKm, toKm)) bounds.extend(c);
    for (const p of extra) bounds.extend([p.lng, p.lat]);
    return bounds;
  }

  showZone({ from, to }: Zone, ...extra: LatLng[]) {
    const narrow = this.map.getContainer().clientWidth < 700;
    this.map.fitBounds(this.boundsOf(from, to, ...extra), {
      padding: narrow ? { top: 30, bottom: 26, left: 44, right: 44 } : 50,
      maxZoom: 14.5,
      pitch: this.map.getPitch(),
      bearing: this.map.getBearing(),
      duration: reducedMotion() ? 0 : 900,
    });
  }

  showAll() {
    this.showZone({ from: 0, to: totals(this.track).km });
  }

  goTo(p: LatLng, zoom = 13.5) {
    this.map.easeTo({ center: p, zoom: Math.max(zoom, this.map.getZoom()), duration: reducedMotion() ? 0 : 700 });
  }

  zoom(by: number) {
    this.map.zoomTo(this.map.getZoom() + by, { duration: reducedMotion() ? 0 : 250 });
  }

  resize() {
    this.map.resize();
  }

  /** Cache les noms qui se chevauchent, en gardant d'abord le ravito choisi puis le prochain. */
  private untangleLabels = () => {
    const rank = ({ el, stop }: { el: HTMLElement; stop: MapStop }) =>
      el.classList.contains('est-choisi') ? 0 : stop.state === 'prochain' ? 1 : stop.kind !== 'ravito' ? 2 : 3;
    const right = this.map.getContainer().clientWidth;
    const taken: [number, number, number, number][] = [];
    for (const entry of [...this.stops.values()].sort((a, b) => rank(a) - rank(b))) {
      const { x, y } = this.map.project(entry.stop);
      const width = entry.labelWidth;
      const flip = x + width > right && x < right;
      const box: [number, number, number, number] = flip ? [x - width, y - 12, x + 10, y + 12] : [x - 10, y - 12, x + width, y + 12];
      const clash = taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
      entry.el.classList.toggle('nom-cache', clash);
      entry.el.classList.toggle('nom-a-gauche', flip);
      if (!clash) taken.push(box);
    }
  };
}
