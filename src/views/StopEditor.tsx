import { ChevronLeft, ClipboardPaste, LocateFixed, MapPin, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ChecklistEditor } from '../components/Checklist';
import { Confirm } from '../components/Confirm';
import { GoButton } from '../components/GoButton';
import { Stepper } from '../components/Stepper';
import { TimeField } from '../components/TimeField';
import { fmtClock, fmtDayClock, fmtDuration, fmtKm, fmtLatLng } from '../lib/format';
import type { LatLng } from '../lib/geo';
import { parseLatLng } from '../lib/nav';
import type { Timeline } from '../lib/plan';
import { accessOf, arrive, clearLog, copyItems, driveLegs, leave, removeStop, updateStop } from '../lib/race';
import { totals, type Track } from '../lib/track';
import type { Race, Stop } from '../lib/types';
import { go, raceHref } from '../router';
import { changeRace, putRace, toast } from '../store';

const MIN = 60_000;

interface Props {
  race: Race;
  track: Track;
  tl: Timeline;
  stop: Stop;
  /** Autres passages du tracé au même endroit que le dernier point touché. */
  otherKms: number[];
  onPlaceAccess: () => void;
}

export function StopEditor({ race, track, tl, stop, otherKms, onPlaceAccess }: Props) {
  const [removing, setRemoving] = useState(false);
  const t = tl.stops[race.stops.indexOf(stop)];
  const patch = (p: Partial<Stop>) => changeRace(race.id, (r) => updateStop(r, track, stop.id, p));
  const isStart = stop.kind === 'depart';
  const isStop = stop.kind === 'ravito';
  const end = race.startAt + race.targetMin * MIN;
  const others = race.stops.filter((s) => s.id !== stop.id && s.items.length);
  const leg = driveLegs(race, track).find((l) => l.to.id === stop.id);

  const remove = () => {
    const previous = race;
    go(raceHref(race.id, 'ravitos'), true);
    changeRace(race.id, (r) => removeStop(r, stop.id));
    toast(`${stop.name} supprimé`, { action: { label: 'Annuler', run: () => putRace(previous) } });
  };

  return (
    <div className="fiche">
      <header className="fiche-tete">
        <a className="btn-rond" href={raceHref(race.id, 'ravitos')} aria-label="Retour aux étapes">
          <ChevronLeft size={21} />
        </a>
        <NameField key={stop.id} stop={stop} onChange={(name) => patch({ name })} />
      </header>

      <section className="carte" aria-label="À ne pas oublier">
        <header className="entete-carte">
          <h2 className="titre-2">À ne pas oublier</h2>
          {others.length > 0 && (
            <label className="copie-liste">
              <span className="lecteur">Reprendre la liste d’un autre point</span>
              <select
                value=""
                onChange={(e) => {
                  const from = e.target.value;
                  changeRace(race.id, (r) => copyItems(r, from, stop.id));
                }}
              >
                <option value="">Reprendre une liste</option>
                {others.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        <ChecklistEditor race={race} stop={stop} />
      </section>

      <section className="carte" aria-label="Où aller">
        <h2 className="titre-2">Où aller</h2>
        {isStop && (
          <label className="interrupteur">
            L’équipe vient à ce ravito
            <input type="checkbox" checked={stop.assist} onChange={(e) => patch({ assist: e.target.checked })} />
          </label>
        )}
        {stop.assist && <AccessField track={track} stop={stop} onPlace={onPlaceAccess} onChange={(access) => patch({ access })} />}
        {!isStart && stop.assist && leg && (
          <div className="champ">
            <span>Trajet en voiture depuis {leg.from.name}</span>
            <Stepper
              label="Trajet en voiture"
              value={stop.drive?.min ?? 0}
              step={5}
              max={600}
              format={(v) => (stop.drive ? fmtDuration(v * MIN) : 'À renseigner')}
              onChange={(min) => patch({ drive: { min, manual: true, key: leg.key } })}
            />
            <p className="aide">
              {stop.drive?.manual ? (
                <button type="button" className="lien" onClick={() => patch({ drive: null })}>
                  Recalculer automatiquement
                </button>
              ) : stop.drive ? (
                'Estimé par la route, hors bouchons.'
              ) : (
                'Calculé tout seul dès qu’il y a du réseau.'
              )}
              {t.tooFar && <span className="en-retard"> Plus long que l’étape du coureur.</span>}
            </p>
          </div>
        )}
        <label className="champ">
          <span>Consignes pour l’équipe</span>
          <textarea
            className="saisie"
            placeholder="Parking, accès, code du portail, personne à appeler…"
            value={stop.notes}
            onChange={(e) => patch({ notes: e.target.value })}
          />
        </label>
      </section>

      {!isStart && (
        <section className="carte" aria-label="Heures">
          <h2 className="titre-2">Heures</h2>
          {isStop && (
            <KmField key={`${stop.id}-${stop.km}`} stop={stop} max={totals(track).km} otherKms={otherKms} onChange={(km) => patch({ km })} />
          )}
          <TimeField
            label="Arrivée prévue du coureur"
            value={stop.plannedAt}
            suggest={t.planIn}
            from={race.startAt}
            to={end + 12 * 60 * MIN}
            onChange={(plannedAt) => patch({ plannedAt })}
            hint={
              stop.plannedAt === null
                ? `Calculée d’après le temps visé : ${fmtDayClock(t.planIn, race.startAt)}.`
                : 'Heure fixée à la main ; les autres s’ajustent autour.'
            }
          />
          <div className="rangee rangee-heures">
            {isStop && (
              <div className="champ">
                <span>Pause prévue</span>
                <Stepper label="Pause prévue" value={stop.pauseMin} max={240} format={(v) => `${v} min`} onChange={(pauseMin) => patch({ pauseMin })} />
              </div>
            )}
            <TimeField
              label="Barrière horaire"
              value={stop.cutoffAt}
              suggest={t.planIn + 60 * MIN}
              from={race.startAt}
              to={end + 24 * 60 * MIN}
              onChange={(cutoffAt) => patch({ cutoffAt })}
            />
          </div>
        </section>
      )}

      <LogSection race={race} stop={stop} planned={t.etaIn} />

      {isStop && (
        <button type="button" className="btn btn-danger fiche-retirer" onClick={() => setRemoving(true)}>
          <Trash2 size={18} aria-hidden="true" />
          Supprimer ce ravito
        </button>
      )}
      {removing && (
        <Confirm title={`Supprimer ${stop.name} ?`} confirm="Supprimer" danger onConfirm={remove} onClose={() => setRemoving(false)}>
          <p className="aide">Sa liste, ses consignes et ses pointages seront perdus.</p>
        </Confirm>
      )}
    </div>
  );
}

function NameField({ stop, onChange }: { stop: Stop; onChange: (name: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(stop.name);
  // Un ravito qu'on vient de placer : on propose tout de suite de le nommer.
  useEffect(() => {
    if (/^Ravito \d+$/.test(stop.name)) ref.current?.select();
  }, []);
  return (
    <input
      ref={ref}
      className="fiche-nom titre-1"
      aria-label="Nom du ravito"
      value={name}
      enterKeyHint="done"
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onChange={(e) => {
        setName(e.target.value);
        if (e.target.value.trim()) onChange(e.target.value.trim());
      }}
      onBlur={() => !name.trim() && setName(stop.name)}
    />
  );
}

function KmField({ stop, max, otherKms, onChange }: { stop: Stop; max: number; otherKms: number[]; onChange: (km: number) => void }) {
  const [text, setText] = useState(fmtKm(stop.km));
  const commit = () => {
    const km = Number.parseFloat(text.replace(',', '.'));
    if (km > 0 && km < max && fmtKm(km) !== fmtKm(stop.km)) onChange(km);
    else setText(fmtKm(stop.km));
  };
  const choices = otherKms.filter((km) => Math.abs(km - stop.km) > 0.5);
  return (
    <label className="champ">
      <span>Kilomètre sur le tracé</span>
      <input
        className="saisie"
        inputMode="decimal"
        value={text}
        enterKeyHint="done"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={commit}
      />
      {choices.length > 0 && (
        <span className="aide passages">
          Le tracé passe plusieurs fois ici.
          {choices.map((km) => (
            <button key={km} type="button" className="puce" onClick={() => onChange(km)}>
              Plutôt km {fmtKm(km)}
            </button>
          ))}
        </span>
      )}
    </label>
  );
}

interface AccessProps {
  track: Track;
  stop: Stop;
  onPlace: () => void;
  onChange: (access: LatLng | null) => void;
}

function AccessField({ track, stop, onPlace, onChange }: AccessProps) {
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const access = accessOf(stop, track);

  const locateMe = () => {
    if (!navigator.geolocation) {
      toast('Cet appareil ne donne pas sa position', { tone: 'erreur' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onChange({ lat: coords.latitude, lng: coords.longitude });
        toast('Point GPS placé à ta position');
      },
      () => toast('Position introuvable : autorise la localisation pour ce site', { tone: 'erreur' }),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  const paste = () => {
    const p = parseLatLng(text);
    if (p) {
      onChange(p);
      setPasting(false);
      setText('');
    } else if (/goo\.gl|waze\.com\/ul\/h/.test(text)) {
      toast('Lien court : ouvre-le, puis copie les coordonnées affichées', { tone: 'erreur' });
    } else {
      toast('Coordonnées non reconnues. Exemple : 45.8139, 6.2467', { tone: 'erreur' });
    }
  };

  return (
    <div className="champ">
      <span>Point GPS de l’équipe</span>
      <p className="acces">
        <b>{fmtLatLng(access)}</b>
        <span className="aide">{stop.access ? 'Choisi par toi' : 'Au bord du tracé, au km du ravito'}</span>
      </p>
      <div className="acces-actions">
        <button type="button" className="btn btn-petit" onClick={onPlace}>
          <MapPin size={16} aria-hidden="true" /> Sur la carte
        </button>
        <button type="button" className="btn btn-petit" onClick={() => setPasting(!pasting)} aria-expanded={pasting}>
          <ClipboardPaste size={16} aria-hidden="true" /> Coller
        </button>
        <button type="button" className="btn btn-petit" onClick={locateMe}>
          <LocateFixed size={16} aria-hidden="true" /> Ma position
        </button>
        {stop.access && (
          <button type="button" className="btn btn-petit" onClick={() => onChange(null)}>
            <Undo2 size={16} aria-hidden="true" /> Au ravito
          </button>
        )}
      </div>
      {pasting && (
        <div className="ajout-ligne">
          <input
            className="saisie"
            aria-label="Coordonnées ou lien de carte"
            placeholder="45.8139, 6.2467 ou lien Google Maps"
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && paste()}
          />
          <button type="button" className="btn" disabled={!text.trim()} onClick={paste}>
            Placer
          </button>
        </div>
      )}
      <GoButton to={access} />
    </div>
  );
}

/** Corriger un pointage oublié ou fait trop tard. */
function LogSection({ race, stop, planned }: { race: Race; stop: Stop; planned: number }) {
  const log = race.log[stop.id] ?? {};
  const until = Math.max(Date.now(), race.startAt + race.targetMin * MIN) + 12 * 60 * MIN;
  const set = (change: (r: Race) => Race) => changeRace(race.id, change);
  const isStart = stop.kind === 'depart';
  return (
    <section className="carte" aria-label="Pointages">
      <h2 className="titre-2">Pointages</h2>
      <div className="rangee rangee-heures">
        {!isStart && (
          <TimeField
            label="Arrivé à"
            value={log.in ?? null}
            suggest={planned}
            from={race.startAt}
            to={until}
            onChange={(at) =>
              set((r) => (at === null ? (log.out === undefined ? clearLog(r, stop.id) : leave(clearLog(r, stop.id), stop.id, log.out)) : arrive(r, stop.id, at)))
            }
          />
        )}
        {stop.kind !== 'arrivee' && (
          <TimeField
            label={isStart ? 'Départ réel' : 'Reparti à'}
            value={log.out ?? null}
            suggest={isStart ? race.startAt : (log.in ?? planned)}
            from={race.startAt}
            to={until}
            onChange={(at) =>
              set((r) => (at === null ? (log.in === undefined ? clearLog(r, stop.id) : arrive(clearLog(r, stop.id), stop.id, log.in)) : leave(r, stop.id, at)))
            }
          />
        )}
      </div>
      <p className="aide">
        {isStart
          ? `Sans pointage, la course est considérée partie à ${fmtClock(race.startAt)}.`
          : 'À remplir ici si le pointage a été oublié sur le moment.'}
      </p>
    </section>
  );
}
