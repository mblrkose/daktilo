import { sanitizeSettings, type Settings } from '../settings/defaults';
import { sanitizeStats, type Stats } from './stats';

export const MAGIC = '#!daktilo v1';
export const META_PREFIX = '#meta ';
export const BODY_MARKER = '#yazı';

export interface FileMeta {
  title: string;
  savedAt: string;
  lang?: string;
  stats?: Stats;
}

export interface DaktiloDocument {
  text: string;
  settings: Settings;
  meta: FileMeta;
}

export type DecodeResult =
  | { kind: 'daktilo'; doc: DaktiloDocument }
  | { kind: 'plain'; text: string }
  | { kind: 'error'; error: 'corrupt-meta' | 'unsupported-version' };

/**
 * The body marker is `#yazı`. Editors that save as a legacy single-byte
 * encoding can mangle the `ı`, so any `#yaz…` / `#body` variant is accepted.
 */
export function isBodyMarker(line: string): boolean {
  return line === BODY_MARKER || /^#(yaz|body)/i.test(line.trim());
}

/** Strips a UTF-8 BOM and normalises line endings to `\n`. */
export function normalizeSource(source: string): string {
  return source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

/** First non-empty line, trimmed, at most 70 characters. */
export function titleFromText(text: string): string {
  const line = text.split('\n').find((l) => l.trim().length > 0)?.trim() ?? '';
  return line.length > 70 ? `${line.slice(0, 68)}…` : line;
}

/** `daktilo-YYYY-MM-DD.txt` using the local date. */
export function exportFilename(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `daktilo-${y}-${m}-${d}.txt`;
}

/**
 * Serialises a document to the single-file text format:
 *
 *   #!daktilo v1
 *   #meta {"title":…,"savedAt":…,"settings":{…},"stats":{…}}
 *   #yazı
 *   <the text, byte for byte>
 */
export function encodeDaktilo(doc: DaktiloDocument): string {
  const meta = {
    title: doc.meta.title,
    savedAt: doc.meta.savedAt,
    ...(doc.meta.lang ? { lang: doc.meta.lang } : {}),
    settings: doc.settings,
    ...(doc.meta.stats ? { stats: doc.meta.stats } : {}),
  };
  const header = `${MAGIC}\n${META_PREFIX}${JSON.stringify(meta)}\n${BODY_MARKER}\n`;
  return header + doc.text;
}

/**
 * Reads a dropped/imported file. A file whose first line is the magic line is
 * ours; anything else is plain text. Our format with a broken structure is an
 * explicit error so the caller never silently replaces the page with garbage.
 */
export function decodeDaktilo(source: string): DecodeResult {
  const normalised = normalizeSource(source);
  const firstBreak = normalised.indexOf('\n');
  const firstLine = (firstBreak === -1 ? normalised : normalised.slice(0, firstBreak)).trim();

  if (!firstLine.startsWith('#!daktilo')) {
    return { kind: 'plain', text: normalised };
  }
  if (firstLine !== MAGIC) {
    return { kind: 'error', error: 'unsupported-version' };
  }

  const rest = firstBreak === -1 ? '' : normalised.slice(firstBreak + 1);
  const secondBreak = rest.indexOf('\n');
  const metaLine = secondBreak === -1 ? rest : rest.slice(0, secondBreak);
  const afterMeta = secondBreak === -1 ? '' : rest.slice(secondBreak + 1);
  const thirdBreak = afterMeta.indexOf('\n');
  const bodyLine = thirdBreak === -1 ? afterMeta : afterMeta.slice(0, thirdBreak);

  if (!metaLine.startsWith(META_PREFIX) || !isBodyMarker(bodyLine)) {
    return { kind: 'error', error: 'corrupt-meta' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(metaLine.slice(META_PREFIX.length));
  } catch {
    return { kind: 'error', error: 'corrupt-meta' };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { kind: 'error', error: 'corrupt-meta' };
  }
  const rawMeta = parsed as Record<string, unknown>;
  const text = thirdBreak === -1 ? '' : afterMeta.slice(thirdBreak + 1);
  const settings = sanitizeSettings(rawMeta.settings);

  const meta: FileMeta = {
    title: typeof rawMeta.title === 'string' ? rawMeta.title : titleFromText(text),
    savedAt: typeof rawMeta.savedAt === 'string' ? rawMeta.savedAt : '',
    lang: typeof rawMeta.lang === 'string' ? rawMeta.lang : undefined,
    stats: typeof rawMeta.stats === 'object' && rawMeta.stats !== null ? sanitizeStats(rawMeta.stats) : undefined,
  };

  return { kind: 'daktilo', doc: { text, settings, meta } };
}
