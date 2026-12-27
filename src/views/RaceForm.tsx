import { FileUp } from 'lucide-react';
import { useState, type DragEvent, type FormEvent } from 'react';
import { RouteSketch } from '../components/RouteSketch';
import { Stepper } from '../components/Stepper';
import { fmtInt, fmtKm } from '../lib/format';
import { parseGpx } from '../lib/gpx';
import { waypointStops } from '../lib/importer';
import { estimateTargetMin } from '../lib/plan';
import type { RaceSettings } from '../lib/race';
import { buildTrack, totals, type Track } from '../lib/track';
import type { Sport } from '../lib/types';
import { toast } from '../store';

const SPORTS: Record<Sport, string> = { trail: 'Trail', route: 'Course sur route', velo: 'Vélo' };

const pad = (n: number) => String(n).padStart(2, '0');
const toDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const toTime = (ms: number) => `${pad(new Date(ms).getHours())}:${pad(new Date(ms).getMinutes())}`;

/** Samedi prochain, 6 h : plus proche de la réalité qu'aujourd'hui à l'instant. */
function nextSaturday(): number {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  d.setHours(6, 0, 0, 0);
  return d.getTime();
}

export interface GpxDraft {
  track: Track;
  name: string;
  stops: { name: string; km: number }[];
}

export async function readGpx(file: File): Promise<GpxDraft | null> {
  try {
    const gpx = parseGpx(await file.text());
    const track = buildTrack(gpx.points);
    return { track, name: gpx.name || file.name.replace(/\.[^.]+$/, ''), stops: waypointStops(track, gpx.waypoints) };
  } catch (e) {
    toast(e instanceof Error ? e.message : 'Lecture du fichier impossible', { tone: 'erreur' });
    return null;
  }
}

/** Zone où déposer ou choisir un fichier. */
export function DropZone({ title, hint, onFile, small }: { title: string; hint?: string; onFile: (f: File) => void; small?: boolean }) {
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  };
  return (
    <label
      className={`depot ${over ? 'est-survole' : ''} ${small ? 'est-petit' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      {/* Pas de filtre sur le type : l'iPhone grise les .gpx quand on en met un. */}
      <input
        type="file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
      <FileUp size={small ? 18 : 26} strokeWidth={1.6} aria-hidden="true" />
      <b>{title}</b>
      {hint && <span className="aide">{hint}</span>}
    </label>
  );
}

interface FieldsProps {
  value: RaceSettings;
  onChange: (patch: Partial<RaceSettings>) => void;
}

/** Réglages communs à la création et à la modification d'une course. */
export function RaceFields({ value, onChange }: FieldsProps) {
  const setStart = (date: string, time: string) => {
    const [y, m, d] = date.split('-').map(Number);
    const [h, min] = time.split(':').map(Number);
    const ms = new Date(y, m - 1, d, h, min).getTime();
    if (Number.isFinite(ms)) onChange({ startAt: ms });
  };
  const hours = Math.floor(value.targetMin / 60);
  const minutes = value.targetMin % 60;
  const setTarget = (h: number, m: number) => {
    const total = Math.min(240, Math.max(0, h || 0)) * 60 + Math.min(59, Math.max(0, m || 0));
    onChange({ targetMin: Math.max(1, total) });
  };

  return (
    <>
      <label className="champ">
        <span>Nom de la course</span>
        <input className="saisie" value={value.name} required onChange={(e) => onChange({ name: e.target.value })} />
      </label>
      <fieldset className="choix">
        <legend className="etiquette">Discipline</legend>
        {(Object.keys(SPORTS) as Sport[]).map((s) => (
          <label key={s}>
            <input type="radio" name="sport" checked={value.sport === s} onChange={() => onChange({ sport: s })} />
            <span className="puce">{SPORTS[s]}</span>
          </label>
        ))}
      </fieldset>
      <div className="rangee">
        <label className="champ">
          <span>Date du départ</span>
          <input
            className="saisie"
            type="date"
            required
            value={toDate(value.startAt)}
            onChange={(e) => e.target.value && setStart(e.target.value, toTime(value.startAt))}
          />
        </label>
        <label className="champ">
          <span>Heure du départ</span>
          <input
            className="saisie"
            type="time"
            required
            value={toTime(value.startAt)}
            onChange={(e) => e.target.value && setStart(toDate(value.startAt), e.target.value)}
          />
        </label>
      </div>
      <div className="rangee">
        <div className="champ">
          <span id="temps-vise">Temps visé, pauses comprises</span>
          <div className="duree" role="group" aria-labelledby="temps-vise">
            <input
              className="saisie"
              aria-label="Heures"
              inputMode="numeric"
              value={hours}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setTarget(Number.parseInt(e.target.value, 10), minutes)}
            />
            <span>h</span>
            <input
              className="saisie"
              aria-label="Minutes"
              inputMode="numeric"
              value={pad(minutes)}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setTarget(hours, Number.parseInt(e.target.value.slice(-2), 10))}
            />
            <span>min</span>
          </div>
        </div>
        <div className="champ">
          <span>Avance de l’équipe sur place</span>
          <Stepper
            label="Avance de l’équipe"
            value={value.marginMin}
            step={5}
            max={120}
            format={(v) => `${v} min`}
            onChange={(marginMin) => onChange({ marginMin })}
          />
        </div>
      </div>
      <label className="champ">
        <span>Prénom du coureur (facultatif)</span>
        <input className="saisie" value={value.runner} autoComplete="off" onChange={(e) => onChange({ runner: e.target.value })} />
      </label>
      <label className="champ">
        <span>Lien de suivi en direct (facultatif)</span>
        <input
          className="saisie"
          inputMode="url"
          autoCapitalize="none"
          placeholder="LiveTrack, LiveTrail…"
          value={value.liveUrl}
          onChange={(e) => onChange({ liveUrl: e.target.value.trim() })}
        />
      </label>
    </>
  );
}

export function NewRace({ onCreate }: { onCreate: (settings: RaceSettings, draft: GpxDraft, withStops: boolean) => void }) {
  const [draft, setDraft] = useState<GpxDraft | null>(null);
  const [withStops, setWithStops] = useState(true);
  const [ownTarget, setOwnTarget] = useState(false);
  const [settings, setSettings] = useState<RaceSettings>({
    name: '',
    sport: 'trail',
    runner: '',
    liveUrl: '',
    startAt: nextSaturday(),
    targetMin: 60,
    marginMin: 15,
  });

  const load = async (file: File) => {
    const next = await readGpx(file);
    if (!next) return;
    setDraft(next);
    setSettings((s) => ({ ...s, name: s.name || next.name, targetMin: ownTarget ? s.targetMin : estimateTargetMin(next.track, s.sport) }));
  };

  const change = (patch: Partial<RaceSettings>) => {
    if (patch.targetMin !== undefined) setOwnTarget(true);
    setSettings((s) => {
      const next = { ...s, ...patch };
      if (patch.sport && draft && !ownTarget) next.targetMin = estimateTargetMin(draft.track, patch.sport);
      return next;
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft && settings.name.trim()) onCreate({ ...settings, name: settings.name.trim() }, draft, withStops);
  };

  if (!draft) {
    return <DropZone title="Choisir le GPX de la course" hint="Le tracé, l’altitude et les points déjà nommés sont repris." onFile={load} />;
  }

  const t = totals(draft.track);
  return (
    <form className="formulaire" onSubmit={submit}>
      <div className="carte apercu">
        <RouteSketch track={draft.track} stops={withStops ? draft.stops.map((s) => s.km) : []} width={320} height={150} />
        <ul className="mesures">
          <li>{fmtKm(t.km)} km</li>
          {draft.track.hasEle ? (
            <>
              <li>{fmtInt(t.up)} m D+</li>
              <li>{fmtInt(t.down)} m D−</li>
            </>
          ) : (
            <li>Sans altitude</li>
          )}
        </ul>
        <DropZone small title="Changer de fichier" onFile={load} />
      </div>
      {draft.stops.length > 0 && (
        <label className="carte interrupteur">
          <span>
            {draft.stops.length > 1 ? `Ajouter les ${draft.stops.length} points trouvés dans le GPX` : 'Ajouter le point trouvé dans le GPX'}
            <small className="aide">{draft.stops.map((s) => s.name).join(', ')}</small>
          </span>
          <input type="checkbox" checked={withStops} onChange={(e) => setWithStops(e.target.checked)} />
        </label>
      )}
      <div className="carte">
        <RaceFields value={settings} onChange={change} />
      </div>
      <button type="submit" className="btn btn-clair" disabled={!settings.name.trim()}>
        Créer la course
      </button>
    </form>
  );
}
