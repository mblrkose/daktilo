import { describe, expect, it } from 'vitest';
import { countWords } from './wordcount';
import { addWords, dayKey, sanitizeStats, shiftDay, streakEndingOn, streaks, wordMilestoneBetween } from './stats';
import { MilestoneTracker, type MilestoneId } from './milestones';
import { isBlockedKey } from './forwardOnly';
import { inkColor, lampTint, roomColor } from './colors';
import { PAPERS } from '../settings/defaults';

describe('countWords', () => {
  it('counts runs of non-whitespace', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   \n\t ')).toBe(0);
    expect(countWords('merhaba')).toBe(1);
    expect(countWords('  merhaba   dünya\n\nüçüncü  ')).toBe(3);
    expect(countWords('bir-iki üç, dört.')).toBe(3);
  });
});

describe('stats helpers', () => {
  it('adds words immutably and records the day once', () => {
    const a = addWords({ totalWords: 0, days: [] }, '2026-12-24', 5);
    const b = addWords(a, '2026-12-24', 3);
    expect(a).toEqual({ totalWords: 5, days: ['2026-12-24'] });
    expect(b).toEqual({ totalWords: 8, days: ['2026-12-24'] });
    expect(addWords(b, '2026-12-25', 0)).toBe(b);
  });

  it('shifts days across month and year boundaries', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2024-03-01', -1)).toBe('2024-02-29');
  });

  it('computes current and longest streaks', () => {
    const now = new Date(2026, 11, 24, 10, 0).getTime();
    const days = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'];
    expect(streaks(days, now)).toEqual({ current: 4, longest: 4 });
    expect(streaks([...days, '2026-12-24'], now)).toEqual({ current: 5, longest: 5 });
    expect(streaks(['2026-12-24'], now)).toEqual({ current: 1, longest: 1 });
    expect(streaks(['2026-12-22'], now)).toEqual({ current: 0, longest: 1 });
    expect(streakEndingOn(['2026-12-24', '2026-12-23', '2026-12-25'], '2026-12-24')).toBe(2);
  });

  it('finds the highest word milestone crossed', () => {
    expect(wordMilestoneBetween(0, 99)).toBeNull();
    expect(wordMilestoneBetween(99, 100)).toBe('w100');
    expect(wordMilestoneBetween(100, 500)).toBe('w272');
    expect(wordMilestoneBetween(0, 100000)).toBe('w50000');
    expect(wordMilestoneBetween(500, 400)).toBeNull();
  });

  it('sanitises stats', () => {
    expect(sanitizeStats('x')).toEqual({ totalWords: 0, days: [] });
    expect(sanitizeStats({ totalWords: 12.9, days: ['2026-12-24', 'bozuk', '2026-12-24', 5] })).toEqual({
      totalWords: 12,
      days: ['2026-12-24'],
    });
  });

  it('dayKey uses the local calendar day', () => {
    expect(dayKey(new Date(2026, 0, 2, 23, 59).getTime())).toBe('2026-01-02');
  });
});

describe('MilestoneTracker', () => {
  function setup(start = 0, nowRef = { t: new Date(2026, 11, 24, 14, 0).getTime() }) {
    const shown: MilestoneId[] = [];
    let stats = { totalWords: start, days: [] as string[] };
    const tracker = new MilestoneTracker({
      stats,
      seen: [],
      now: () => nowRef.t,
      onMilestone: (id) => shown.push(id),
      onStats: (s) => (stats = s),
    });
    return { tracker, shown, nowRef, getStats: () => stats };
  }

  it('announces a word milestone exactly once', () => {
    const { tracker, shown } = setup(95);
    tracker.typed(3, { erase: false, forwardOnly: false });
    expect(shown).toEqual([]);
    tracker.typed(2, { erase: false, forwardOnly: false });
    expect(shown).toEqual(['w100']);
    const again = new MilestoneTracker({
      stats: { totalWords: 50, days: [] },
      seen: ['w100'],
      now: () => Date.now(),
      onMilestone: (id) => shown.push(id),
      onStats: () => undefined,
    });
    again.typed(60, { erase: false, forwardOnly: false });
    expect(shown.filter((x) => x === 'w100')).toHaveLength(1);
  });

  it('counts forward-only words only while nothing is erased', () => {
    const { tracker, shown } = setup();
    for (let i = 0; i < 299; i += 1) tracker.typed(1, { erase: false, forwardOnly: true });
    expect(shown).not.toContain('forward');
    tracker.typed(1, { erase: false, forwardOnly: true });
    expect(shown).toContain('forward');
    const second = setup();
    for (let i = 0; i < 200; i += 1) second.tracker.typed(1, { erase: false, forwardOnly: true });
    second.tracker.typed(-1, { erase: true, forwardOnly: false });
    for (let i = 0; i < 200; i += 1) second.tracker.typed(1, { erase: false, forwardOnly: true });
    expect(second.shown).not.toContain('forward');
  });

  it('announces flow after twenty minutes of steady writing', () => {
    const { tracker, shown, nowRef } = setup();
    for (let i = 0; i < 9; i += 1) {
      tracker.typed(1, { erase: false, forwardOnly: false });
      nowRef.t += 60 * 1000;
    }
    // A 3-minute pause restarts the flow window.
    nowRef.t += 3 * 60 * 1000;
    for (let i = 0; i < 20; i += 1) {
      tracker.typed(1, { erase: false, forwardOnly: false });
      nowRef.t += 60 * 1000;
    }
    expect(shown).not.toContain('flow');
    tracker.typed(1, { erase: false, forwardOnly: false });
    expect(shown).toContain('flow');
  });

  it('recognises night and early writers after fifty words', () => {
    const night = setup();
    night.nowRef.t = new Date(2026, 11, 24, 2, 0).getTime();
    night.tracker.typed(49, { erase: false, forwardOnly: false });
    expect(night.shown).not.toContain('night');
    night.tracker.typed(1, { erase: false, forwardOnly: false });
    expect(night.shown).toContain('night');

    const early = setup();
    early.nowRef.t = new Date(2026, 11, 24, 6, 59).getTime();
    early.tracker.typed(50, { erase: false, forwardOnly: false });
    expect(early.shown).toContain('early');
  });

  it('announces a streak on a new day and updates stats', () => {
    const nowRef = { t: new Date(2026, 11, 24, 14, 0).getTime() };
    const shown: MilestoneId[] = [];
    const tracker = new MilestoneTracker({
      stats: { totalWords: 10, days: ['2026-12-23'] },
      seen: [],
      now: () => nowRef.t,
      onMilestone: (id) => shown.push(id),
      onStats: () => undefined,
    });
    tracker.typed(1, { erase: false, forwardOnly: false });
    expect(shown).toContain('streak2');
    expect(shown).not.toContain('night');
  });
});

describe('forward-only keys', () => {
  it('blocks arrows, delete keys and dangerous shortcuts', () => {
    expect(isBlockedKey('Backspace', false)).toBe(true);
    expect(isBlockedKey('ArrowLeft', false)).toBe(true);
    expect(isBlockedKey('z', true)).toBe(true);
    expect(isBlockedKey('X', true)).toBe(true);
    expect(isBlockedKey('a', true)).toBe(true);
    expect(isBlockedKey('a', false)).toBe(false);
    expect(isBlockedKey('Enter', true)).toBe(false);
    expect(isBlockedKey('c', true)).toBe(false);
  });
});

describe('colors', () => {
  it('produces valid css colours and light/dark inks', () => {
    for (const paper of Object.values(PAPERS)) {
      expect(roomColor(paper)).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    }
    expect(inkColor(PAPERS.velin, 'black')).toBe(PAPERS.velin.ink);
    expect(inkColor(PAPERS.velin, 'blue')).toBe('#3B4A86');
    expect(inkColor(PAPERS.nuit, 'blue')).toBe('#AEB9E6');
    expect(inkColor(PAPERS.nuit, 'black')).toBe(PAPERS.nuit.ink);
  });

  it('shifts the lamp from cool to warm', () => {
    const cool = lampTint(0).core.split(',').map(Number);
    const warm = lampTint(140).core.split(',').map(Number);
    expect(cool[2]).toBeGreaterThan(warm[2]);
    expect(warm[0]).toBeGreaterThan(cool[0]);
  });
});
