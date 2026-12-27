interface Props {
  from: number;
  to: number;
  now: number;
  /** Repères : quand partir, quand être sur place, quand le coureur arrive. */
  marks: { at: number; label: string; kind: 'partir' | 'place' | 'arrivee' | 'barriere' }[];
}

/** Réglette de l'étape en cours : le curseur avance avec l'heure vers l'arrivée du coureur. */
export function LegRuler({ from, to, now, marks }: Props) {
  const share = (at: number) => Math.min(1, Math.max(0, (at - from) / Math.max(1, to - from)));
  const visible = marks.filter((m) => m.at > from && m.at <= to);
  return (
    <div className="reglette" aria-hidden="true" style={{ '--fait': `${share(now) * 100}%` } as React.CSSProperties}>
      <div className="reglette-traits" />
      <div className="reglette-traits est-fait" />
      {visible.map((m) => (
        <i key={m.kind} className={`reglette-repere est-${m.kind}`} style={{ left: `${share(m.at) * 100}%` }} title={m.label} />
      ))}
      <i className="reglette-curseur" />
    </div>
  );
}
