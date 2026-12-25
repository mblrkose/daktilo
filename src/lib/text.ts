/** Keeps heavy multi-megabyte pages responsive: only texts below this size are persisted. */
export const MAX_PERSIST_CHARS = 2_000_000;

/** Grows the historical word total as the page gets longer (also after pasting or importing). */
export function growDelta(previousWords: number, nextWords: number): number {
  return nextWords > previousWords ? nextWords - previousWords : 0;
}
