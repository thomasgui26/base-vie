import { totals, type Track } from './track';
import type { Race, Sport } from './types';

const MIN = 60_000;

/**
 * Modèle d'allure par sport.
 * - slope : coût d'un km selon la pente (0,1 = 10 %), 1 = un km de plat ;
 * - drift : > 1, le coureur part un peu plus vite qu'il ne finit ;
 * - a, b : temps en heures ≈ a × (km de plat équivalents)^b, pour proposer un temps visé.
 */
const MODELS: Record<Sport, { slope: (g: number) => number; drift: number; a: number; b: number }> = {
  trail: {
    // Règle du « km-effort » : 100 m de montée valent 1 km de plat.
    slope: (g) => (g >= 0 ? 1 + 10 * g : g > -0.1 ? 1 + 0.6 * g : 0.94 + 2.2 * (-g - 0.1)),
    drift: 1.08,
    a: 0.0926,
    b: 1.1,
  },
  route: {
    slope: (g) => (g >= 0 ? 1 + 4.5 * g : g > -0.06 ? 1 + 2 * g : 0.88 + 1.5 * (-g - 0.06)),
    drift: 1.04,
    a: 0.0777,
    b: 1.06,
  },
  velo: {
    slope: (g) => (g >= 0 ? 1 + 20 * g : Math.max(0.5, 1 + 8 * g)),
    drift: 1.02,
    a: 0.0348,
    b: 1.03,
  },
};

export interface StopTiming {
  id: string;
  planIn: number;
  planOut: number;
  /** Pointages réels. */
  in?: number;
  out?: number;
  /** Heure réelle si pointée, sinon estimée. */
  etaIn: number;
  etaOut: number;
  /** Écart au plan à l'arrivée au ravito ; positif = en retard. */
  offset: number;
  done: boolean;
  here: boolean;
  onSiteAt: number;
  leaveAt: number | null;
  /** Le trajet en voiture est plus long que l'étape du coureur. */
  tooFar: boolean;
  cutoffMarginMs: number | null;
}

export interface RunnerState {
  km: number;
  atStopId: string | null;
  /** Retard sur l'heure estimée quand le coureur n'est toujours pas pointé. */
  overdueMs: number;
}

export interface Timeline {
  status: 'avant' | 'course' | 'fini';
  startedAt: number;
  elapsedMs: number;
  runner: RunnerState;
  /** Part de la distance déjà faite, de 0 à 1. */
  progress: number;
  stops: StopTiming[];
  /** Prochain ravito où l'équipe se rend (ou celui où le coureur se trouve). */
  crewNextId: string | null;
  /** Heure de passage, réelle ou estimée, à un kilomètre donné. */
  timeAt: (km: number) => number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Coût cumulé, en km de plat équivalents, à chaque point du tracé. */
export function costProfile(track: Track, sport: Sport): Float64Array {
  const { slope } = MODELS[sport];
  const cost = new Float64Array(track.pts.length);
  for (let i = 1; i < cost.length; i++) {
    const a = track.pts[i - 1];
    const b = track.pts[i];
    const dKm = b[3] - a[3];
    const g = dKm > 0 ? clamp((b[2] - a[2]) / (dKm * 1000), -0.6, 0.6) : 0;
    cost[i] = cost[i - 1] + dKm * slope(g);
  }
  return cost;
}

export function estimateTargetMin(track: Track, sport: Sport): number {
  const { a, b } = MODELS[sport];
  const min = a * (costProfile(track, sport).at(-1) ?? 0) ** b * 60;
  const step = min < 180 ? 5 : 15;
  return Math.max(step, Math.round(min / step) * step);
}

/** Interpole ys en x ; xs est croissant. */
function interpolate(xs: ArrayLike<number>, ys: ArrayLike<number>, x: number): number {
  let lo = 0;
  let hi = xs.length - 1;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[hi]) return ys[hi];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  return xs[hi] > xs[lo] ? ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / (xs[hi] - xs[lo]) : ys[lo];
}

/** Relie kilomètres et part de l'effort total déjà fournie (0 à 1). */
function effortScale(track: Track, sport: Sport) {
  const kms = track.pts.map((p) => p[3]);
  const cost = costProfile(track, sport);
  const total = cost[cost.length - 1] || 1;
  const { drift } = MODELS[sport];
  return {
    fromKm: (km: number) => (interpolate(kms, cost, km) / total) ** drift,
    toKm: (share: number) => interpolate(cost, kms, clamp(share, 0, 1) ** (1 / drift) * total),
  };
}

/** Temps de course prévu (hors pauses) à chaque point, en ms depuis le départ. */
function plannedMoving(race: Race, shares: number[], pausesBefore: number[]): number[] {
  const last = race.stops.length - 1;
  const moving = new Array<number>(last + 1).fill(0);
  const target = race.targetMin * MIN - pausesBefore[last];
  let from = 0;

  const fill = (to: number, value: number) => {
    const span = shares[to] - shares[from];
    for (let i = from + 1; i <= to; i++) {
      const t = span > 0 ? (shares[i] - shares[from]) / span : 1;
      moving[i] = moving[from] + (value - moving[from]) * t;
    }
    from = to;
  };

  for (let i = 1; i <= last; i++) {
    const { plannedAt } = race.stops[i];
    if (plannedAt === null) continue;
    const value = plannedAt - race.startAt - pausesBefore[i];
    if (value > moving[from] + MIN) fill(i, value);
  }
  if (from < last) {
    // Il reste toujours au moins 30 % du temps « normal » pour finir, même si les heures saisies débordent.
    const minimum = target * (shares[last] - shares[from]) * 0.3;
    fill(last, Math.max(target, moving[from] + Math.max(minimum, MIN)));
  }
  return moving;
}

/**
 * Allure réelle rapportée à l'allure prévue (1,1 = 10 % plus lent).
 * Les étapes récentes comptent plus, et le plan garde un poids au début
 * pour qu'une première étape rapide ne bouleverse pas toute la course.
 */
function paceFactor(legs: { planned: number; actual: number }[], totalPlanned: number): number {
  let weights = totalPlanned * 0.08;
  let sum = weights;
  legs.forEach((leg, i) => {
    const w = leg.planned * 0.6 ** (legs.length - 1 - i);
    weights += w;
    sum += w * clamp(leg.actual / leg.planned, 0.3, 4);
  });
  return weights > 0 ? clamp(sum / weights, 0.5, 2.5) : 1;
}

export function timeline(race: Race, track: Track, now: number): Timeline {
  const { stops } = race;
  const last = stops.length - 1;
  const scale = effortScale(track, race.sport);
  const shares = stops.map((s) => scale.fromKm(s.km));
  const pause = stops.map((s) => (s.kind === 'ravito' ? s.pauseMin * MIN : 0));
  const pausesBefore = pause.map((_, i) => pause.slice(1, i).reduce((a, b) => a + b, 0));
  const moving = plannedMoving(race, shares, pausesBefore);
  const logs = stops.map((s) => race.log[s.id] ?? {});

  const lastLogged = logs.reduce((acc, l, i) => (l.in !== undefined || l.out !== undefined ? i : acc), 0);
  const startedAt = logs[0].out ?? race.startAt;
  const started = lastLogged > 0 || logs[0].out !== undefined || now >= race.startAt;
  const finishedAt = logs[last].in;

  const etaIn = new Array<number>(last + 1).fill(0);
  const etaOut = new Array<number>(last + 1).fill(0);
  etaIn[0] = etaOut[0] = started ? startedAt : Math.max(race.startAt, now);

  // Ce qui est pointé, et les étapes déjà courues entre deux pointages.
  const legs: { planned: number; actual: number }[] = [];
  let k = 0;
  for (let i = 1; i <= lastLogged; i++) {
    const log = logs[i];
    if (log.in === undefined && log.out === undefined) continue;
    const between = pause.slice(k + 1, i).reduce((a, b) => a + b, 0);
    const arrival = log.in ?? Math.max(etaOut[k] + MIN, (log.out as number) - pause[i]);
    const planned = Math.max(moving[i] - moving[k], MIN);
    const actual = Math.max(arrival - etaOut[k] - between, MIN);
    legs.push({ planned, actual });
    // Ravitos non pointés entre les deux : heure de passage estimée.
    for (let j = k + 1; j < i; j++) {
      const share = (moving[j] - moving[k]) / planned;
      etaIn[j] = etaOut[k] + actual * share + pause.slice(k + 1, j).reduce((a, b) => a + b, 0);
      etaOut[j] = etaIn[j] + pause[j];
    }
    etaIn[i] = arrival;
    etaOut[i] = log.out ?? arrival + pause[i];
    k = i;
  }

  const factor = paceFactor(legs, moving[last]);
  const here = k > 0 && k < last && logs[k].out === undefined;
  if (here) etaOut[k] = Math.max(etaOut[k], now);

  let overdueMs = 0;
  let waiting = false;
  for (let i = k + 1; i <= last; i++) {
    etaIn[i] = etaOut[i - 1] + factor * (moving[i] - moving[i - 1]);
    const crewHere = stops[i].assist || i === last;
    if (crewHere && !waiting) {
      // Premier point où l'équipe attend le coureur : il ne peut pas être passé sans pointage.
      waiting = true;
      if (started && now > etaIn[i]) {
        overdueMs = now - etaIn[i];
        etaIn[i] = now;
      }
    }
    etaOut[i] = etaIn[i] + pause[i];
  }

  const status = finishedAt !== undefined ? 'fini' : started ? 'course' : 'avant';
  const passed = (i: number) =>
    status === 'fini' ||
    (i === 0 ? started : i < k || (i === k && !here) || (started && !waitsAt(i) && now >= etaOut[i]));
  const firstWait = stops.findIndex((s, i) => i > k && (s.assist || i === last));
  function waitsAt(i: number) {
    return firstWait >= 0 && i >= firstWait;
  }

  const timings = stops.map((s, i): StopTiming => {
    const planIn = race.startAt + moving[i] + pausesBefore[i];
    let previous = i - 1;
    while (previous > 0 && !stops[previous].assist) previous--;
    const drive = i > 0 && s.assist && s.drive ? s.drive.min * MIN : null;
    const onSiteAt = etaIn[i] - race.marginMin * MIN;
    const free = previous >= 0 ? etaOut[previous] : 0;
    return {
      id: s.id,
      planIn,
      planOut: planIn + pause[i],
      in: logs[i].in,
      out: logs[i].out,
      etaIn: etaIn[i],
      etaOut: etaOut[i],
      offset: etaIn[i] - planIn,
      done: passed(i),
      here: here && i === k,
      onSiteAt,
      leaveAt: drive === null ? null : Math.max(onSiteAt - drive, free),
      tooFar: drive !== null && free + drive > etaIn[i],
      cutoffMarginMs: s.cutoffAt === null ? null : s.cutoffAt - etaIn[i],
    };
  });

  const runner = locateRunner();
  const crewNext = timings.find((t, i) => !t.done && (stops[i].assist || i === last));
  return {
    status,
    startedAt: etaOut[0],
    elapsedMs: status === 'avant' ? 0 : (finishedAt ?? now) - startedAt,
    runner,
    progress: runner.km / totals(track).km,
    stops: timings,
    crewNextId: status === 'fini' ? null : (crewNext?.id ?? null),
    timeAt: (km) => {
      const next = Math.max(1, stops.findIndex((s, i) => i > 0 && (s.km >= km || i === last)));
      const span = shares[next] - shares[next - 1];
      const share = span > 0 ? clamp((scale.fromKm(km) - shares[next - 1]) / span, 0, 1) : 0;
      return etaOut[next - 1] + (etaIn[next] - etaOut[next - 1]) * share;
    },
  };

  function locateRunner(): RunnerState {
    if (status === 'avant') return { km: 0, atStopId: stops[0].id, overdueMs: 0 };
    if (status === 'fini') return { km: stops[last].km, atStopId: stops[last].id, overdueMs: 0 };
    if (here) return { km: stops[k].km, atStopId: stops[k].id, overdueMs: 0 };
    let j = k;
    while (j + 1 < last && !waitsAt(j + 1) && now >= etaIn[j + 1]) {
      j++;
      if (now < etaOut[j]) return { km: stops[j].km, atStopId: stops[j].id, overdueMs: 0 };
    }
    // Jamais tout à fait au ravito suivant tant qu'il n'y est pas pointé.
    const leg = moving[j + 1] - moving[j];
    const done = clamp((now - etaOut[j]) / factor, 0, leg * 0.985);
    const share = shares[j] + (shares[j + 1] - shares[j]) * (leg > 0 ? done / leg : 0);
    return { km: scale.toKm(share), atStopId: null, overdueMs };
  }
}
