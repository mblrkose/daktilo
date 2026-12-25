import { useEffect } from 'react';

export interface ToastItem {
  id: number;
  text: string;
  kind: 'info' | 'milestone' | 'error';
  /** When set, the toast shows two buttons. */
  actions?: { label: string; kind: 'primary' | 'ghost'; onClick: () => void }[];
}

interface ToastsProps {
  milestone: string | null;
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export function Milestone({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="milestone" role="status" aria-live="polite">
      {text}
    </p>
  );
}

function Toast({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: number) => void }) {
  useEffect(() => {
    if (toast.actions) return undefined;
    const id = window.setTimeout(() => onDismiss(toast.id), 3600);
    return () => window.clearTimeout(id);
  }, [toast, onDismiss]);

  return (
    <div className="toast" data-kind={toast.kind} role={toast.kind === 'error' ? 'alert' : 'status'}>
      <span className="toast-text">{toast.text}</span>
      {toast.actions && (
        <span className="toast-actions">
          {toast.actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className={action.kind === 'primary' ? 'toast-btn toast-btn-primary' : 'toast-btn'}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}

export function Toasts({ milestone, toasts, onDismiss }: ToastsProps) {
  return (
    <>
      <Milestone text={milestone} />
      <div className="toasts" aria-live="polite">
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />
        ))}
      </div>
    </>
  );
}
