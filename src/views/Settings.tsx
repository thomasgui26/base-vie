import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Confirm } from '../components/Confirm';
import { RouteSketch } from '../components/RouteSketch';
import { fmtInt, fmtKm } from '../lib/format';
import { replaceTrack, resetLogs, updateRace } from '../lib/race';
import { exportBackup } from '../lib/storage';
import { totals, type Track } from '../lib/track';
import type { Race } from '../lib/types';
import { go } from '../router';
import { changeRace, dropRace, putRace, putTrack, toast } from '../store';
import { DropZone, RaceFields, readGpx } from './RaceForm';

const slug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'course';

/** Partage natif sur téléphone (AirDrop, messagerie…), téléchargement sinon. */
async function saveBackup(race: Race, track: Track) {
  const file = new File([exportBackup(race, track)], `${slug(race.name)}.basevie.json`, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: race.name });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export function Settings({ race, track }: { race: Race; track: Track }) {
  const [asking, setAsking] = useState<'effacer' | 'supprimer' | null>(null);
  const t = totals(track);

  const changeTrack = async (file: File) => {
    const draft = await readGpx(file);
    if (!draft) return;
    putTrack(race.id, draft.track);
    changeRace(race.id, (r) => replaceTrack(r, draft.track));
    toast('Tracé remplacé. Vérifie la position des ravitos.');
  };

  return (
    <div className="reglages">
      <section className="carte" aria-label="Course">
        <RaceFields value={race} onChange={(patch) => changeRace(race.id, (r) => updateRace(r, patch))} />
      </section>

      <section className="carte apercu" aria-label="Tracé">
        <h2 className="titre-2">Tracé</h2>
        <RouteSketch track={track} width={320} height={120} />
        <p className="etiquette">
          {fmtKm(t.km)} km{track.hasEle && `, ${fmtInt(t.up)} m de montée`}
        </p>
        <DropZone small title="Remplacer le GPX" onFile={changeTrack} />
      </section>

      <section className="carte" aria-label="Sauvegarde">
        <h2 className="titre-2">Sauvegarde</h2>
        <p className="aide">
          Cette course n’existe que sur cet appareil. Exporte-la pour la garder en lieu sûr ou l’ouvrir sur un autre
          téléphone.
        </p>
        <button type="button" className="btn btn-clair" onClick={() => saveBackup(race, track)}>
          <Download size={18} aria-hidden="true" />
          Exporter la course
        </button>
      </section>

      <section className="carte" aria-label="Recommencer ou supprimer">
        <h2 className="titre-2">Recommencer ou supprimer</h2>
        <button type="button" className="btn" onClick={() => setAsking('effacer')}>
          <RotateCcw size={17} aria-hidden="true" />
          Effacer les pointages
        </button>
        <button type="button" className="btn btn-danger" onClick={() => setAsking('supprimer')}>
          <Trash2 size={17} aria-hidden="true" />
          Supprimer la course
        </button>
      </section>

      {asking === 'effacer' && (
        <Confirm
          title="Effacer tous les pointages ?"
          confirm="Effacer les pointages"
          danger
          onClose={() => setAsking(null)}
          onConfirm={() => {
            changeRace(race.id, resetLogs);
            setAsking(null);
            toast('Pointages effacés', { action: { label: 'Annuler', run: () => putRace(race) } });
          }}
        >
          <p className="aide">Les ravitos et les listes restent, mais tout est décoché. Pratique après un essai.</p>
        </Confirm>
      )}
      {asking === 'supprimer' && (
        <Confirm
          title={`Supprimer ${race.name} ?`}
          confirm="Supprimer"
          danger
          onClose={() => setAsking(null)}
          onConfirm={() => {
            go('#/', true);
            dropRace(race.id);
            toast(`${race.name} supprimée`, {
              action: {
                label: 'Annuler',
                run: () => {
                  putTrack(race.id, track);
                  putRace(race);
                },
              },
            });
          }}
        >
          <p className="aide">Le tracé, les ravitos et les pointages seront effacés de cet appareil.</p>
        </Confirm>
      )}
    </div>
  );
}
