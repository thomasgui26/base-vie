import { Navigation } from 'lucide-react';
import type { LatLng } from '../lib/geo';
import { NAV_APPS, navUrl, type NavApp } from '../lib/nav';
import { setPrefs, usePrefs } from '../store';

/** « Y aller » : ouvre l'itinéraire voiture vers le point GPS dans l'appli choisie. */
export function GoButton({ to, label = 'Y aller', compact = false }: { to: LatLng; label?: string; compact?: boolean }) {
  const { nav } = usePrefs();
  if (compact) {
    return (
      <a className="btn btn-petit" href={navUrl(nav, to)} target="_blank" rel="noopener noreferrer">
        <Navigation size={16} aria-hidden="true" />
        {label}
      </a>
    );
  }
  return (
    <div className="y-aller">
      <a className="btn btn-clair" href={navUrl(nav, to)} target="_blank" rel="noopener noreferrer">
        <Navigation size={19} aria-hidden="true" />
        {label}
      </a>
      <label className="y-aller-appli">
        <span className="lecteur">Ouvrir avec</span>
        <select value={nav} onChange={(e) => setPrefs({ nav: e.target.value as NavApp })}>
          {Object.entries(NAV_APPS).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
