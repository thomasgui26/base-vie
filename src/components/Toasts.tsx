import { X } from 'lucide-react';
import { closeToast, useToasts } from '../store';

export function Toasts() {
  const toasts = useToasts();
  return (
    <div className="messages" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`message message-${t.tone}`}>
          <p>{t.text}</p>
          {t.action && (
            <button
              type="button"
              className="btn btn-petit"
              onClick={() => {
                t.action?.run();
                closeToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          {!t.action && (
            <button type="button" className="btn-rond" aria-label="Fermer" onClick={() => closeToast(t.id)}>
              <X size={18} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
