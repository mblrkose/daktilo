import { describe, expect, it } from 'vitest';
import {
  BODY_MARKER,
  MAGIC,
  META_PREFIX,
  decodeDaktilo,
  encodeDaktilo,
  exportFilename,
  normalizeSource,
  titleFromText,
  type DaktiloDocument,
} from './fileFormat';
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from '../settings/defaults';

function doc(text: string, settings: Partial<Settings> = {}, stats?: { totalWords: number; days: string[] }): DaktiloDocument {
  return {
    text,
    settings: { ...DEFAULT_SETTINGS, ...settings },
    meta: { title: titleFromText(text), savedAt: '2026-12-24T14:00:00.000Z', stats },
  };
}

describe('sanitizeSettings', () => {
  it('returns defaults for anything that is not an object', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('nope')).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings([1, 2])).toEqual(DEFAULT_SETTINGS);
  });

  it('drops unknown keys and unknown enum values', () => {
    const out = sanitizeSettings({
      paper: 'chrome',
      font: 'elite',
      ink: 'green',
      ornament: 'tulip',
      ambience: 'space',
      size: 17,
      warmth: 999,
      volume: -5,
      halo: 'x',
      curved: 'yes',
      noBackspace: true,
      evil: '<script>',
    });
    expect(out.curved).toBe(false);
    expect(out.size).toBe(DEFAULT_SETTINGS.size);
    expect(out.paper).toBe(DEFAULT_SETTINGS.paper);
    expect(out.ink).toBe(DEFAULT_SETTINGS.ink);
    expect(out.ambience).toBe(DEFAULT_SETTINGS.ambience);
    expect(out.warmth).toBe(140);
    expect(out.volume).toBe(0);
    expect(out.halo).toBe(DEFAULT_SETTINGS.halo);
    expect(out.noBackspace).toBe(true);
    expect(out.font).toBe('elite');
    expect(out.ornament).toBe('tulip');
    expect(out.size).toBe(18);
    expect(Object.keys(out).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
  });
});

describe('titleFromText', () => {
  it('uses the first non-empty line, trimmed and capped', () => {
    expect(titleFromText('\n\n   Merhaba dünya  \nikinci')).toBe('Merhaba dünya');
    const long = 'a'.repeat(90);
    expect(titleFromText(long)).toBe('a'.repeat(68) + '…');
    expect(titleFromText('   ')).toBe('');
  });
});

describe('exportFilename', () => {
  it('uses local date and a neutral name', () => {
    expect(exportFilename(new Date(2026, 0, 5))).toBe('daktilo-2026-01-05.txt');
  });
});

describe('encode / decode round trip', () => {
  const texts = [
    'Merhaba dünya. Çğışöü İıĞŞÖÜ.',
    'İlk satır\n\n#meta bozuk gibi görünen satır\n#yazı\n#!daktilo v1\nson satır\n',
    '\n\nBaştaki boş satırlar korunur\n',
    '  boşluklarla başlar, boşluklarla biter   \n\n\n',
    '',
    '   ',
    'tek',
    '\n',
    'satır sonu yok',
  ];

  for (const text of texts) {
    it(`round-trips ${JSON.stringify(text.slice(0, 32))}`, () => {
      const original = doc(text, { paper: 'nuit', font: 'cutive', ink: 'red', ornament: 'star', curved: true, noBackspace: true }, { totalWords: 42, days: ['2026-12-24'] });
      const encoded = encodeDaktilo(original);
      const result = decodeDaktilo(encoded);
      expect(result.kind).toBe('daktilo');
      if (result.kind !== 'daktilo') return;
      expect(result.doc.text).toBe(text);
      expect(result.doc.settings).toEqual(original.settings);
      expect(result.doc.meta.title).toBe(original.meta.title);
      expect(result.doc.meta.savedAt).toBe('2026-12-24T14:00:00.000Z');
      expect(result.doc.meta.stats).toEqual({ totalWords: 42, days: ['2026-12-24'] });
    });
  }

  it('starts with the magic line, the meta line and the body marker', () => {
    const encoded = encodeDaktilo(doc('merhaba'));
    const lines = encoded.split('\n');
    expect(lines[0]).toBe(MAGIC);
    expect(lines[1].startsWith(META_PREFIX)).toBe(true);
    expect(lines[2]).toBe(BODY_MARKER);
    expect(lines[3]).toBe('merhaba');
  });

  it('survives CRLF, a BOM and a trimmed first line', () => {
    const encoded = encodeDaktilo(doc('bir\niki'));
    const withBomAndCrlf = '\uFEFF  ' + encoded.replace(/\n/g, '\r\n');
    const result = decodeDaktilo(withBomAndCrlf);
    expect(result.kind).toBe('daktilo');
    if (result.kind !== 'daktilo') return;
    expect(result.doc.text).toBe('bir\niki');
  });
});

describe('plain text and errors', () => {
  it('treats ordinary text as plain', () => {
    const result = decodeDaktilo('Sevgili günlük,\r\nbugün #!daktilo değil.');
    expect(result).toEqual({ kind: 'plain', text: 'Sevgili günlük,\nbugün #!daktilo değil.' });
  });

  it('does not treat a later magic line as a header', () => {
    const result = decodeDaktilo('başlık\n#!daktilo v1\n#meta {}\n#yazı\nx');
    expect(result.kind).toBe('plain');
  });

  it('rejects a newer version', () => {
    expect(decodeDaktilo('#!daktilo v2\n#meta {}\n#yazı\nyazı')).toEqual({ kind: 'error', error: 'unsupported-version' });
  });

  it('rejects broken metadata without throwing', () => {
    expect(decodeDaktilo(`${MAGIC}\n${META_PREFIX}{bozuk\n${BODY_MARKER}\nyazı`)).toEqual({ kind: 'error', error: 'corrupt-meta' });
    expect(decodeDaktilo(`${MAGIC}\n${META_PREFIX}null\n${BODY_MARKER}\nyazı`)).toEqual({ kind: 'error', error: 'corrupt-meta' });
    expect(decodeDaktilo(`${MAGIC}\n${META_PREFIX}[1]\n${BODY_MARKER}\nyazı`)).toEqual({ kind: 'error', error: 'corrupt-meta' });
    expect(decodeDaktilo(`${MAGIC}\n${META_PREFIX}{}\nboş`)).toEqual({ kind: 'error', error: 'corrupt-meta' });
    expect(decodeDaktilo(`${MAGIC}\nsadece sihir`)).toEqual({ kind: 'error', error: 'corrupt-meta' });
    expect(decodeDaktilo(`${MAGIC}`)).toEqual({ kind: 'error', error: 'corrupt-meta' });
  });

  it('fills in missing settings with defaults and accepts an empty body', () => {
    const result = decodeDaktilo(`${MAGIC}\n${META_PREFIX}{"settings":{"paper":"bond"}}\n${BODY_MARKER}\n`);
    expect(result.kind).toBe('daktilo');
    if (result.kind !== 'daktilo') return;
    expect(result.doc.text).toBe('');
    expect(result.doc.settings).toEqual({ ...DEFAULT_SETTINGS, paper: 'bond' });
    expect(result.doc.meta.stats).toBeUndefined();
  });

  it('normalises line endings only', () => {
    expect(normalizeSource('\uFEFFa\r\nb\rc')).toBe('a\nb\nc');
  });

  it('accepts a mangled body marker from legacy editors', () => {
    const a = decodeDaktilo(`${MAGIC}\n${META_PREFIX}{"settings":{}}\n#yazi\nmetin`);
    const b = decodeDaktilo(`${MAGIC}\n${META_PREFIX}{"settings":{}}\n#body\nmetin`);
    expect(a.kind === 'daktilo' && a.doc.text).toBe('metin');
    expect(b.kind === 'daktilo' && b.doc.text).toBe('metin');
  });
});
