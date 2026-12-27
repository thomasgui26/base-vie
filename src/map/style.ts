import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { TILE_SIZE } from './tiles';

export type MapMode = 'satellite' | 'plan';

const FONT = ['Noto Sans Regular'];

const byZoom = (...stops: number[]): ExpressionSpecification =>
  ['interpolate', ['exponential', 1.4], ['zoom'], ...stops] as unknown as ExpressionSpecification;

const isClass = (...names: string[]): ExpressionSpecification => ['match', ['get', 'class'], names, true, false];

const name: ExpressionSpecification = ['coalesce', ['get', 'name:fr'], ['get', 'name:latin'], ['get', 'name']];

const road = (id: string, classes: string[], color: string, width: ExpressionSpecification, minzoom = 5): LayerSpecification => ({
  id,
  type: 'line',
  source: 'osm',
  'source-layer': 'transportation',
  minzoom,
  filter: isClass(...classes),
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': color, 'line-width': width },
});

/** Calques propres au mode Plan ; ceux du mode Satellite sont listés dessous. */
const PLAN: LayerSpecification[] = [
  {
    id: 'plan-bois',
    type: 'fill',
    source: 'osm',
    'source-layer': 'landcover',
    filter: isClass('wood', 'grass'),
    paint: { 'fill-color': ['match', ['get', 'class'], 'wood', '#121a16', '#131815'] },
  },
  {
    id: 'plan-ville',
    type: 'fill',
    source: 'osm',
    'source-layer': 'landuse',
    filter: isClass('residential', 'suburb', 'neighbourhood'),
    paint: { 'fill-color': '#191c1b' },
  },
  { id: 'plan-eau', type: 'fill', source: 'osm', 'source-layer': 'water', paint: { 'fill-color': '#0b1c2b' } },
  {
    id: 'plan-riviere',
    type: 'line',
    source: 'osm',
    'source-layer': 'waterway',
    paint: { 'line-color': '#12293c', 'line-width': byZoom(8, 0.6, 14, 2) },
  },
];

const PLAN_ROADS: LayerSpecification[] = [
  {
    ...(road('plan-sentier', ['path', 'track'], '#6d6250', byZoom(12, 0.6, 16, 1.8), 12) as Extract<LayerSpecification, { type: 'line' }>),
    paint: { 'line-color': '#6d6250', 'line-width': byZoom(12, 0.6, 16, 1.8), 'line-dasharray': [2, 2] },
  },
  road('plan-rue', ['minor', 'service'], '#2c312f', byZoom(12, 0.5, 16, 6), 12),
  road('plan-route', ['tertiary', 'secondary'], '#3b413e', byZoom(8, 0.5, 12, 1.6, 16, 9), 8),
  road('plan-axe', ['primary', 'trunk'], '#565e5a', byZoom(6, 0.5, 12, 2.4, 16, 12)),
  road('plan-autoroute', ['motorway'], '#7a837e', byZoom(5, 0.7, 12, 3, 16, 14)),
];

const PHOTO: LayerSpecification[] = [
  { id: 'photo', type: 'raster', source: 'photo', paint: { 'raster-fade-duration': 350, 'raster-resampling': 'linear' } },
];

const PHOTO_ROADS: LayerSpecification[] = [
  road('photo-route', ['motorway', 'trunk', 'primary', 'secondary'], 'rgba(255,255,255,0.16)', byZoom(9, 0.5, 13, 1.4, 17, 5), 10),
];

const PLAN_LABELS: LayerSpecification[] = [
  {
    id: 'nom-route',
    type: 'symbol',
    source: 'osm',
    'source-layer': 'transportation_name',
    minzoom: 12.5,
    filter: isClass('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'),
    layout: { 'text-field': name, 'text-font': FONT, 'text-size': 11, 'symbol-placement': 'line' },
    paint: { 'text-color': '#a3aba6', 'text-halo-color': '#0a0c0c', 'text-halo-width': 1.2 },
  },
  {
    id: 'nom-sommet',
    type: 'symbol',
    source: 'osm',
    'source-layer': 'mountain_peak',
    minzoom: 11.5,
    layout: {
      'text-field': ['case', ['has', 'ele'], ['concat', name, '\n', ['to-string', ['get', 'ele']], ' m'], name],
      'text-font': FONT,
      'text-size': 10.5,
      'text-line-height': 1.25,
    },
    paint: { 'text-color': '#c4cac6', 'text-halo-color': 'rgba(10,12,12,0.8)', 'text-halo-width': 1.1 },
  },
];

const PLACES: LayerSpecification[] = [
  {
    id: 'nom-lieu',
    type: 'symbol',
    source: 'osm',
    'source-layer': 'place',
    filter: isClass('city', 'town', 'village'),
    layout: {
      'text-field': name,
      'text-font': FONT,
      'text-size': ['match', ['get', 'class'], 'city', 13, 'town', 12, 11],
      'text-padding': 8,
      'symbol-sort-key': ['get', 'rank'],
    },
    paint: { 'text-color': 'rgba(243,245,242,0.72)', 'text-halo-color': 'rgba(10,12,12,0.75)', 'text-halo-width': 1.2 },
  },
];

const line = (id: string, source: string, paint: Record<string, unknown>): LayerSpecification =>
  ({ id, type: 'line', source, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint }) as LayerSpecification;

const empty = { type: 'FeatureCollection' as const, features: [] };

const relief = {
  type: 'raster-dem' as const,
  tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
  encoding: 'terrarium' as const,
  tileSize: 512,
  maxzoom: 13,
};

export function buildStyle(photo: string[]): StyleSpecification {
  return {
    version: 8,
    sky: {
      'sky-color': '#0a0c0c',
      'horizon-color': '#1b2120',
      'fog-color': '#0c0f0e',
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.6,
      'fog-ground-blend': 0.55,
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      photo: {
        type: 'raster',
        tiles: photo,
        tileSize: TILE_SIZE,
        maxzoom: 19,
        attribution: 'Photos © IGN, <a href="https://s2maps.eu">Sentinel-2 cloudless</a> par EOX (Copernicus 2016)',
      },
      relief: {
        ...relief,
        attribution: 'Relief <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Tilezen</a>',
      },
      // Source à part pour la vue 3D : partager celle de l'ombrage dégrade le rendu.
      relief3d: relief,
      osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      reste: { type: 'geojson', data: empty },
      fait: { type: 'geojson', data: empty },
    },
    layers: [
      { id: 'fond', type: 'background', paint: { 'background-color': '#0c0f0e' } },
      ...PLAN,
      ...PHOTO,
      {
        id: 'ombrage',
        type: 'hillshade',
        source: 'relief',
        paint: {
          'hillshade-exaggeration': 0.3,
          // Le soleil des photos aériennes vient du sud-est : on éclaire dans le même sens.
          'hillshade-illumination-direction': 150,
          'hillshade-shadow-color': 'rgba(0,0,0,0.75)',
          'hillshade-highlight-color': 'rgba(255,255,255,0.32)',
          'hillshade-accent-color': 'rgba(0,0,0,0.2)',
        },
      },
      ...PLAN_ROADS,
      ...PHOTO_ROADS,
      line('halo-reste', 'reste', { 'line-color': '#000', 'line-opacity': 0.35, 'line-width': 7, 'line-blur': 4 }),
      line('halo-fait', 'fait', { 'line-color': '#000', 'line-opacity': 0.4, 'line-width': 8, 'line-blur': 4 }),
      line('reste', 'reste', { 'line-color': '#fff', 'line-width': 2.6, 'line-dasharray': [0.2, 2] }),
      line('fait', 'fait', { 'line-color': '#fff', 'line-width': 3 }),
      ...PLAN_LABELS,
      ...PLACES,
    ],
  };
}

export const MODE_LAYERS: Record<MapMode, string[]> = {
  satellite: [...PHOTO, ...PHOTO_ROADS].map((l) => l.id),
  plan: [...PLAN, ...PLAN_ROADS, ...PLAN_LABELS].map((l) => l.id),
};
