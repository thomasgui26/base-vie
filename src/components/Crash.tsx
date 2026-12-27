import { Component, type ReactNode } from 'react';

/** Si un écran plante, on garde une porte de sortie : les données, elles, sont intactes. */
export class Crash extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page page-etroite">
        <main>
          <h1 className="titre-1">L’affichage a planté</h1>
          <p className="aide accroche">Tes courses et tes pointages sont toujours enregistrés sur cet appareil.</p>
          <button type="button" className="btn btn-clair" onClick={() => location.reload()}>
            Recharger l’app
          </button>
        </main>
      </div>
    );
  }
}
