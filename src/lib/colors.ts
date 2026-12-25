import { INKS, type InkId, type Paper } from '../settings/defaults';

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16)) as [number, number, number];
}

function clamp255(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function toCss([r, g, b]: [number, number, number]): string {
  return `rgb(${clamp255(r)}, ${clamp255(g)}, ${clamp255(b)})`;
}

/** Warm paper tint applied around the page on a flat sheet. */
const FLAT_TINT: [number, number, number] = [1.06, 1, 0.96];

/** Sheet tone: the paper's colour pulled down into a dim room. */
export function roomColor(paper: Paper): string {
  const [r, g, b] = hexToRgb(paper.background);
  const tint = paper.dark ? ([1, 1, 1] as const) : FLAT_TINT;
  return toCss([
    Math.min(255, r * paper.ambient * tint[0]),
    Math.min(255, g * paper.ambient * tint[1]),
    Math.min(255, b * paper.ambient * tint[2]),
  ]);
}

/**
 * Sheet tone behind a curved sheet: the desk above the roll is much darker on
 * light paper and lifts into a warm glow on dark paper.
 */
export function roomColorCurved(paper: Paper): string {
  const [r, g, b] = hexToRgb(paper.background);
  if (paper.dark) {
    return toCss([Math.min(255, r * 1.95), Math.min(255, g * 1.8), Math.min(255, b * 1.62)]);
  }
  const k = paper.ambient * 0.36;
  return toCss([r * k * 1.04, g * k, b * k * 0.94]);
}

/** Ink for the active paper, lighter on dark sheets so it stays readable. */
export function inkColor(paper: Paper, ink: InkId): string {
  const entry = INKS[ink] ?? INKS.black;
  const chosen = paper.dark ? entry.dark : entry.light;
  return chosen ?? paper.ink;
}

/** Warm lamp light tint: 0 = cool daylight bulb, 1 = deep amber. */
export function lampTint(warmth: number): { core: string; rim: string } {
  const w = Math.max(0, Math.min(140, warmth)) / 140;
  // cool (250, 248, 240) -> warm (255, 214, 150)
  const core = [
    250 + (255 - 250) * w,
    248 + (214 - 248) * w,
    240 + (150 - 240) * w,
  ] as [number, number, number];
  const rim = [core[0], core[1] * (1 - 0.08 * w), core[2] * (1 - 0.2 * w)] as [number, number, number];
  return {
    core: `${clamp255(core[0])}, ${clamp255(core[1])}, ${clamp255(core[2])}`,
    rim: `${clamp255(rim[0])}, ${clamp255(rim[1])}, ${clamp255(rim[2])}`,
  };
}
