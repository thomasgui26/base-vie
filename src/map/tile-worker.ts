/**
 * Recolore les photos satellite avant qu'elles arrivent sur la carte :
 * le pays en gris, la couleur seulement le long du parcours.
 * Tout se passe ici, dans un worker, pour que la page reste fluide.
 */
import type { TileReply, TileRequest } from './tiles';

const SIZE = 256;
/** Le masque est flou : le dessiner en petit puis l'agrandir va beaucoup plus vite. */
const MASK = 48;

/** Demi-largeur de la bande en couleur : au moins tant de pixels, et au moins tant de mètres. */
const BAND_PX = 135;
const BAND_M = 3400;
const BAND_STEPS = 12;

const SATURATION = 0.86;

const GREY = new Uint8ClampedArray(256);
const COLOR = new Uint8ClampedArray(256);
for (let i = 0; i < 256; i++) {
  const l = i / 255;
  GREY[i] = Math.min(1, Math.max(0, l - 0.05) * 1.18) ** 1.35 * 205;
  COLOR[i] = l ** 1.16 * 235;
}

const ign = (z: number, x: number, y: number) =>
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS' +
  `&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`;

const sentinel = (z: number, x: number, y: number) =>
  `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;
const SENTINEL_MAX_ZOOM = 14;

let path = new Float64Array(0);
let latScale = 1;
const running = new Map<number, AbortController>();

const canvas = (size: number, readable: boolean) => {
  const ctx = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: readable });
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
  const ctx = canvas(SIZE, true);
  const part = SIZE / 2 ** up;
  ctx.drawImage(image, (x % 2 ** up) * part, (y % 2 ** up) * part, part, part, 0, 0, SIZE, SIZE);
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

/** Opacité de la couleur pour chaque pixel, ou null si la tuile est loin du parcours. */
function colorMask(z: number, x: number, y: number): Uint8ClampedArray | null {
  const world = SIZE * 2 ** z;
  const metersPerPixel = (40_075_016 * latScale) / world;
  const scale = MASK / SIZE;
  const band = Math.max(BAND_PX, BAND_M / metersPerPixel) * scale;
  const ctx = canvas(MASK, false);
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
  const full = canvas(SIZE, true);
  full.imageSmoothingQuality = 'high';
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
  const ctx = canvas(SIZE, true);
  if (image) ctx.drawImage(image, 0, 0, SIZE, SIZE);
  else {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, SIZE, SIZE);
  }
  const data = ctx.getImageData(0, 0, SIZE, SIZE);
  const px = data.data;
  await patchHoles(px, z, x, y, signal);

  const mask = path.length ? colorMask(z, x, y) : null;
  const keep = Math.round(SATURATION * 256);
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    const light = (54 * r + 183 * g + 19 * b) >> 8;
    const grey = GREY[light];
    const m = mask ? mask[i + 3] : 0;
    const w = 255 - m;
    const flat = light * (256 - keep);
    px[i] = ((9 + grey) * w + (m && COLOR[(flat + r * keep) >> 8] * m)) / 255;
    px[i + 1] = ((12 + grey) * w + (m && COLOR[(flat + g * keep) >> 8] * m)) / 255;
    px[i + 2] = ((14 + grey) * w + (m && (COLOR[(flat + b * keep) >> 8] + 5) * m)) / 255;
  }
  ctx.putImageData(data, 0, 0);
  return ctx.canvas.transferToImageBitmap();
}

const reply = (message: TileReply, transfer: Transferable[] = []) =>
  (self as unknown as { postMessage(m: TileReply, t: Transferable[]): void }).postMessage(message, transfer);

self.onmessage = async ({ data }: MessageEvent<TileRequest | { cancel: number } | { path: Float64Array<ArrayBuffer> }>) => {
  if ('path' in data) {
    path = data.path;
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
