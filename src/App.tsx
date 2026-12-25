import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Editor, type EditorChange, type EditorHandle } from './editor/Editor';
import { SettingsSheet } from './components/SettingsSheet';
import { Toolbar, type SaveState } from './components/Toolbar';
import { ExitModal } from './components/ExitModal';
import { Toasts, type ToastItem } from './components/Toasts';
import { SoundEngine } from './audio/engine';
import { DICTS, detectLang, type Lang } from './i18n';
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from './settings/types';
import { countWords } from './lib/wordcount';
import { MAX_PERSIST_CHARS } from './lib/text';
import { emptyStats, type Stats } from './lib/stats';
import { MilestoneTracker, type MilestoneId } from './lib/milestones';
import { createStore, type Store } from './lib/storage';
import { copyText, downloadText } from './lib/download';
import { fingerprint } from './lib/fingerprint';
import {
  decodeDaktilo,
  encodeDaktilo,
  exportFilename,
  titleFromText,
  type DaktiloDocument,
} from './lib/fileFormat';

interface Boot {
  store: Store;
  initialText: string;
  initialSettings: Settings;
  lang: Lang;
  stats: Stats;
  seen: string[];
  forwardIntro: boolean;
  settingsHintPending: boolean;
}

function computeBoot(): Boot {
  const store = createStore();
  const draft = store.loadDraft();
  const introSeen = store.getFlag('forwardIntro') !== null;
  const base = draft?.settings ?? DEFAULT_SETTINGS;
  const initialSettings: Settings = introSeen ? base : { ...base, noBackspace: true };
  return {
    store,
    initialText: draft?.text ?? '',
    initialSettings,
    lang: detectLang(),
    stats: store.loadStats(),
    seen: store.loadSeen(),
    forwardIntro: !introSeen,
    settingsHintPending: store.getFlag('settingsHint') === null,
  };
}

type PendingImport = { kind: 'plain'; text: string } | { kind: 'daktilo'; doc: DaktiloDocument };

const SAVE_DEBOUNCE_MS = 500;
const HINT_DELAY_MS = 1400;
const MILESTONE_VISIBLE_MS = 3800;
const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

export function App() {
  const boot = useMemo(computeBoot, []);
  const { store } = boot;

  const [settings, setSettings] = useState<Settings>(boot.initialSettings);
  const [lang, setLang] = useState<Lang>(boot.lang);
  const [words, setWords] = useState(() => countWords(boot.initialText));
  const [, setStats] = useState<Stats>(boot.stats);
  void words;
  const [saveState, setSaveState] = useState<SaveState>(store.persistent ? 'saved' : 'unavailable');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hint, setHint] = useState<'settings' | null>(null);
  const [forwardIntro, setForwardIntro] = useState(boot.forwardIntro);
  const [fullscreen, setFullscreen] = useState(false);
  const [revision, setRevision] = useState(0);
  const bumpRevision = useCallback(() => setRevision((n) => n + 1), []);
  const [exitOpen, setExitOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [milestone, setMilestone] = useState<{ id: MilestoneId; seq: number } | null>(null);
  const [typing, setTyping] = useState(false);

  const t = DICTS[lang];

  // ——— Refs kept in sync for event handlers and unmount cleanup ———
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const langRef = useRef(lang);
  langRef.current = lang;
  const editorRef = useRef<EditorHandle>(null);
  const textRef = useRef(boot.initialText);
  const prevWordsRef = useRef(words);
  const exportedFpRef = useRef(store.getFlag('lastExport') ?? fingerprint(''));
  const saveTimerRef = useRef(0);
  const hintTimerRef = useRef(0);
  const milestoneTimerRef = useRef(0);
  const toastSeqRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const engine = useMemo(() => new SoundEngine(), []);
  const trackerRef = useRef<MilestoneTracker | null>(null);

  const showMilestone = useCallback((id: MilestoneId) => {
    setMilestone((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }));
    if (milestoneTimerRef.current) window.clearTimeout(milestoneTimerRef.current);
    milestoneTimerRef.current = window.setTimeout(() => setMilestone(null), MILESTONE_VISIBLE_MS);
    const tracker = trackerRef.current;
    if (tracker) store.saveSeen(tracker.seenList());
  }, [store]);

  if (!trackerRef.current) {
    trackerRef.current = new MilestoneTracker({
      stats: boot.stats,
      seen: boot.seen,
      onMilestone: showMilestone,
      onStats: (next) => setStats(next),
    });
  }

  const pushToast = useCallback(
    (text: string, kind: ToastItem['kind'] = 'info', buildActions?: (id: number) => ToastItem['actions']) => {
      toastSeqRef.current += 1;
      const id = toastSeqRef.current;
      const actions = buildActions?.(id);
      setToasts((prev) => [...prev.slice(-2), { id, text, kind, actions }]);
      if (!actions) {
        window.setTimeout(() => setToasts((prev) => prev.filter((item) => item.id !== id)), 3600);
      }
    },
    [],
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // ——— Saving ———
  const flushSave = useCallback((): boolean => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = 0;
    }
    const text = editorRef.current?.getText() ?? textRef.current;
    if (text.length > MAX_PERSIST_CHARS) {
      setSaveState('unavailable');
      return false;
    }
    const ok = store.saveDraft({ text, settings: settingsRef.current, updatedAt: new Date().toISOString() });
    setSaveState(ok ? 'saved' : 'unavailable');
    return ok;
  }, [store]);

  const scheduleSave = useCallback(() => {
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = 0;
      flushSave();
    }, SAVE_DEBOUNCE_MS);
  }, [flushSave]);

  // ——— Typing ———
  const handleChange = useCallback(
    (change: EditorChange) => {
      textRef.current = change.text;
      prevWordsRef.current = change.words;
      setWords(change.words);
      trackerRef.current?.typed(change.delta, { erase: change.erase, forwardOnly: change.forwardOnly });
      scheduleSave();
    },
    [scheduleSave],
  );

  const handleBurned = useCallback(() => {
    textRef.current = '';
    prevWordsRef.current = 0;
    setWords(0);
    editorRef.current?.setText('');
    bumpRevision();
    exportedFpRef.current = fingerprint('');
    store.setFlag('lastExport', fingerprint(''));
    flushSave();
    editorRef.current?.focus();
  }, [flushSave, store]);

  // ——— Settings ———
  const changeSettings = useCallback(
    (patch: Partial<Settings>) => {
      const next = sanitizeSettings({ ...settingsRef.current, ...patch });
      settingsRef.current = next;
      setSettings(next);
      scheduleSave();
    },
    [scheduleSave],
  );

  const changeLang = useCallback(
    (next: Lang) => {
      setLang(next);
      store.setFlag('lang', next);
    },
    [store],
  );

  // Engine follows the settings.
  useEffect(() => {
    engine.configure({
      sound: settings.sound,
      keySounds: settings.keySounds,
      bell: settings.bell,
      carriageReturn: settings.carriageReturn,
      volume: settings.volume,
      ambience: settings.ambience,
    });
  }, [engine, settings.sound, settings.keySounds, settings.bell, settings.carriageReturn, settings.volume, settings.ambience]);

  // First gesture wakes the audio context.
  useEffect(() => {
    const wake = () => {
      if (!settingsRef.current.sound) return;
      void engine.wake();
    };
    window.addEventListener('keydown', wake);
    window.addEventListener('pointerdown', wake);
    return () => {
      window.removeEventListener('keydown', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, [engine]);

  useEffect(() => () => engine.dispose(), [engine]);

  // ——— Document language / title ———
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = DICTS[lang].documentTitle;
  }, [lang]);

  // ——— Settings hint on first visit: only once the forward-only tip is settled ———
  useEffect(() => {
    if (!boot.settingsHintPending || forwardIntro) return undefined;
    hintTimerRef.current = window.setTimeout(() => setHint('settings'), HINT_DELAY_MS);
    return () => window.clearTimeout(hintTimerRef.current);
  }, [boot.settingsHintPending, forwardIntro]);

  const dismissHint = useCallback(() => {
    store.setFlag('settingsHint', '1');
    setHint(null);
  }, [store]);

  const handleForwardChoice = useCallback(
    (keep: boolean) => {
      setForwardIntro(false);
      store.setFlag('forwardIntro', keep ? '1' : '0');
      changeSettings({ noBackspace: keep });
      editorRef.current?.focus();
    },
    [changeSettings, store],
  );

  // ——— Fullscreen ———
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (typeof document.documentElement.requestFullscreen === 'function') {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      } else {
        pushToast(DICTS[langRef.current].toasts.fullscreenDenied);
      }
    } catch {
      pushToast(DICTS[langRef.current].toasts.fullscreenDenied);
    }
  }, [pushToast]);

  const toggleSettings = useCallback(() => {
    setSettingsOpen((open) => {
      const next = !open;
      if (!next) window.setTimeout(() => editorRef.current?.focus(), 0);
      return next;
    });
  }, []);

  const toggleSound = useCallback(() => {
    const next = !settingsRef.current.sound;
    changeSettings({ sound: next });
    if (next) void engine.wake();
    editorRef.current?.focus();
  }, [changeSettings, engine]);

  const toggleForwardOnly = useCallback(() => {
    changeSettings({ noBackspace: !settingsRef.current.noBackspace });
    editorRef.current?.focus();
  }, [changeSettings]);

  // ——— Building the export document ———
  const currentText = useCallback(() => editorRef.current?.getText() ?? textRef.current, []);

  const buildDocument = useCallback((): DaktiloDocument => {
    const text = currentText();
    return {
      text,
      settings: settingsRef.current,
      meta: {
        title: titleFromText(text),
        savedAt: new Date().toISOString(),
        lang: langRef.current,
        stats: trackerRef.current?.currentStats() ?? emptyStats(),
      },
    };
  }, [currentText]);

  const markExported = useCallback(
    (text: string) => {
      const fp = fingerprint(text);
      exportedFpRef.current = fp;
      store.setFlag('lastExport', fp);
    },
    [store],
  );

  const handleCopy = useCallback(async () => {
    const ok = await copyText(currentText());
    const dict = DICTS[langRef.current];
    pushToast(ok ? dict.toasts.copied : dict.toasts.copyFailed, ok ? 'info' : 'error');
  }, [currentText, pushToast]);

  const handleDownload = useCallback(() => {
    const doc = buildDocument();
    downloadText(exportFilename(), encodeDaktilo(doc));
    markExported(doc.text);
    flushSave();
    pushToast(DICTS[langRef.current].toasts.downloaded);
  }, [buildDocument, flushSave, markExported, pushToast]);

  const handleDownloadPlain = useCallback(() => {
    downloadText(exportFilename(), currentText());
    pushToast(DICTS[langRef.current].toasts.downloaded);
  }, [currentText, pushToast]);

  // ——— Import ———
  const applyDaktilo = useCallback(
    (doc: DaktiloDocument) => {
      const dict = DICTS[langRef.current];
      editorRef.current?.setText(doc.text);
      bumpRevision();
      textRef.current = doc.text;
      prevWordsRef.current = countWords(doc.text);
      setWords(countWords(doc.text));
      const nextSettings = sanitizeSettings(doc.settings);
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      if (doc.meta.lang === 'tr' || doc.meta.lang === 'en') changeLang(doc.meta.lang);
      if (doc.meta.stats) trackerRef.current?.replaceStats(doc.meta.stats);
      markExported(doc.text);
      if (boot.forwardIntro) {
        setForwardIntro(false);
        store.setFlag('forwardIntro', '1');
      }
      store.setFlag('settingsHint', '1');
      setHint(null);
      flushSave();
      pushToast(dict.toasts.imported);
      requestAnimationFrame(() => editorRef.current?.focus());
    },
    [boot.forwardIntro, changeLang, flushSave, markExported, pushToast, store],
  );

  const applyPlain = useCallback(
    (text: string) => {
      const dict = DICTS[langRef.current];
      editorRef.current?.setText(text);
      bumpRevision();
      textRef.current = text;
      const nextWords = countWords(text);
      const added = Math.max(0, nextWords - prevWordsRef.current);
      prevWordsRef.current = nextWords;
      setWords(nextWords);
      if (added > 0) trackerRef.current?.bulkWords(added);
      markExported(text);
      flushSave();
      pushToast(dict.toasts.importedPlain);
      requestAnimationFrame(() => editorRef.current?.focus());
    },
    [flushSave, markExported, pushToast],
  );

  const offerReplace = useCallback(
    (pending: PendingImport) => {
      const dict = DICTS[langRef.current];
      pushToast(dict.toasts.replaceConfirm, 'info', (id) => [
        {
          label: dict.toasts.replace,
          kind: 'primary',
          onClick: () => {
            dismissToast(id);
            if (pending.kind === 'plain') applyPlain(pending.text);
            else applyDaktilo(pending.doc);
          },
        },
        {
          label: dict.toasts.keepMine,
          kind: 'ghost',
          onClick: () => dismissToast(id),
        },
      ]);
    },
    [applyDaktilo, applyPlain, dismissToast, pushToast],
  );

  const handleFile = useCallback(
    async (file: File) => {
      const dict = () => DICTS[langRef.current];
      if (file.size > MAX_IMPORT_BYTES) {
        pushToast(dict().toasts.importError, 'error');
        return;
      }
      let source: string;
      try {
        source = await file.text();
      } catch {
        pushToast(dict().toasts.readError, 'error');
        return;
      }
      const result = decodeDaktilo(source);
      if (result.kind === 'error') {
        pushToast(
          result.error === 'unsupported-version' ? dict().toasts.importVersion : dict().toasts.importError,
          'error',
        );
        return;
      }
      const hasText = currentText().trim().length > 0;
      if (result.kind === 'plain') {
        if (result.text.length === 0) {
          pushToast(dict().toasts.importedPlain);
          return;
        }
        if (hasText && result.text !== currentText()) offerReplace({ kind: 'plain', text: result.text });
        else applyPlain(result.text);
        return;
      }
      if (hasText && result.doc.text !== currentText()) offerReplace({ kind: 'daktilo', doc: result.doc });
      else applyDaktilo(result.doc);
    },
    [applyDaktilo, applyPlain, currentText, offerReplace, pushToast],
  );

  const handleImportClick = useCallback(() => {
    const input = fileInputRef.current;
    if (!input) return;
    input.value = '';
    input.click();
  }, []);

  // Window-wide drag & drop of a text file.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      document.body.dataset.dragging = 'true';
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) delete document.body.dataset.dragging;
    };
    const onDrop = (event: DragEvent) => {
      depth = 0;
      delete document.body.dataset.dragging;
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;
      event.preventDefault();
      void handleFile(file);
    };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleFile]);

  // ——— Exit flow ———
  const attemptClose = useCallback(() => {
    try {
      if (window.opener || window.history.length <= 1) window.close();
    } catch {
      // some browsers refuse; the toast below tells the user what to do
    }
  }, []);

  const handleExit = useCallback(() => {
    if (currentText().trim().length === 0) {
      flushSave();
      attemptClose();
      return;
    }
    setSettingsOpen(false);
    setExitOpen(true);
  }, [attemptClose, currentText, flushSave]);

  const handleDownloadAndExit = useCallback(() => {
    const doc = buildDocument();
    downloadText(exportFilename(), encodeDaktilo(doc));
    markExported(doc.text);
    flushSave();
    setExitOpen(false);
    pushToast(DICTS[langRef.current].exit.downloaded);
    attemptClose();
  }, [attemptClose, buildDocument, flushSave, markExported, pushToast]);

  const handleDiscardAndExit = useCallback(() => {
    flushSave();
    setExitOpen(false);
    attemptClose();
  }, [attemptClose, flushSave]);

  // ——— Unload protection + flush ———
  const dirty = fingerprint(textRef.current) !== exportedFpRef.current;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    const flush = () => {
      flushSave();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushSave]);

  // Flush on unmount as a last resort.
  useEffect(() => () => void flushSave(), [flushSave]);

  // Expose a tiny debugging surface for automated checks (read-only helpers).
  useEffect(() => {
    const api = {
      getText: () => textRef.current,
      getSettings: () => settingsRef.current,
      isDirty: () => dirtyRef.current,
    };
    (window as unknown as { __daktilo?: typeof api }).__daktilo = api;
    return () => {
      delete (window as unknown as { __daktilo?: typeof api }).__daktilo;
    };
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    dismissHintIfPending();
    window.setTimeout(() => editorRef.current?.focus(), 0);
  }, []);

  const dismissHintIfPending = useCallback(() => {
    if (hint === 'settings') {
      store.setFlag('settingsHint', '1');
      setHint(null);
    }
  }, [hint, store]);

  return (
    <div className="app" data-lang={lang} data-typing={typing ? 'true' : 'false'}>
      <Editor
        ref={editorRef}
        settings={settings}
        lang={lang}
        t={t}
        engine={engine}
        words={words}
        initialText={boot.initialText}
        revision={revision}
        onChange={handleChange}
        onBurned={handleBurned}
        onTypingChange={setTyping}
      />

      <Toolbar
        t={t}
        saveState={saveState}
        soundOn={settings.sound}
        fullscreen={fullscreen}
        forwardOnly={settings.noBackspace}
        forwardIntro={forwardIntro}
        onForwardChoice={handleForwardChoice}
        settingsOpen={settingsOpen}
        hint={settingsOpen ? null : hint}
        onDismissHint={dismissHint}
        onOpenSettings={toggleSettings}
        onToggleSound={toggleSound}
        onToggleFullscreen={() => void toggleFullscreen()}
        onToggleForwardOnly={toggleForwardOnly}
        onImportClick={handleImportClick}
        onCopy={() => void handleCopy()}
        onDownload={handleDownload}
        onDownloadPlain={handleDownloadPlain}
        onExit={handleExit}
      />

      {settingsOpen && (
        <SettingsSheet
          settings={settings}
          lang={lang}
          t={t}
          onChange={changeSettings}
          onLangChange={changeLang}
          onClose={closeSettings}
        />
      )}

      {exitOpen && (
        <ExitModal
          t={t}
          onDownloadAndExit={handleDownloadAndExit}
          onDiscard={handleDiscardAndExit}
          onCancel={() => {
            setExitOpen(false);
            editorRef.current?.focus();
          }}
        />
      )}

      <Toasts milestone={milestone ? t.milestones[milestone.id] : null} toasts={toasts} onDismiss={dismissToast} />

      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.text,.md,text/plain"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />

      <div className="drop-veil" aria-hidden="true">
        <div className="drop-card">
          <strong>{t.toolbar.import}</strong>
          <span>{t.exportMenu.download.replace('.txt', '')}</span>
        </div>
      </div>
    </div>
  );
}
