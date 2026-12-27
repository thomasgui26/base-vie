/**
 * Recolore les photos satellite avant qu'elles arrivent sur la carte :
 * le pays en gris, la couleur seulement le long du parcours.
 * Tout se passe ici, dans un worker, pour que la page reste fluide.
 */
import type { TileReply, TileRequest, TrackMessage } from './tiles';

const SIZE = 256;
/** Le masque est flou : le dessiner en petit puis l'agrandir va beaucoup plus vite. */
const MASK = 64;

/** Demi-largeur de la bande en couleur : au moins tant de pixels à l'écran, et au moins tant de mètres. */
const BAND_PX = 150;
const BAND_M = 900;
const BAND_STEPS = 12;

/** Courbe de tons ; les blancs sont retenus pour que la neige n'éblouisse pas sur fond noir. */
const curve = (max: number, power: number, gain = 1, floor = 0) =>
  Uint8ClampedArray.from({ length: 256 }, (_, i) => {
    const v = Math.min(1, Math.max(0, i / 255 - floor) * gain);
    return v ** power * max * (1 - 0.3 * v ** 3);
  });

/**
 * Étalonnage. L'IGN sert deux séries de photos : une vue d'ensemble verte et contrastée
 * jusqu'au zoom 12, puis des clichés plus clairs et bleutés. On ramène la seconde vers la première.
 */
const FAR = { saturation: 0.9, red: 256, blue: 250, grey: curve(205, 1.35, 1.18, 0.05), color: curve(235, 1.16) };
const NEAR = { saturation: 1.08, red: 246, blue: 232, grey: curve(196, 1.4, 1.02, 0.05), color: curve(214, 1.22) };

const ign = (z: number, x: number, y: number) =>
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS' +
  `&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`;

const sentinel = (z: number, x: number, y: number) =>
  `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;
const SENTINEL_MAX_ZOOM = 14;

let path = new Float64Array(0);
let latScale = 1;
let density = 1;
const running = new Map<number, AbortController>();

/** On relit chaque pixel : tout reste en mémoire centrale, jamais sur la carte graphique. */
const canvas = (size: number) => {
  const ctx = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas indisponible');
  return ctx;
};

async function fetchImage(url: string, signal: AbortSignal): Promise<ImageBitmap | null> {
  const res = await fetch(url, { signal });
  return res.ok ? createImageBitmap(await res.blob()) : null;
}

/** L'IGN ne couvre que la France aux forts zooms ; ailleurs, on complète avec Sentinel-2. */
async function fetchSentinel(z: number, x: number, y: number, signal: AbortSignal) {
  const up = Math.max(0, z - SENTINEL_MAX_ZOOM);
  const image = await fetchImage(sentinel(z - up, x >> up, y >> up), signal);
  if (!image) return null;
  const ctx = canvas(SIZE);
  const part = SIZE / 2 ** up;
  ctx.drawImage(image, (x % 2 ** up) * part, (y % 2 ** up) * part, part, part, 0, 0, SIZE, SIZE);
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

/** Opacité de la couleur pour chaque pixel, ou null si la tuile est loin du parcours. */
function colorMask(z: number, x: number, y: number): Uint8ClampedArray | null {
  const world = SIZE * 2 ** z;
  const metersPerPixel = (40_075_016 * latScale) / world;
  const scale = MASK / SIZE;
  const band = Math.max(BAND_PX * density, BAND_M / metersPerPixel) * scale;
  const ctx = canvas(MASK);
  ctx.beginPath();
  let [lastX, lastY] = [Infinity, Infinity];
  let near = false;
  for (let i = 0; i < path.length; i += 2) {
    const px = (path[i] * world - x * SIZE) * scale;
    const py = (path[i + 1] * world - y * SIZE) * scale;
    if (i && Math.abs(px - lastX) + Math.abs(py - lastY) < 2 && i < path.length - 2) continue;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
    const [dx, dy] = i ? [px - lastX, py - lastY] : [0, 0];
    near ||=
      Math.min(px, px - dx) < MASK + band &&
      Math.max(px, px - dx) > -band &&
      Math.min(py, py - dy) < MASK + band &&
      Math.max(py, py - dy) > -band;
    [lastX, lastY] = [px, py];
  }
  if (!near) return null;

  // Traits empilés, du plus large au plus fin : leurs opacités s'ajoutent en un bord fondu.
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(255,255,255,${1 / BAND_STEPS})`;
  for (let i = 0; i < BAND_STEPS; i++) {
    ctx.lineWidth = 2 * band * (1 - (0.65 * i) / (BAND_STEPS - 1));
    ctx.stroke();
  }
  const full = canvas(SIZE);
  full.drawImage(ctx.canvas, 0, 0, SIZE, SIZE);
  return full.getImageData(0, 0, SIZE, SIZE).data;
}

/** Remplace les zones blanches (hors couverture de l'IGN) par la photo de secours. */
async function patchHoles(px: Uint8ClampedArray, z: number, x: number, y: number, signal: AbortSignal) {
  const hole = (i: number) => px[i] > 251 && px[i + 1] > 251 && px[i + 2] > 251;
  let holes = 0;
  for (let i = 0; i < px.length; i += 4) if (hole(i)) holes++;
  if (holes < (SIZE * SIZE) / 25) return;
  const spare = await fetchSentinel(z, x, y, signal).catch(() => null);
  if (!spare) return;
  for (let i = 0; i < px.length; i += 4) {
    if (!hole(i)) continue;
    for (let c = 0; c < 3; c++) px[i + c] = spare[i + c] * 1.2;
  }
}

async function render({ z, x, y }: TileRequest, signal: AbortSignal): Promise<ImageBitmap> {
  const image = await fetchImage(ign(z, x, y), signal);
  const ctx = canvas(SIZE);
  if (image) ctx.drawImage(image, 0, 0, SIZE, SIZE);
  else {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, SIZE, SIZE);
  }
  const data = ctx.getImageData(0, 0, SIZE, SIZE);
  const px = data.data;
  await patchHoles(px, z, x, y, signal);

  const mask = path.length ? colorMask(z, x, y) : null;
  const grade = z > 12 ? NEAR : FAR;
  const keep = Math.round(grade.saturation * 256);
  const tone = (v: number) => grade.color[v < 0 ? 0 : v > 65_280 ? 255 : v >> 8];
  for (let i = 0; i < px.length; i += 4) {
    const g = px[i + 1];
    const r = (px[i] * grade.red) >> 8;
    const b = (px[i + 2] * grade.blue) >> 8;
    const light = (54 * r + 183 * g + 19 * b) >> 8;
    const grey = grade.grey[light];
    const m = mask ? mask[i + 3] : 0;
    if (!m) {
      px[i] = 9 + grey;
      px[i + 1] = 12 + grey;
      px[i + 2] = 14 + grey;
      continue;
    }
    const w = 255 - m;
    const flat = light * (256 - keep);
    px[i] = ((9 + grey) * w + tone(flat + r * keep) * m) / 255;
    px[i + 1] = ((12 + grey) * w + tone(flat + g * keep) * m) / 255;
    px[i + 2] = ((14 + grey) * w + (tone(flat + b * keep) + 5) * m) / 255;
  }
  ctx.putImageData(data, 0, 0);
  return ctx.canvas.transferToImageBitmap();
}

const reply = (message: TileReply, transfer: Transferable[] = []) =>
  (self as unknown as { postMessage(m: TileReply, t: Transferable[]): void }).postMessage(message, transfer);

self.onmessage = async ({ data }: MessageEvent<TileRequest | { cancel: number } | TrackMessage>) => {
  if ('path' in data) {
    path = data.path;
    density = data.density;
    const middle = path.length ? path[1 + 2 * Math.floor(path.length / 4)] : 0.5;
    latScale = 1 / Math.cosh(Math.PI * (1 - 2 * middle));
    return;
  }
  if ('cancel' in data) {
    running.get(data.cancel)?.abort();
    return;
  }
  const abort = new AbortController();
  running.set(data.id, abort);
  try {
    const image = await render(data, abort.signal);
    reply({ id: data.id, image }, [image]);
  } catch (error) {
    reply({ id: data.id, error: error instanceof Error ? error.message : String(error) });
  } finally {
    running.delete(data.id);
  }
};
