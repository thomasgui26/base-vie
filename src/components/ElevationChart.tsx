import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { fmtDayClock, fmtInt, fmtKm } from '../lib/format';
import { pointAt, totals, type Track } from '../lib/track';

export interface ChartStop {
  id: string;
  name: string;
  km: number;
  state: 'fait' | 'prochain' | 'a-venir';
}

interface Props {
  track: Track;
  stops: ChartStop[];
  runnerKm: number | null;
  timeAt: (km: number) => number;
  startAt: number;
  height?: number;
  onSelect?: (stopId: string) => void;
  onHover?: (km: number | null) => void;
}

const SAMPLES = 320;
const AXIS_W = 50;
const TOP = 14;
const BOTTOM = 22;

/** Plus petit pas « rond » qui donne au plus `count` graduations. */
const niceStep = (span: number, count: number, steps: number[]) => steps.find((s) => span / s <= count) ?? steps.at(-1)!;

export function ElevationChart({ track, stops, runnerKm, timeAt, startAt, height = 150, onSelect, onHover }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [cursor, setCursor] = useState<number | null>(null);
  const id = useId();

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(200, entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const end = totals(track).km;
  const samples = useMemo(
    () => Array.from({ length: SAMPLES + 1 }, (_, i) => ({ km: (end * i) / SAMPLES, ele: pointAt(track, (end * i) / SAMPLES).ele })),
    [track, end],
  );

  if (!track.hasEle) {
    return <p className="aide">Ce GPX ne contient pas d’altitude : le profil et le dénivelé ne peuvent pas être affichés.</p>;
  }

  const eles = samples.map((s) => s.ele);
  const low = Math.min(...eles);
  const high = Math.max(...eles);
  const pad = Math.max(20, (high - low) * 0.08);
  const plotW = width - AXIS_W;
  const base = height - BOTTOM;
  const x = (km: number) => (km / end) * plotW;
  const y = (ele: number) => TOP + (1 - (ele - low + pad) / (high - low + 2 * pad)) * (base - TOP);

  const points = samples.map((s) => `${x(s.km).toFixed(1)},${y(s.ele).toFixed(1)}`);
  const line = `M${points.join('L')}`;
  const area = `${line}L${plotW},${base}L0,${base}Z`;

  const eleStep = niceStep(high - low, 3, [50, 100, 200, 250, 500, 1000, 2000]);
  const eleTicks: number[] = [];
  for (let v = Math.ceil(low / eleStep) * eleStep; v <= high; v += eleStep) eleTicks.push(v);
  const kmStep = niceStep(end, width < 480 ? 5 : 8, [1, 2, 5, 10, 20, 25, 50, 100, 200]);
  const kmTicks: number[] = [];
  for (let v = 0; v <= end - kmStep * 0.35; v += kmStep) kmTicks.push(v);

  const doneX = runnerKm === null ? 0 : x(runnerKm);
  const at = cursor === null ? null : pointAt(track, cursor);

  const move = (km: number | null) => {
    setCursor(km);
    onHover?.(km);
  };
  const kmOf = (e: PointerEvent<SVGSVGElement>) => {
    const { left } = e.currentTarget.getBoundingClientRect();
    return Math.min(end, Math.max(0, ((e.clientX - left) / plotW) * end));
  };
  const onKey = (e: KeyboardEvent) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    move(Math.min(end, Math.max(0, (cursor ?? runnerKm ?? 0) + (dir * end) / 60)));
  };
  const near = (km: number) => stops.find((s) => Math.abs(x(s.km) - x(km)) < 14);

  return (
    <div className="profil" ref={box}>
      <svg
        width={width}
        height={height}
        role="img"
        tabIndex={0}
        aria-label={`Profil du parcours, de ${fmtInt(low)} à ${fmtInt(high)} mètres d’altitude. Flèches gauche et droite pour lire un point.`}
        onPointerMove={(e) => move(kmOf(e))}
        onPointerDown={(e) => move(kmOf(e))}
        onPointerLeave={() => move(null)}
        onBlur={() => move(null)}
        onKeyDown={onKey}
        onClick={(e) => {
          const { left } = e.currentTarget.getBoundingClientRect();
          const stop = near(((e.clientX - left) / plotW) * end);
          if (stop) onSelect?.(stop.id);
        }}
      >
        <defs>
          <linearGradient id={`${id}-aire`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id={`${id}-colonne`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.05" />
          </linearGradient>
          <clipPath id={`${id}-fait`}>
            <rect x="0" y="0" width={Math.max(0, doneX)} height={height} />
          </clipPath>
        </defs>

        {eleTicks.map((v) => (
          <g key={v}>
            <line className="profil-grille" x1="0" x2={plotW} y1={y(v)} y2={y(v)} />
            <text className="profil-axe" x={width} y={y(v) + 4} textAnchor="end">
              {fmtInt(v)} m
            </text>
          </g>
        ))}

        <path d={area} fill={`url(#${id}-aire)`} opacity={runnerKm === null ? 0.8 : 0.35} />
        {runnerKm !== null && <path d={area} fill={`url(#${id}-aire)`} clipPath={`url(#${id}-fait)`} />}

        {stops.map((s) => {
          const top = y(pointAt(track, s.km).ele);
          return (
            <rect
              key={s.id}
              className={`profil-colonne est-${s.state}`}
              x={x(s.km) - 5}
              y={top}
              width="10"
              height={base - top}
              fill={`url(#${id}-colonne)`}
            />
          );
        })}

        <path d={line} className={runnerKm === null ? 'profil-ligne' : 'profil-ligne est-reste'} />
        {runnerKm !== null && <path d={line} className="profil-ligne" clipPath={`url(#${id}-fait)`} />}

        {stops.map((s) => (
          <circle
            key={s.id}
            className={`profil-point est-${s.state}`}
            cx={x(s.km)}
            cy={y(pointAt(track, s.km).ele)}
            r={s.state === 'prochain' ? 5 : 4}
          />
        ))}

        {kmTicks.map((v) => (
          <text key={v} className="profil-axe" x={x(v)} y={height - 4} textAnchor={v === 0 ? 'start' : 'middle'}>
            {v === 0 ? 'km 0' : v}
          </text>
        ))}

        {runnerKm !== null && (
          <g className="profil-coureur" transform={`translate(${doneX} ${y(pointAt(track, runnerKm).ele)})`}>
            <circle r="10" />
            <circle r="4.5" />
          </g>
        )}
        {at && <line className="profil-curseur" x1={x(at.km)} x2={x(at.km)} y1={TOP - 6} y2={base} />}
      </svg>
      {at && (
        <div className="profil-bulle" style={{ left: Math.min(Math.max(x(at.km), 62), plotW - 40) }}>
          <b>{near(at.km)?.name ?? `km ${fmtKm(at.km)}`}</b>
          <span>
            {fmtInt(at.ele)} m, vers {fmtDayClock(timeAt(at.km), startAt)}
          </span>
        </div>
      )}
    </div>
  );
}
