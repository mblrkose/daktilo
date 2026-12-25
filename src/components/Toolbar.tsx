import { useEffect, useRef, useState } from 'react';
import type { Strings } from '../i18n';
import {
  IconCheck,
  IconClose,
  IconCollapse,
  IconCopy,
  IconExit,
  IconExpand,
  IconExport,
  IconFile,
  IconFilePlain,
  IconForward,
  IconImport,
  IconSettings,
  IconSoundOff,
  IconSoundOn,
  IconWarning,
} from './icons';

export type SaveState = 'saving' | 'saved' | 'unavailable';

interface ToolbarProps {
  t: Strings;
  saveState: SaveState;
  soundOn: boolean;
  fullscreen: boolean;
  forwardOnly: boolean;
  forwardIntro: boolean;
  onForwardChoice: (keep: boolean) => void;
  settingsOpen: boolean;
  hint: 'settings' | null;
  onDismissHint: () => void;
  onOpenSettings: () => void;
  onToggleSound: () => void;
  onToggleFullscreen: () => void;
  onToggleForwardOnly: () => void;
  onImportClick: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onDownloadPlain: () => void;
  onExit: () => void;
}

export function Toolbar({
  t,
  saveState,
  soundOn,
  fullscreen,
  forwardOnly,
  forwardIntro,
  onForwardChoice,
  settingsOpen,
  hint,
  onDismissHint,
  onOpenSettings,
  onToggleSound,
  onToggleFullscreen,
  onToggleForwardOnly,
  onImportClick,
  onCopy,
  onDownload,
  onDownloadPlain,
  onExit,
}: ToolbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuWrapRef.current && !menuWrapRef.current.contains(target)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const statusLabel =
    saveState === 'saving' ? t.save.saving : saveState === 'saved' ? t.save.saved : t.save.unavailable;
  const statusTitle =
    saveState === 'unavailable' ? t.save.unavailableTitle : saveState === 'saved' ? t.save.savedTitle : statusLabel;

  return (
    <header className="toolbar" data-keep-panel="true">
      <div className="toolbar-left">
        <span className="logo" role="img" aria-label={t.appName}>
          <span className="logo-mark" aria-hidden="true">
            D
          </span>
          <span className="logo-word" aria-hidden="true">
            {t.appName}
          </span>
        </span>
      </div>

      <nav className="toolbar-actions" aria-label={t.toolbar.settings}>
        <span className="hint-wrap">
          <button
            type="button"
            className="tool-btn"
            data-open-settings="true"
            data-hint={hint === 'settings' && !settingsOpen ? 'true' : undefined}
            aria-label={t.toolbar.settings}
            title={t.toolbar.settings}
            aria-expanded={settingsOpen}
            onClick={() => {
              if (hint) onDismissHint();
              onOpenSettings();
            }}
          >
            <IconSettings size={20} />
          </button>
          {hint === 'settings' && !settingsOpen && (
            <span className="hint" role="dialog" aria-label={t.hints.settingsTitle}>
              <strong>{t.hints.settingsTitle}</strong>
              <span>{t.hints.settingsText}</span>
              <span className="hint-actions">
                <button
                  type="button"
                  className="hint-open"
                  onClick={() => {
                    onDismissHint();
                    onOpenSettings();
                  }}
                >
                  {t.hints.settingsOpen}
                </button>
                <button type="button" className="hint-later" onClick={onDismissHint}>
                  {t.hints.settingsLater}
                </button>
              </span>
            </span>
          )}
        </span>

        <button
          type="button"
          className="tool-btn"
          aria-label={soundOn ? t.toolbar.soundOn : t.toolbar.soundOff}
          title={soundOn ? t.toolbar.soundOn : t.toolbar.soundOff}
          aria-pressed={soundOn}
          onClick={onToggleSound}
        >
          {soundOn ? <IconSoundOn size={20} /> : <IconSoundOff size={20} />}
        </button>

        <button
          type="button"
          className="tool-btn"
          aria-label={fullscreen ? t.toolbar.exitFullscreen : t.toolbar.fullscreen}
          title={fullscreen ? t.toolbar.exitFullscreen : t.toolbar.fullscreen}
          onClick={onToggleFullscreen}
        >
          {fullscreen ? <IconCollapse size={20} /> : <IconExpand size={20} />}
        </button>

        <span className="hint-wrap">
          <button
            type="button"
            className="pill"
            aria-pressed={forwardOnly}
            aria-label={t.toolbar.forwardOnly}
            title={t.toolbar.forwardOnlyTitle}
            onClick={() => {
              if (forwardIntro) onForwardChoice(!forwardOnly);
              else onToggleForwardOnly();
            }}
          >
            <IconForward size={17} filled={forwardOnly} />
            <span className="pill-label">{t.toolbar.forwardOnly}</span>
          </button>
          {forwardIntro && (
            <span className="hint hint-forward" role="dialog" aria-label={t.hints.forwardTitle}>
              <strong>{t.hints.forwardTitle}</strong>
              <span>{t.hints.forwardText}</span>
              <span className="hint-actions">
                <button type="button" className="hint-open" onClick={() => onForwardChoice(true)}>
                  {t.hints.forwardKeep}
                </button>
                <button type="button" className="hint-later" onClick={() => onForwardChoice(false)}>
                  {t.hints.forwardOff}
                </button>
              </span>
            </span>
          )}
        </span>

        <span className="status" data-state={saveState} role="status" title={statusTitle}>
          {saveState === 'saving' ? (
            <span className="status-dot status-dot-saving" aria-hidden="true" />
          ) : saveState === 'saved' ? (
            <IconCheck size={15} />
          ) : (
            <IconWarning size={15} />
          )}
          <span className="status-label">{statusLabel}</span>
        </span>

        <button
          type="button"
          className="tool-btn"
          aria-label={t.toolbar.import}
          title={t.toolbar.import}
          onClick={onImportClick}
        >
          <IconImport size={20} />
        </button>

        <div className="menu-wrap" ref={menuWrapRef}>
          <button
            type="button"
            className="tool-btn"
            aria-label={t.toolbar.export}
            title={t.toolbar.export}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <IconExport size={20} />
          </button>
          {menuOpen && (
            <div className="menu" role="menu" aria-label={t.toolbar.export}>
              <p className="menu-status">{t.exportMenu.status}</p>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  onCopy();
                }}
              >
                <IconCopy size={18} />
                {t.exportMenu.copy}
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  onDownload();
                }}
              >
                <IconFile size={18} />
                {t.exportMenu.download}
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  onDownloadPlain();
                }}
              >
                <IconFilePlain size={18} />
                {t.exportMenu.downloadPlain}
              </button>
              <p className="menu-hint">{t.exportMenu.hint}</p>
            </div>
          )}
        </div>

        <button
          type="button"
          className="tool-btn"
          aria-label={t.toolbar.exit}
          title={t.toolbar.exit}
          onClick={onExit}
        >
          <IconExit size={20} />
        </button>
      </nav>
    </header>
  );
}

export function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="icon-close" aria-label={label} onClick={onClick}>
      <IconClose size={18} />
    </button>
  );
}
