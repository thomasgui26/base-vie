import { useMemo } from 'react';
import { totals, pointAt, type Track } from '../lib/track';
import { mercator } from '../lib/geo';

const SAMPLES = 220;

/** Silhouette du parcours, pour reconnaître une course d'un coup d'œil. */
export function RouteSketch({ track, stops = [], width = 240, height = 110 }: { track: Track; stops?: number[]; width?: number; height?: number }) {
  const { path, dots } = useMemo(() => {
    const end = totals(track).km;
    const at = (km: number) => {
      const p = pointAt(track, km);
      return mercator(p.lng, p.lat);
    };
    const raw = Array.from({ length: SAMPLES + 1 }, (_, i) => at((end * i) / SAMPLES));
    const xs = raw.map((p) => p[0]);
    const ys = raw.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const margin = 12;
    const scale = Math.min((width - 2 * margin) / (x1 - x0 || 1e-9), (height - 2 * margin) / (y1 - y0 || 1e-9));
    const place = ([x, y]: [number, number]) => [
      (x - (x0 + x1) / 2) * scale + width / 2,
      (y - (y0 + y1) / 2) * scale + height / 2,
    ];
    return {
      path: `M${raw.map((p) => place(p).map((v) => v.toFixed(1)).join(',')).join('L')}`,
      dots: stops.map((km) => place(at(km))),
    };
  }, [track, stops, width, height]);
  return (
    <svg className="silhouette" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={path} />
      {dots.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="2.8" />
      ))}
    </svg>
  );
}
