import type { LatLng } from './geo';

export type Sport = 'trail' | 'route' | 'velo';

export type ItemGroup = 'donner' | 'recuperer' | 'verifier';

export interface Item {
  id: string;
  label: string;
  qty: number;
  group: ItemGroup;
  /** Fait sur place, le jour de la course. */
  done: boolean;
  /** Chargé dans la voiture, la veille. */
  packed: boolean;
}

export type StopKind = 'depart' | 'ravito' | 'arrivee';

export interface Drive {
  min: number;
  /** Saisi à la main : l'estimation automatique n'y touche plus. */
  manual: boolean;
  /** Trajet pour lequel l'estimation a été faite. */
  key: string;
}

export interface Stop {
  id: string;
  kind: StopKind;
  name: string;
  km: number;
  /** L'équipe a le droit de venir à ce point. */
  assist: boolean;
  /** Point GPS où l'équipe se rend ; vide = au bord du tracé, au km du ravito. */
  access: LatLng | null;
  pauseMin: number;
  /** Heure prévue saisie à la main ; vide = calculée. */
  plannedAt: number | null;
  cutoffAt: number | null;
  /** Trajet en voiture depuis le point d'assistance précédent. */
  drive: Drive | null;
  notes: string;
  items: Item[];
}

export interface StopLog {
  in?: number;
  out?: number;
}

export interface Race {
  id: string;
  name: string;
  sport: Sport;
  runner: string;
  liveUrl: string;
  startAt: number;
  /** Temps visé, pauses comprises. */
  targetMin: number;
  /** Avance souhaitée de l'équipe à chaque ravito. */
  marginMin: number;
  /** Triés par km : départ en premier, arrivée en dernier. */
  stops: Stop[];
  log: Record<string, StopLog>;
  createdAt: number;
  updatedAt: number;
}
