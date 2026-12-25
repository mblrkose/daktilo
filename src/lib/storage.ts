import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from '../settings/defaults';
import { sanitizeStats, type Stats } from './stats';

export interface Draft {
  text: string;
  settings: Settings;
  updatedAt: string;
}

export type FlagKey = 'forwardIntro' | 'settingsHint' | 'lastExport' | 'lang';

/**
 * Everything the app persists. The local implementation writes to
 * localStorage; a future online mode can implement the same interface with a
 * server-backed store without touching the UI.
 */
export interface Store {
  /** False when the browser refuses to persist (private mode quota, disabled storage…). */
  readonly persistent: boolean;
  loadDraft(): Draft | null;
  saveDraft(draft: Draft): boolean;
  loadStats(): Stats;
  saveStats(stats: Stats): void;
  loadSeen(): string[];
  saveSeen(seen: readonly string[]): void;
  getFlag(key: FlagKey): string | null;
  setFlag(key: FlagKey, value: string): void;
}

const KEYS = {
  draft: 'daktilo:v1:draft',
  stats: 'daktilo:v1:stats',
  seen: 'daktilo:v1:seen',
  flags: 'daktilo:v1:flags',
} as const;

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export class LocalStore implements Store {
  private readonly backing: Storage | null;
  private readonly memory = new Map<string, string>();
  private readonly canPersist: boolean;

  constructor(backing: Storage | null) {
    this.backing = backing;
    this.canPersist = LocalStore.probe(backing);
  }

  get persistent(): boolean {
    return this.canPersist;
  }

  private static probe(storage: Storage | null): boolean {
    if (!storage) return false;
    try {
      const key = 'daktilo:probe';
      storage.setItem(key, '1');
      storage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  private read(key: string): string | null {
    if (this.memory.has(key)) return this.memory.get(key) ?? null;
    if (!this.backing) return null;
    try {
      return this.backing.getItem(key);
    } catch {
      return null;
    }
  }

  private write(key: string, value: string): boolean {
    this.memory.set(key, value);
    if (!this.backing) return false;
    try {
      this.backing.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  loadDraft(): Draft | null {
    const parsed = parseJson(this.read(KEYS.draft));
    if (parsed === null || typeof parsed !== 'object') return null;
    const raw = parsed as Record<string, unknown>;
    if (typeof raw.text !== 'string') return null;
    return {
      text: raw.text,
      settings: sanitizeSettings(raw.settings ?? DEFAULT_SETTINGS),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    };
  }

  saveDraft(draft: Draft): boolean {
    try {
      return this.write(KEYS.draft, JSON.stringify(draft));
    } catch {
      return false;
    }
  }

  loadStats(): Stats {
    return sanitizeStats(parseJson(this.read(KEYS.stats)));
  }

  saveStats(stats: Stats): void {
    this.write(KEYS.stats, JSON.stringify(stats));
  }

  loadSeen(): string[] {
    const parsed = parseJson(this.read(KEYS.seen));
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  }

  remove(key: 'draft'): void {
    const storageKey = KEYS[key];
    this.memory.delete(storageKey);
    try {
      this.backing?.removeItem(storageKey);
    } catch {
      // ignore
    }
  }

  saveSeen(seen: readonly string[]): void {
    this.write(KEYS.seen, JSON.stringify(seen.slice(-60)));
  }

  private loadFlags(): Record<string, string> {
    const parsed = parseJson(this.read(KEYS.flags));
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  }

  getFlag(key: FlagKey): string | null {
    return this.loadFlags()[key] ?? null;
  }

  setFlag(key: FlagKey, value: string): void {
    this.write(KEYS.flags, JSON.stringify({ ...this.loadFlags(), [key]: value }));
  }
}

export function createStore(): Store {
  try {
    return new LocalStore(window.localStorage);
  } catch {
    return new LocalStore(null);
  }
}
