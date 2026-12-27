import { X } from 'lucide-react';
import { sameDay } from '../lib/format';

const DAY = 86_400_000;
const dayName = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' });

const pad = (n: number) => String(n).padStart(2, '0');
const toClock = (ms: number) => `${pad(new Date(ms).getHours())}:${pad(new Date(ms).getMinutes())}`;

interface Props {
  label: string;
  value: number | null;
  /** Jour proposé quand le champ est vide. */
  suggest: number;
  /** Bornes des jours proposés. */
  from: number;
  to: number;
  onChange: (value: number | null) => void;
  hint?: string;
}

/** Heure, et jour quand la course en couvre plusieurs. Vide = pas d'heure. */
export function TimeField({ label, value, suggest, from, to, onChange, hint }: Props) {
  const current = value ?? suggest;
  const days: number[] = [];
  const first = new Date(from);
  first.setHours(12, 0, 0, 0);
  for (let d = first.getTime(); days.length < 8 && (d <= to || sameDay(d, to)); d += DAY) days.push(d);
  if (!days.some((d) => sameDay(d, current))) days.push(current);

  const combine = (day: number, clock: string) => {
    const [h, m] = clock.split(':').map(Number);
    const date = new Date(day);
    date.setHours(h, m, 0, 0);
    return date.getTime();
  };

  return (
    <div className="champ">
      <span>{label}</span>
      <div className={`heure ${days.length > 1 ? 'heure-jour' : ''}`}>
        {days.length > 1 && (
          <select
            className="saisie"
            aria-label={`${label}, jour`}
            value={days.find((d) => sameDay(d, current))}
            disabled={value === null}
            onChange={(e) => onChange(combine(Number(e.target.value), toClock(current)))}
          >
            {days.map((d) => (
              <option key={d} value={d}>
                {dayName.format(d)}
              </option>
            ))}
          </select>
        )}
        <input
          className="saisie"
          type="time"
          aria-label={label}
          value={value === null ? '' : toClock(value)}
          onChange={(e) => onChange(e.target.value ? combine(current, e.target.value) : null)}
        />
        {value !== null && (
          <button type="button" className="heure-vider" aria-label={`Effacer : ${label}`} onClick={() => onChange(null)}>
            <X size={17} />
          </button>
        )}
      </div>
      {hint && <p className="aide">{hint}</p>}
    </div>
  );
}
