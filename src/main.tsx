import '@fontsource-variable/inter-tight/wght.css';
import '@fontsource-variable/urbanist/wght.css';
import './styles/base.css';
import './styles/course.css';
import './styles/carte.css';
import './styles/ecrans.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Crash } from './components/Crash';
import { toast } from './store';

// Une mise à jour en ligne peut retirer un fichier que cette page allait charger : on repart sur la nouvelle version.
addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('basevie:relance') ?? 0);
  if (!navigator.onLine || Date.now() - last < 30_000) return;
  sessionStorage.setItem('basevie:relance', String(Date.now()));
  location.reload();
});

// Nouvelle version installée en arrière-plan : on l'affiche tout de suite si l'app vient de s'ouvrir,
// sinon on propose, pour ne pas couper une saisie en cours.
if (navigator.serviceWorker?.controller) {
  navigator.serviceWorker.addEventListener(
    'controllerchange',
    () => {
      if (document.hidden || performance.now() < 20_000) location.reload();
      else toast('Une nouvelle version de l’app est prête', { action: { label: 'Afficher', run: () => location.reload() } });
    },
    { once: true },
  );
}

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <Crash>
      <App />
    </Crash>
  </StrictMode>,
);
