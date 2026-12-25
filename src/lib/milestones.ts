import { addWords, dayKey, streakEndingOn, wordMilestoneBetween, type Stats } from './stats';

export type MilestoneId =
  | 'w100'
  | 'w272'
  | 'w1000'
  | 'w5000'
  | 'w10000'
  | 'w25000'
  | 'w50000'
  | 'forward'
  | 'flow'
  | 'night'
  | 'early'
  | 'streak2'
  | 'streak7'
  | 'streak30'
  | 'first';

export const FORWARD_QUIET_WORDS = 300;
export const FLOW_GAP_MS = 2 * 60 * 1000;
export const FLOW_SPAN_MS = 20 * 60 * 1000;
export const FIRST_WORDS = 60;

const STREAK_IDS: Record<number, MilestoneId> = { 2: 'streak2', 7: 'streak7', 30: 'streak30' };
const MAX_SEEN = 60;

export interface TrackerOptions {
  stats: Stats;
  seen: readonly string[];
  now?: () => number;
  onMilestone: (id: MilestoneId) => void;
  onStats: (stats: Stats) => void;
}

export interface TypedInfo {
  /** The input deleted something. */
  erase: boolean;
  /** Forward-only mode was on for this input. */
  forwardOnly: boolean;
}

/**
 * Watches typing and decides when a milestone has been earned. Pure logic with
 * an injected clock, so it can be unit-tested without a browser.
 */
export class MilestoneTracker {
  private stats: Stats;
  private seen: Set<string>;
  private readonly now: () => number;
  private readonly onMilestone: (id: MilestoneId) => void;
  private readonly onStats: (stats: Stats) => void;
  private forwardRun = 0;
  private flowStart: number | null = null;
  private flowLast: number | null = null;
  private sessionWords = 0;
  private wroteToday = false;

  constructor(options: TrackerOptions) {
    this.stats = { totalWords: options.stats.totalWords, days: [...options.stats.days] };
    this.seen = new Set(options.seen.slice(-MAX_SEEN));
    this.now = options.now ?? (() => Date.now());
    this.onMilestone = options.onMilestone;
    this.onStats = options.onStats;
  }

  /** True when the user has written at least FIRST_WORDS this session. */
  get sessionWordCount(): number {
    return this.sessionWords;
  }

  has(id: MilestoneId): boolean {
    return this.seen.has(id);
  }

  seenList(): string[] {
    return Array.from(this.seen);
  }

  /** The historical totals as they stand right now. */
  currentStats(): Stats {
    return this.stats;
  }

  /** Records words that arrived in one jump (paste, import) without milestone texts. */
  bulkWords(words: number): void {
    if (words <= 0) return;
    this.stats = addWords(this.stats, dayKey(this.now()), words);
    this.onStats(this.stats);
  }

  /** Replaces the historical totals (used when a file carries its own stats). */
  replaceStats(stats: Stats): void {
    this.stats = { totalWords: stats.totalWords, days: [...stats.days] };
    this.onStats(this.stats);
  }

  /** Emits a milestone at most once. */
  announce(id: MilestoneId): void {
    if (this.seen.has(id)) return;
    this.seen.add(id);
    if (this.seen.size > MAX_SEEN) {
      const oldest = this.seen.values().next().value;
      if (oldest !== undefined) this.seen.delete(oldest);
    }
    this.onMilestone(id);
  }

  typed(delta: number, info: TypedInfo): void {
    const now = this.now();

    if (this.flowLast === null || now - this.flowLast > FLOW_GAP_MS) this.flowStart = now;
    this.flowLast = now;
    if (this.flowStart !== null && now - this.flowStart >= FLOW_SPAN_MS) this.announce('flow');

    if (info.erase || !info.forwardOnly) this.forwardRun = 0;
    else if (delta > 0) this.forwardRun += delta;
    if (this.forwardRun >= FORWARD_QUIET_WORDS) this.announce('forward');

    if (delta <= 0) return;

    this.sessionWords += delta;
    const before = this.stats.totalWords;
    const after = before + delta;
    const day = dayKey(now);
    const isNewDay = !this.stats.days.includes(day);
    this.stats = addWords(this.stats, day, delta);
    this.onStats(this.stats);

    const wordId = wordMilestoneBetween(before, after);
    if (wordId) this.announce(wordId);

    if (!this.wroteToday) {
      this.wroteToday = true;
      const streak = streakEndingOn(this.stats.days, day);
      const streakId = STREAK_IDS[streak];
      if (streakId && isNewDay) this.announce(streakId);
    }

    if (this.sessionWords >= FIRST_WORDS) this.announce('first');

    if (this.sessionWords >= 50) {
      const hour = new Date(now).getHours();
      if (hour < 5) this.announce('night');
      else if (hour < 7) this.announce('early');
    }
  }
}
