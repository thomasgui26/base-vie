import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  title: string;
  children?: ReactNode;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function Confirm({ title, children, confirm, cancel = 'Annuler', danger, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      className="fenetre"
      aria-labelledby="fenetre-titre"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <h2 id="fenetre-titre" className="titre-2">
        {title}
      </h2>
      {children}
      <div className="fenetre-actions">
        <button type="button" className="btn btn-clair" onClick={() => ref.current?.close()}>
          {cancel}
        </button>
        <button type="button" className={`btn ${danger ? 'btn-danger' : ''}`} onClick={onConfirm}>
          {confirm}
        </button>
      </div>
    </dialog>
  );
}
