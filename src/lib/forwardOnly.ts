/** Keys that would move the caret or delete/undo/cut in forward-only mode. */
const BLOCKED_KEYS = new Set([
  'Backspace',
  'Delete',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

const BLOCKED_SHORTCUTS = new Set(['x', 'z', 'y', 'a', 'Backspace', 'Delete']);

/** True when a keydown should be cancelled in forward-only mode. */
export function isBlockedKey(key: string, ctrlOrMeta: boolean): boolean {
  if (BLOCKED_KEYS.has(key)) return true;
  if (ctrlOrMeta) return BLOCKED_SHORTCUTS.has(key.toLowerCase());
  return false;
}

/**
 * Keys that must never insert text through some other path while forward
 * only is on. An empty string means "let the browser handle it".
 */
export function blockedInputKind(inputType: string): 'blocked' | 'tiny' | null {
  if (inputType.startsWith('delete') || inputType === 'historyUndo' || inputType === 'historyRedo') return 'blocked';
  return null;
}
