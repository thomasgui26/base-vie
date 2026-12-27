import { addProtocol } from 'maplibre-gl';
import { mercator } from '../lib/geo';
import type { Track } from '../lib/track';

export interface TileRequest {
  id: number;
  z: number;
  x: number;
  y: number;
}

export interface TrackMessage {
  path: Float64Array<ArrayBuffer>;
  /** Demi-largeur de la bande en couleur, en pixels de tuile. */
  band: number;
}

export type TileReply = { id: number; image: ImageBitmap } | { id: number; error: string };

const SCHEME = 'photo';

/** Sur un écran dense, une tuile couvre moitié moins d'écran : l'image reste nette. */
const DENSITY = devicePixelRatio > 1.4 ? 2 : 1;
export const TILE_SIZE = 256 / DENSITY;

/** Bande plus fine sur un petit écran, sinon la couleur couvre toute la carte. */
const bandWidth = () => Math.min(150, Math.max(64, innerWidth * 0.1)) * DENSITY;

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (reply: TileReply) => void>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./tile-worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<TileReply>) => {
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  };
  addProtocol(SCHEME, (params, abort) => {
    const [z, x, y] = params.url.split('/').slice(-3).map(Number);
    const id = nextId++;
    return new Promise((resolve, reject) => {
      waiting.set(id, (reply) =>
        'image' in reply ? resolve({ data: reply.image }) : reject(new Error(reply.error)),
      );
      abort.signal.addEventListener('abort', () => getWorker().postMessage({ cancel: id }));
      getWorker().postMessage({ id, z, x, y } satisfies TileRequest);
    });
  });
  return worker;
}

/** Donne le parcours au peintre de tuiles et renvoie l'adresse des tuiles à afficher. */
export function photoTiles(track: Track, key: string): string[] {
  const path = new Float64Array(track.pts.flatMap((p) => mercator(p[0], p[1])));
  getWorker().postMessage({ path, band: bandWidth() } satisfies TrackMessage, [path.buffer]);
  return [`${SCHEME}://${key}/{z}/{x}/{y}`];
}
