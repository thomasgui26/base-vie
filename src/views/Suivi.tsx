import { CircleCheck, CirclePlus, Flag, Moon, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Checklist } from '../components/Checklist';
import { Confirm } from '../components/Confirm';
import { ElevationChart, type ChartStop } from '../components/ElevationChart';
import { GoButton } from '../components/GoButton';
import { LegRuler } from '../components/LegRuler';
import { isLate, StageList } from '../components/StageList';
import { fmtClock, fmtDate, fmtDayClock, fmtDuration, fmtInt, fmtKm, fmtLatLng, fmtOffset } from '../lib/format';
import type { StopTiming, Timeline } from '../lib/plan';
import { accessOf, arrive, leave } from '../lib/race';
import { isNight } from '../lib/sun';
import { pointAt, totals, type Track } from '../lib/track';
import type { Race, Stop } from '../lib/types';
import { go, raceHref } from '../router';
import { putRace, toast } from '../store';

interface Props {
  race: Race;
  track: Track;
  tl: Timeline;
  now: number;
  chartStops: ChartStop[];
  onHoverKm: (km: number | null) => void;
}

const MIN = 60_000;

/** Pointe, puis propose d'annuler : un appui par erreur ne coûte rien. */
function record(race: Race, next: Race, message: string) {
  putRace(next);
  toast(message, { action: { label: 'Annuler', run: () => putRace(race) } });
}

export function Suivi({ race, track, tl, now, chartStops, onHoverKm }: Props) {
  const index = race.stops.findIndex((s) => s.id === tl.crewNextId);
  const stop = race.stops[index] ?? null;
  const left = stop?.items.filter((i) => !i.done).length ?? 0;
  const total = totals(track);
  const passed = tl.stops.filter((s, i) => s.done && race.stops[i].kind === 'ravito').length;
  const ravitos = race.stops.filter((s) => s.kind === 'ravito').length;

  return (
    <div className="suivi">
      {stop ? (
        <NextStop key={stop.id} race={race} track={track} tl={tl} now={now} index={index} stop={stop} timing={tl.stops[index]} />
      ) : (
        <Finished race={race} tl={tl} />
      )}

      {stop && (
        <section className="oublis carte" aria-label="À ne pas oublier">
          <header>
            <h2 className="titre-2">À ne pas oublier</h2>
            {stop.items.length > 0 && (
              <span className="etiquette">
                {stop.items.length - left} sur {stop.items.length}
              </span>
            )}
          </header>
          <Checklist race={race} stop={stop} />
        </section>
      )}

      <ul className="mesures" aria-label="Le parcours">
        <li>{fmtKm(total.km)} km</li>
        {track.hasEle && <li>{fmtInt(total.up)} m D+</li>}
        <li>
          {ravitos} ravito{ravitos > 1 ? 's' : ''}
        </li>
        <li>{fmtDuration(race.targetMin * MIN)} visées</li>
      </ul>

      <div className="etats">
        <div className="carte">
          <CircleCheck size={20} className="est-ok" aria-hidden="true" />
          <span>Ravitos passés</span>
          <b className="chiffre">{passed}</b>
        </div>
        <a className="carte" href={raceHref(race.id, 'recap')}>
          {left ? (
            <TriangleAlert size={20} className="en-alerte" aria-hidden="true" />
          ) : stop && !stop.items.length ? (
            <CirclePlus size={20} aria-hidden="true" />
          ) : (
            <CircleCheck size={20} className="est-ok" aria-hidden="true" />
          )}
          <span>{left ? 'Encore à préparer' : stop && !stop.items.length ? 'Liste à remplir' : 'Tout est prêt'}</span>
          {(left > 0 || !stop || stop.items.length > 0) && <b className="chiffre">{left}</b>}
        </a>
      </div>

      <section className="carte carte-profil" aria-label="Profil">
        <header>
          <h2 className="etiquette">Parcours effectué</h2>
          <p className="chiffre part">
            {Math.floor(tl.progress * 100)}
            <i>,{Math.floor((tl.progress * 1000) % 10)}</i>
            <small>%</small>
          </p>
        </header>
        <ElevationChart
          track={track}
          stops={chartStops}
          runnerKm={tl.status === 'avant' ? null : tl.runner.km}
          timeAt={tl.timeAt}
          startAt={race.startAt}
          onSelect={(id) => go(raceHref(race.id, 'ravitos', id))}
          onHover={onHoverKm}
        />
      </section>

      <section className="carte carte-etapes" aria-label="Étapes">
        <h2 className="titre-2">Étapes</h2>
        <StageList race={race} track={track} tl={tl} />
      </section>
    </div>
  );
}

interface NextProps {
  race: Race;
  track: Track;
  tl: Timeline;
  now: number;
  index: number;
  stop: Stop;
  timing: StopTiming;
}

function NextStop({ race, track, tl, now, index, stop, timing: t }: NextProps) {
  const [confirming, setConfirming] = useState(false);
  const access = accessOf(stop, track);
  const night = isNight(t.etaIn, access);
  const missing = stop.items.filter((i) => !i.done);
  const waitingStart = stop.kind === 'depart';
  const eta = waitingStart ? race.startAt : t.etaIn;
  const overdue = tl.runner.overdueMs > MIN;

  const doArrive = () =>
    record(
      race,
      arrive(race, stop.id, Date.now()),
      stop.kind === 'arrivee' ? `Arrivée à ${fmtClock(Date.now())}. Bravo !` : `Arrivé à ${stop.name}, ${fmtClock(Date.now())}`,
    );
  const doLeave = () => {
    setConfirming(false);
    record(race, leave(race, stop.id, Date.now()), waitingStart ? `Départ donné à ${fmtClock(Date.now())}` : `Reparti de ${stop.name}, ${fmtClock(Date.now())}`);
  };
  const askLeave = () => (missing.length ? setConfirming(true) : doLeave());

  let when: ReactNode;
  if (t.here) when = <>depuis {fmtDuration(now - (t.in ?? now))}</>;
  else if (overdue && !waitingStart) when = <span className="en-retard">Attendu depuis {fmtDuration(tl.runner.overdueMs)}</span>;
  else when = <>dans {fmtDuration(eta - now)}</>;

  // L'étape commence quand le coureur quitte le point précédent.
  const legFrom = waitingStart ? Math.min(now, eta - 60 * MIN) : tl.stops[Math.max(0, index - 1)].etaOut;
  const ahead = pointAt(track, stop.km);
  const runner = pointAt(track, tl.runner.km);
  const lastCall = t.leaveAt !== null && now >= t.leaveAt - 5 * MIN && !t.here;

  return (
    <section className={`prochain ${t.here ? 'est-ici' : ''}`} aria-label={waitingStart ? 'Départ' : 'Prochain ravito'}>
      <header>
        <p className="etiquette">
          {waitingStart ? 'Avant la course' : t.here ? 'Le coureur est ici' : stop.kind === 'arrivee' ? 'Dernière étape' : 'Prochain ravito'}
        </p>
        <p className="etiquette prochain-km">
          {night && (
            <>
              <Moon size={15} aria-hidden="true" /> De nuit
            </>
          )}
          <span>km {fmtKm(stop.km)}</span>
        </p>
        <h2 className="titre-1">
          <a href={raceHref(race.id, 'ravitos', stop.id)}>{stop.name}</a>
        </h2>
      </header>

      <div className="prochain-heure">
        <p className="chiffre">{t.here && t.in ? fmtClock(t.in) : fmtClock(eta)}</p>
        <div>
          <p>{when}</p>
          {waitingStart ? (
            <p className="etiquette">{fmtDate(race.startAt)}</p>
          ) : (
            <p className={isLate(t.offset) ? 'en-retard' : 'etiquette'}>
              {fmtOffset(t.offset)}
              {Math.abs(t.offset) >= MIN / 2 && ' sur le plan'}
            </p>
          )}
        </div>
      </div>

      <LegRuler
        from={legFrom}
        to={Math.max(eta, t.here ? t.etaOut : 0) + 4 * MIN}
        now={now}
        marks={[
          ...(t.leaveAt === null ? [] : [{ at: t.leaveAt, label: 'Partir', kind: 'partir' as const }]),
          { at: t.onSiteAt, label: 'Être sur place', kind: 'place' },
          { at: eta, label: 'Arrivée du coureur', kind: 'arrivee' },
        ]}
      />

      <dl className="reperes">
        {t.here ? (
          <>
            <Fact label="Pause prévue" value={fmtDuration(stop.pauseMin * MIN)} />
            <Fact label="Repart vers" value={fmtDayClock(t.etaOut, now)} note={t.etaOut - now > MIN ? `dans ${fmtDuration(t.etaOut - now)}` : 'maintenant'} />
          </>
        ) : (
          <>
            {t.leaveAt !== null && (
              <Fact
                label="Partir à"
                value={fmtDayClock(t.leaveAt, now)}
                note={t.leaveAt - now > MIN ? `dans ${fmtDuration(t.leaveAt - now)}` : 'maintenant'}
                tone={lastCall ? 'en-retard' : ''}
              />
            )}
            <Fact label="Sur place à" value={fmtDayClock(t.onSiteAt, now)} note={`${fmtDuration(race.marginMin * MIN)} avant`} />
            {!waitingStart && !overdue && t.cutoffMarginMs === null && (
              <Fact label="Il lui reste" value={`${fmtKm(ahead.km - runner.km)} km`} note={track.hasEle ? `+${fmtInt(ahead.up - runner.up)} m` : ''} />
            )}
          </>
        )}
        {stop.cutoffAt !== null && t.cutoffMarginMs !== null && (
          <Fact
            label="Barrière"
            value={fmtDayClock(stop.cutoffAt, now)}
            note={t.cutoffMarginMs > 0 ? `marge ${fmtDuration(t.cutoffMarginMs)}` : 'dépassée'}
            tone={t.cutoffMarginMs < 0 ? 'en-alerte' : t.cutoffMarginMs < 30 * MIN ? 'en-retard' : ''}
          />
        )}
      </dl>

      {t.tooFar && !t.here && (
        <p className="en-retard avis">
          Trajet plus long que l’étape : l’équipe risque d’arriver après le coureur.
        </p>
      )}

      {!t.here && <GoButton to={access} />}

      <div className="pointage">
        {waitingStart ? (
          <button type="button" className="btn" onClick={askLeave}>
            <Flag size={18} aria-hidden="true" />
            Départ donné
          </button>
        ) : (
          <>
            <button type="button" className="btn" disabled={t.here} onClick={doArrive}>
              {t.here && <CircleCheck size={18} className="est-ok" aria-hidden="true" />}
              Arrivé
            </button>
            {stop.kind !== 'arrivee' && (
              <button type="button" className={`btn ${t.here ? 'btn-clair' : ''}`} onClick={askLeave}>
                Reparti
              </button>
            )}
          </>
        )}
      </div>

      {(stop.notes || !waitingStart) && (
        <footer>
          {stop.notes && <p>{stop.notes}</p>}
          <button
            type="button"
            className="coordonnees"
            onClick={() => {
              navigator.clipboard?.writeText(fmtLatLng(access)).then(
                () => toast('Coordonnées GPS copiées'),
                () => toast('Copie impossible sur cet appareil', { tone: 'erreur' }),
              );
            }}
          >
            {fmtLatLng(access)}
            <span>Copier</span>
          </button>
        </footer>
      )}

      {confirming && (
        <Confirm
          title={missing.length > 1 ? `Il reste ${missing.length} choses à cocher` : 'Il reste une chose à cocher'}
          confirm={waitingStart ? 'Donner le départ quand même' : 'Reparti quand même'}
          cancel="Revoir la liste"
          onConfirm={doLeave}
          onClose={() => setConfirming(false)}
        >
          <ul className="rappel">
            {missing.map((i) => (
              <li key={i.id}>
                {i.qty > 1 && `${i.qty} `}
                {i.label}
              </li>
            ))}
          </ul>
        </Confirm>
      )}
    </section>
  );
}

const Fact = ({ label, value, note, tone = '' }: { label: string; value: string; note?: string; tone?: string }) => (
  <div>
    <dt>{label}</dt>
    <dd className={tone}>
      {value}
      {note && <small>{note}</small>}
    </dd>
  </div>
);

function Finished({ race, tl }: { race: Race; tl: Timeline }) {
  const finish = tl.stops[tl.stops.length - 1];
  return (
    <section className="prochain est-fini" aria-label="Course terminée">
      <header>
        <p className="etiquette">Course terminée</p>
        <h2 className="titre-1">{race.runner ? `${race.runner} est à l’arrivée` : 'Arrivée'}</h2>
      </header>
      <div className="prochain-heure">
        <p className="chiffre">{fmtDuration(tl.elapsedMs)}</p>
        <div>
          <p>Arrivée à {fmtDayClock(finish.etaIn, race.startAt)}</p>
          <p className={isLate(finish.offset) ? 'en-retard' : 'etiquette'}>
            {fmtOffset(finish.offset)}
            {Math.abs(finish.offset) >= MIN / 2 && ' sur le plan'}
          </p>
        </div>
      </div>
    </section>
  );
}
