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

// Une mise à jour en ligne peut retirer un fichier que cette page allait charger : on repart sur la nouvelle version.
addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('basevie:relance') ?? 0);
  if (!navigator.onLine || Date.now() - last < 30_000) return;
  sessionStorage.setItem('basevie:relance', String(Date.now()));
  location.reload();
});

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <Crash>
      <App />
    </Crash>
  </StrictMode>,
);
