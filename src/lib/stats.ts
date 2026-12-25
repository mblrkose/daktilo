export interface Stats {
  totalWords: number;
  /** Local calendar days (YYYY-MM-DD) with at least one word written, ascending, max 400. */
  days: string[];
}

export type WordMilestoneId = 'w100' | 'w272' | 'w1000' | 'w5000' | 'w10000' | 'w25000' | 'w50000';

export const WORD_MILESTONES: readonly { at: number; id: WordMilestoneId }[] = [
  { at: 100, id: 'w100' },
  { at: 272, id: 'w272' },
  { at: 1000, id: 'w1000' },
  { at: 5000, id: 'w5000' },
  { at: 10000, id: 'w10000' },
  { at: 25000, id: 'w25000' },
  { at: 50000, id: 'w50000' },
];

export const MAX_DAYS = 400;

export function emptyStats(): Stats {
  return { totalWords: 0, days: [] };
}

/** Local calendar day key, e.g. `2026-12-24`. */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Returns the highest milestone crossed when going from `before` to `after` words. */
export function wordMilestoneBetween(before: number, after: number): WordMilestoneId | null {
  const crossed = WORD_MILESTONES.filter((m) => before < m.at && after >= m.at);
  return crossed.length > 0 ? crossed[crossed.length - 1].id : null;
}

/** Number of consecutive days in `days` ending at `endKey` (inclusive). */
export function streakEndingOn(days: Iterable<string>, endKey: string): number {
  const set = new Set(days);
  let count = 0;
  let cursor = endKey;
  while (set.has(cursor)) {
    count += 1;
    cursor = shiftDay(cursor, -1);
  }
  return count;
}

export function shiftDay(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + delta);
  return dayKey(date.getTime());
}

/** Current streak counts today or yesterday; longest is the best run ever. */
export function streaks(days: readonly string[], now: number): { current: number; longest: number } {
  const unique = Array.from(new Set(days)).sort();
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of unique) {
    run = previous !== null && shiftDay(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  const today = dayKey(now);
  const yesterday = shiftDay(today, -1);
  const current = streakEndingOn(unique, today) || streakEndingOn(unique, yesterday);
  return { current, longest };
}

/** Turns untrusted input (storage, `#meta`) into a valid Stats value. */
export function sanitizeStats(raw: unknown): Stats {
  if (raw === null || typeof raw !== 'object') return emptyStats();
  const source = raw as Record<string, unknown>;
  const totalWords =
    typeof source.totalWords === 'number' && Number.isFinite(source.totalWords) && source.totalWords > 0
      ? Math.floor(source.totalWords)
      : 0;
  const days = Array.isArray(source.days)
    ? Array.from(
        new Set(source.days.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))),
      )
        .sort()
        .slice(-MAX_DAYS)
    : [];
  return { totalWords, days };
}

/** Immutable: adds `delta` words on `day`, keeping the day list sorted and capped. */
export function addWords(stats: Stats, day: string, delta: number): Stats {
  if (delta <= 0) return stats;
  const days = stats.days.includes(day)
    ? stats.days
    : [...stats.days, day].sort().slice(-MAX_DAYS);
  return { totalWords: stats.totalWords + delta, days };
}
