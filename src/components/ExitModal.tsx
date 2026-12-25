import { useEffect, useRef } from 'react';
import type { Strings } from '../i18n';
import { IconExport } from './icons';

interface ExitModalProps {
  t: Strings;
  onDownloadAndExit: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

export function ExitModal({ t, onDownloadAndExit, onDiscard, onCancel }: ExitModalProps) {
  const downloadRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    downloadRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (previous && typeof previous.focus === 'function') previous.focus({ preventScroll: true });
    };
  }, [onCancel]);

  return (
    <div className="modal-veil" onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="exit-title"
        aria-describedby="exit-text"
        data-keep-panel="true"
      >
        <h2 id="exit-title" className="modal-title">
          {t.exit.title}
        </h2>
        <p id="exit-text" className="modal-text">
          {t.exit.text}
        </p>
        <div className="modal-actions">
          <button ref={downloadRef} type="button" className="btn btn-primary" onClick={onDownloadAndExit}>
            <IconExport size={17} />
            {t.exit.download}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onDiscard}>
            {t.exit.discard}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            {t.exit.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}
