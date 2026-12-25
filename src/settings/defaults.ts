export type PaperId = 'bond' | 'velin' | 'vintage' | 'nuit';
export type FontId = 'courier' | 'elite' | 'cutive';
export type InkId = 'black' | 'blue' | 'red';
export type OrnamentId = 'none' | 'ivy' | 'tulip' | 'star' | 'moon' | 'dot';
export type AmbienceId = 'silence' | 'fire' | 'nature' | 'rain';

export interface Settings {
  paper: PaperId;
  font: FontId;
  size: number;
  ink: InkId;
  ornament: OrnamentId;
  curved: boolean;
  warmth: number;
  intensity: number;
  halo: number;
  volume: number;
  sound: boolean;
  keySounds: boolean;
  bell: boolean;
  carriageReturn: boolean;
  ambience: AmbienceId;
  noBackspace: boolean;
  spellcheck: boolean;
}

export interface Paper {
  id: PaperId;
  name: string;
  background: string;
  ink: string;
  faded: string;
  edge: string;
  ambient: number;
  dark: boolean;
}

export interface FontDef {
  id: FontId;
  name: string;
  stack: string;
  /** CSS custom property that holds the page font family. */
  cssVar: string;
}

export const PAPER_IDS: readonly PaperId[] = ['bond', 'velin', 'vintage', 'nuit'];
export const FONT_IDS: readonly FontId[] = ['courier', 'elite', 'cutive'];
export const INK_IDS: readonly InkId[] = ['black', 'blue', 'red'];
export const ORNAMENT_IDS: readonly OrnamentId[] = ['none', 'ivy', 'tulip', 'star', 'moon', 'dot'];
export const AMBIENCE_IDS: readonly AmbienceId[] = ['silence', 'fire', 'nature', 'rain'];
export const SIZE_STEPS: readonly number[] = [14, 16, 18, 20, 22, 24, 26];

export const PAPERS: Record<PaperId, Paper> = {
  bond: {
    id: 'bond',
    name: 'Bond',
    background: '#FFFFFF',
    ink: '#17150F',
    faded: '23,21,15',
    edge: 'rgba(0, 0, 0, 0.24)',
    ambient: 0.44,
    dark: false,
  },
  velin: {
    id: 'velin',
    name: 'Vélin',
    background: '#FFFFFF',
    ink: '#2A251C',
    faded: '42,37,28',
    edge: 'rgba(0, 0, 0, 0.24)',
    ambient: 0.44,
    dark: false,
  },
  vintage: {
    id: 'vintage',
    name: 'Vintage',
    background: '#FFFFFF',
    ink: '#2B2318',
    faded: '43,35,24',
    edge: 'rgba(0, 0, 0, 0.26)',
    ambient: 0.44,
    dark: false,
  },
  nuit: {
    id: 'nuit',
    name: 'Nuit',
    background: '#1B1A18',
    ink: '#E9E3D6',
    faded: '233,227,214',
    edge: 'rgba(0, 0, 0, 0.4)',
    ambient: 0.62,
    dark: true,
  },
};

export const FONTS: Record<FontId, FontDef> = {
  courier: {
    id: 'courier',
    name: 'Courier Prime',
    stack: "'Courier Prime', 'Courier New', Courier, monospace",
    cssVar: 'var(--font-courier)',
  },
  elite: {
    id: 'elite',
    name: 'Special Elite',
    stack: "'Special Elite', 'Courier New', Courier, monospace",
    cssVar: 'var(--font-elite)',
  },
  cutive: {
    id: 'cutive',
    name: 'Cutive Mono',
    stack: "'Cutive Mono', 'Courier New', Courier, monospace",
    cssVar: 'var(--font-cutive)',
  },
};

/** Ink colours per paper mood. `null` means the paper's own ink colour. */
export const INKS: Record<InkId, { light: string | null; dark: string | null }> = {
  black: { light: null, dark: null },
  blue: { light: '#3B4A86', dark: '#AEB9E6' },
  red: { light: '#9A3F55', dark: '#EDB4C2' },
};

export const DEFAULT_SETTINGS: Settings = {
  paper: 'velin',
  font: 'courier',
  size: 18,
  ink: 'black',
  ornament: 'none',
  curved: false,
  warmth: 55,
  intensity: 85,
  halo: 50,
  volume: 70,
  sound: true,
  keySounds: true,
  bell: true,
  carriageReturn: true,
  ambience: 'silence',
  noBackspace: false,
  spellcheck: false,
};

export const LIMITS = {
  warmthMax: 140,
  intensityMax: 140,
  haloMax: 100,
} as const;

export function lineHeightFor(size: number): number {
  return Math.round(1.89 * size);
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Turns any untrusted object (a draft in storage, the `#meta` line of an
 * imported file) into a complete, valid Settings value. Unknown keys are
 * dropped; missing or invalid values fall back to the defaults.
 */
export function sanitizeSettings(raw: unknown): Settings {
  const source = raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_SETTINGS;
  const size = typeof source.size === 'number' && SIZE_STEPS.includes(source.size) ? source.size : d.size;
  return {
    paper: pick(source.paper, PAPER_IDS, d.paper),
    font: pick(source.font, FONT_IDS, d.font),
    size,
    ink: pick(source.ink, INK_IDS, d.ink),
    ornament: pick(source.ornament, ORNAMENT_IDS, d.ornament),
    curved: bool(source.curved, d.curved),
    warmth: clampInt(source.warmth, 0, LIMITS.warmthMax, d.warmth),
    intensity: clampInt(source.intensity, 0, LIMITS.intensityMax, d.intensity),
    halo: clampInt(source.halo, 0, LIMITS.haloMax, d.halo),
    volume: clampInt(source.volume, 0, 100, d.volume),
    sound: bool(source.sound, d.sound),
    keySounds: bool(source.keySounds, d.keySounds),
    bell: bool(source.bell, d.bell),
    carriageReturn: bool(source.carriageReturn, d.carriageReturn),
    ambience: pick(source.ambience, AMBIENCE_IDS, d.ambience),
    noBackspace: bool(source.noBackspace, d.noBackspace),
    spellcheck: bool(source.spellcheck, d.spellcheck),
  };
}
