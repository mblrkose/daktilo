/**
 * Procedural textures for the writing room, drawn once on offscreen canvases
 * and cached as data URLs. Nothing is downloaded: every pixel is generated
 * here at runtime, so the build stays a plain static bundle.
 */

const TILE = 256;

/** Deterministic PRNG (mulberry32) so the room looks the same on every visit. */
function seeded(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  try {
    const el = document.createElement('canvas');
    el.width = width;
    el.height = height;
    const ctx = el.getContext('2d');
    return ctx ? [el, ctx] : null;
  } catch {
    return null;
  }
}

function toUrl(el: HTMLCanvasElement): string | null {
  try {
    return el.toDataURL('image/png');
  } catch {
    return null;
  }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (e0: number, e1: number, x: number) => {
  const n = clamp01((x - e0) / (e1 - e0));
  return n * n * (3 - 2 * n);
};

/** Wraps a draw at the nine offsets so a tile repeats without seams. */
function tiled(size: number, draw: (dx: number, dy: number) => void): void {
  for (const dy of [-size, 0, size]) {
    for (const dx of [-size, 0, size]) draw(dx, dy);
  }
}

/** Tileable value noise on a 4×4 grid, bilinear inside each cell. */
function sampleGrid(grid: number[], size: number, x: number, y: number): number {
  const fx = (x / TILE) * size;
  const fy = (y / TILE) * size;
  const x0 = Math.floor(fx) % size;
  const y0 = Math.floor(fy) % size;
  const x1 = (x0 + 1) % size;
  const y1 = (y0 + 1) % size;
  const tx = fx - Math.floor(fx);
  const ty = fy - Math.floor(fy);
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = grid[y0 * size + x0];
  const b = grid[y0 * size + x1];
  const c = grid[y1 * size + x0];
  const d = grid[y1 * size + x1];
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Soft-light paper fibre: fine grain with a little slow clouding. */
function buildGrain(): string | null {
  const made = makeCanvas(TILE, TILE);
  if (!made) return null;
  const [el, ctx] = made;
  const img = ctx.createImageData(TILE, TILE);
  const rand = seeded(1);
  const clouds = seeded(4);
  const cells = Array.from({ length: 64 }, () => clouds());
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const i = (y * TILE + x) * 4;
      const fine = rand() * 0.45 + rand() * 0.35 + rand() * 0.2;
      const slow = cells[(y >> 5) * 8 + (x >> 5)];
      const v = Math.max(0, Math.min(255, 128 + (fine - 0.5) * 96 + (slow - 0.5) * 22));
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toUrl(el);
}

/**
 * Washi paper laid over the sheet in multiply: warm pulp tone, soft mottling,
 * a few darker fibres and specks. The tile is fully opaque so the paper owns
 * the room's final colour; the CSS layer controls how strongly it applies.
 */
function buildFiber(): string | null {
  const made = makeCanvas(TILE, TILE);
  if (!made) return null;
  const [el, ctx] = made;
  const img = ctx.createImageData(TILE, TILE);
  const rand = seeded(13);
  const cloud = seeded(17);
  const broad = Array.from({ length: 16 }, () => cloud());
  const mid = Array.from({ length: 64 }, () => cloud());
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const i = (y * TILE + x) * 4;
      const a = sampleGrid(broad, 4, x, y);
      const b = sampleGrid(mid, 8, x, y);
      const fine = rand() - 0.5;
      const k = 1 + 0.05 * (a - 0.5) + 0.05 * (b - 0.5) + 0.06 * fine;
      // Warm, slightly dimmed pulp so the room settles into a dusk tone.
      img.data[i] = Math.max(0, Math.min(255, 212 * k));
      img.data[i + 1] = Math.max(0, Math.min(255, 204 * k));
      img.data[i + 2] = Math.max(0, Math.min(255, 188 * k));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.lineCap = 'round';
  for (let n = 0; n < 30; n += 1) {
    let x = rand() * TILE;
    let y = rand() * TILE;
    let angle = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * 0.05;
    const steps = 6 + Math.floor(rand() * 14);
    const pts: [number, number][] = [[x, y]];
    for (let s = 0; s < steps; s += 1) {
      angle += bend + (rand() - 0.5) * 0.08;
      x += 3 * Math.cos(angle);
      y += 3 * Math.sin(angle);
      pts.push([x, y]);
    }
    const shade = 0.8 + rand() * 0.14;
    ctx.strokeStyle = `rgba(${Math.round(255 * shade)},${Math.round(248 * shade)},${Math.round(236 * shade)},${(0.22 + rand() * 0.3).toFixed(3)})`;
    ctx.lineWidth = 0.6 + rand() * 0.9;
    tiled(TILE, (dx, dy) => {
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx ? ctx.lineTo(px + dx, py + dy) : ctx.moveTo(px + dx, py + dy)));
      ctx.stroke();
    });
  }
  for (let n = 0; n < 70; n += 1) {
    const x = rand() * TILE;
    const y = rand() * TILE;
    const radius = 0.35 + rand() * 0.9;
    const shade = 0.62 + rand() * 0.25;
    ctx.fillStyle = `rgba(${Math.round(255 * shade)},${Math.round(244 * shade)},${Math.round(226 * shade)},${(0.3 + rand() * 0.4).toFixed(3)})`;
    tiled(TILE, (dx, dy) => {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, radius, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  return toUrl(el);
}

/** Ink mask: soft cloud noise that turns the ink slightly dry in patches. */
function buildInkMask(): string | null {
  const made = makeCanvas(TILE, TILE);
  if (!made) return null;
  const [el, ctx] = made;
  const img = ctx.createImageData(TILE, TILE);
  const rand = seeded(21);
  const low = Array.from({ length: 64 }, () => rand());
  const mid = Array.from({ length: 256 }, () => rand());
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const i = (y * TILE + x) * 4;
      const a = low[(y >> 5) * 8 + (x >> 5)];
      const b = mid[(y >> 4) * 16 + (x >> 4)];
      const v = Math.round(255 * clamp01(0.72 + 0.16 * a + 0.09 * b + 0.03 * (rand() - 0.5)));
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toUrl(el);
}

const cache = new Map<string, string | null>();

function memo(key: string, build: () => string | null): string | null {
  if (cache.has(key)) return cache.get(key) ?? null;
  let url: string | null = null;
  try {
    url = build();
  } catch {
    url = null;
  }
  cache.set(key, url);
  return url;
}

export interface RoomTextures {
  grain: string | null;
  fiber: string | null;
  ink: string | null;
}

let textures: RoomTextures | null = null;

/** The three textures shared by every paper. Each value is `url("data:…")` or null. */
export function roomTextures(): RoomTextures {
  if (textures) return textures;
  const wrap = (url: string | null) => (url ? `url("${url}")` : null);
  textures = {
    grain: wrap(memo('grain', buildGrain)),
    fiber: wrap(memo('fiber', buildFiber)),
    ink: wrap(memo('ink', buildInkMask)),
  };
  return textures;
}

/**
 * Lamp beam: a soft cone rising from the steel guide. The canvas is 2·lr wide
 * and lr tall; the apex sits bottom-centre and the sprite is stretched onto the
 * beam element. The body follows the lamp's warmth and intensity; the cone's
 * opening angle follows the halo setting, and its edge softens with distance
 * from the apex.
 */
export function beamImage(background: string, dark: boolean, warmth: number, intensity: number, halo: number): string | null {
  const key = `beam:${background}:${dark}:${warmth}:${intensity}:${halo}`;
  return memo(key, () => {
    const lr = Math.round(320 + 3 * halo);
    const w = Math.round(2 * lr);
    const h = lr;
    const made = makeCanvas(w, h);
    if (!made) return null;
    const [el, ctx] = made;
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const hex = background.replace('#', '');
    const paperRgb: [number, number, number] = [0, 2, 4].map((o) => parseInt(hex.slice(o, o + 2), 16)) as [number, number, number];
    type Triple = [number, number, number];
    const mix = (a: Triple, b: Triple, k: number): Triple => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    const p = warmth / 100;
    const neutral: Triple = [1.03, 1, 0.96];
    const amber: Triple = [1.06, 0.98, 0.84];
    const tint =
      p < 0.5 ? mix([0.94, 0.98, 1.05], neutral, 2 * p) : p <= 1 ? mix(neutral, amber, (p - 0.5) * 2) : mix(amber, [1.1, 0.93, 0.7], Math.min(1, (p - 1) / 0.4));
    const c255 = (v: number) => Math.min(255, 255 * v * 0.98);
    const lamp: Triple = [c255(tint[0]), c255(tint[1]), c255(tint[2])];
    const outer: Triple = dark
      ? mix(paperRgb, lamp, 0.2)
      : [Math.min(255, paperRgb[0] * tint[0]), Math.min(255, paperRgb[1] * tint[1]), Math.min(255, paperRgb[2] * tint[2])];
    const core: Triple = dark
      ? mix(paperRgb, lamp, 0.3)
      : [Math.min(255, outer[0] + (lamp[0] - outer[0]) * 0.5 + 6), Math.min(255, outer[1] + (lamp[1] - outer[1]) * 0.5 + 6), Math.min(255, outer[2] + (lamp[2] - outer[2]) * 0.5 + 6)];
    const DEG = Math.PI / 180;
    const gain = 0.5 + (intensity / 100) * 0.5;
    const opening = halo * DEG;
    const cx = w / 2;
    const grain = seeded(5);
    for (let y = 0; y < h; y += 1) {
      const up = h - y - 0.5;
      for (let x = 0; x < w; x += 1) {
        const dx = x + 0.5 - cx;
        const r = Math.sqrt(dx * dx + up * up) / lr;
        if (r >= 1) continue;
        // The cone widens with distance: a near-hard edge at the apex, a soft shoulder far out.
        const softness = (3 + 11 * r) * DEG;
        const edge = 1 - smooth(opening - softness, opening + softness, Math.atan2(Math.abs(dx), up));
        if (edge <= 0) continue;
        const body = edge * (0.56 + 0.44 / (1 + (3 * r) ** 2)) * (1 - smooth(0.52, 1, r)) * smooth(0, 0.035, r) * gain;
        const hot = smooth(0, 0.22, r) * (1 - smooth(0.05, 0.42, r));
        const i = (y * w + x) * 4;
        const jitter = (grain() - 0.5) * 2.2;
        data[i] = outer[0] + (core[0] - outer[0]) * hot + jitter;
        data[i + 1] = outer[1] + (core[1] - outer[1]) * hot + jitter;
        data[i + 2] = outer[2] + (core[2] - outer[2]) * hot + jitter;
        data[i + 3] = Math.max(0, Math.min(255, 255 * body + (grain() - 0.5) * 2.4));
      }
    }
    ctx.putImageData(img, 0, 0);
    const url = toUrl(el);
    return url ? `url("${url}")` : null;
  });
}
