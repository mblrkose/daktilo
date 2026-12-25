import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { FONTS, PAPERS, lineHeightFor, type Settings } from '../settings/defaults';
import { inkColor, roomColor, roomColorCurved } from '../lib/colors';
import { countWords } from '../lib/wordcount';
import { isBlockedKey } from '../lib/forwardOnly';
import type { SoundEngine } from '../audio/engine';
import type { Lang, Strings } from '../i18n';
import { BurnOverlay } from './BurnOverlay';
import { beamImage, roomTextures } from './textures';

export interface EditorChange {
  text: string;
  words: number;
  delta: number;
  erase: boolean;
  forwardOnly: boolean;
}

export interface EditorHandle {
  getText(): string;
  setText(text: string): void;
  focus(): void;
}

interface EditorProps {
  settings: Settings;
  lang: Lang;
  t: Strings;
  engine: SoundEngine;
  words: number;
  initialText: string;
  /** Bumped by the parent after replacing the text from outside (import, burn). */
  revision: number;
  onChange: (change: EditorChange) => void;
  onBurned: () => void;
  /** True for ~2.5 s after the last keystroke; chrome fades while typing. */
  onTypingChange?: (typing: boolean) => void;
}

interface ColumnMetrics {
  charW: number;
  cols: number;
  colLeft: number;
  colWidth: number;
}

interface CaretPos {
  x: number;
  y: number;
  row: number;
  col: number;
}

interface SpringAxis {
  x: number;
  v: number;
  t: number;
}

interface SpringState {
  y: SpringAxis;
  lx: SpringAxis;
}

const ZERO_WIDTH = '\u200B';
const MAX_COLUMNS = 64;
const MIN_COLUMNS = 20;
const SIDE_MARGIN = 48;
const CURL_BANDS = 12;
const TYPING_LINGER_MS = 2500;
const STRIKE_MS = 150;
const SPRING_STIFF_LINE = 60;
const SPRING_STIFF_OTHER = 24;
const SPRING_STIFF_CARRIAGE = 34;
const RAIL_OFFSET = 24;
const STAGE_LIFT = 40;
/** The sheet never collapses below the height of a few lines, so the page keeps its body. */
const MIN_SHEET_LINES = 5;

const EMPTY_METRICS: ColumnMetrics = { charW: 10.8, cols: MAX_COLUMNS, colLeft: 0, colWidth: 691 };
const EMPTY_POS: CaretPos = { x: 0, y: 0, row: 0, col: 0 };

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Under-damped spring step for one axis; returns true while still moving. */
function stepSpring(axis: SpringAxis, stiffness: number, dt: number): boolean {
  const n = axis.x - axis.t;
  const decay = Math.exp(-stiffness * dt);
  const impulse = (axis.v + stiffness * n) * dt;
  axis.x = axis.t + (n + impulse) * decay;
  axis.v = (axis.v - impulse * stiffness) * decay;
  return Math.abs(axis.x - axis.t) > 0.05 || Math.abs(axis.v) > 0.5;
}

/** The rail sits at 64% of the viewport (78% when a keyboard shrinks it). */
function railY(): number {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  const top = vv ? vv.offsetTop : 0;
  const tall = h < 0.8 * window.innerHeight;
  return Math.round(top + h * (tall ? 0.78 : 0.64));
}

/**
 * The writing surface: a dim room, a sheet, a rail with a carriage, and a
 * beam of light that follows the caret. A real textarea (native input, IME,
 * paste, selection) sits in the stage; an invisible mirror measures where the
 * caret is so the sheet can roll like paper in a typewriter. Everything that
 * moves on every keystroke is written straight to the DOM from rAF handlers.
 */
export const Editor = forwardRef<EditorHandle, EditorProps>(function Editor(props, ref) {
  const { settings, lang, t, engine, words, initialText, revision, onChange, onBurned, onTypingChange } = props;

  const paper = PAPERS[settings.paper];
  const font = FONTS[settings.font];
  const ink = inkColor(paper, settings.ink);
  const lineH = lineHeightFor(settings.size);
  const halo = Math.round(320 + 3 * settings.halo);
  const textures = useMemo(() => roomTextures(), []);
  const beam = useMemo(
    () => beamImage(paper.background, paper.dark, settings.warmth, settings.intensity, settings.halo),
    [paper.background, paper.dark, settings.warmth, settings.intensity, settings.halo],
  );

  // ——— DOM refs ———
  const roomRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const gaugeRef = useRef<HTMLSpanElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const carriageRef = useRef<HTMLDivElement>(null);
  const ledRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bandRefs = useRef<(HTMLDivElement | null)[]>([]);
  const curlTextRefs = useRef<(HTMLDivElement | null)[]>([]);

  // ——— Mutable hot-path values (never trigger renders) ———
  const metricsRef = useRef<ColumnMetrics>(EMPTY_METRICS);
  const posRef = useRef<CaretPos>(EMPTY_POS);
  const springRef = useRef<SpringState>({ y: { x: 0, v: 0, t: 0 }, lx: { x: 0, v: 0, t: 0 } });
  const readOffsetRef = useRef(0);
  const springRafRef = useRef(0);
  const lastFrameRef = useRef(0);
  const snapNextRef = useRef(true);
  const lineHRef = useRef(lineH);
  lineHRef.current = lineH;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const feedBaseRef = useRef<number | null>(null);
  const sentinelRef = useRef<HTMLSpanElement | null>(null);
  const typingTimerRef = useRef(0);
  const prevWordsRef = useRef(words);
  const prevColsRef = useRef<number>(MAX_COLUMNS);
  const inputTypeRef = useRef('');
  const touchRef = useRef<number | null>(null);
  const onTypingRef = useRef(onTypingChange);
  onTypingRef.current = onTypingChange;

  const groundY = useCallback(() => railY() - Math.round(0.72 * lineHRef.current) - 44, []);

  // ——— Geometry: measure ten zeroes to find the character cell ———
  const measureGeometry = useCallback(() => {
    const gauge = gaugeRef.current;
    const ta = textareaRef.current;
    const mirror = mirrorRef.current;
    const column = columnRef.current;
    const room = roomRef.current;
    if (!gauge || !ta) return;
    const charW = gauge.getBoundingClientRect().width / 10 || 10.8;
    const cols = Math.max(MIN_COLUMNS, Math.floor(Math.min(window.innerWidth - SIDE_MARGIN, MAX_COLUMNS * charW) / charW));
    const colWidth = cols * charW;
    const colLeft = Math.round((window.innerWidth - colWidth) / 2);
    metricsRef.current = { charW, cols, colLeft, colWidth };
    ta.style.width = `${colWidth}px`;
    if (mirror) mirror.style.width = `${colWidth}px`;
    if (column) column.style.left = `${colLeft}px`;
    room?.style.setProperty('--col-left', `${colLeft}px`);
  }, []);

  // ——— Measure: caret position through the invisible mirror ———
  const measure = useCallback((): CaretPos => {
    const ta = textareaRef.current;
    const mirror = mirrorRef.current;
    const room = roomRef.current;
    if (!ta || !mirror) return posRef.current;
    let sentinel = sentinelRef.current;
    if (!sentinel) {
      sentinel = document.createElement('span');
      sentinel.textContent = ZERO_WIDTH;
      sentinelRef.current = sentinel;
    }
    const value = ta.value;
    const index = ta.selectionDirection === 'backward' ? ta.selectionStart : ta.selectionEnd;
    mirror.textContent = '';
    mirror.append(document.createTextNode(value.slice(0, index)), sentinel, document.createTextNode(value.slice(index)));
    const x = sentinel.offsetLeft;
    const y = sentinel.offsetTop;
    const lineH = lineHRef.current;
    // The sheet is at least five lines tall so the page keeps its body even on an empty room.
    ta.style.height = `${Math.max(MIN_SHEET_LINES * lineH, mirror.offsetHeight)}px`;
    const caretAtEnd = ta.selectionStart === ta.selectionEnd && value.slice(ta.selectionEnd).trim() === '';
    if (room) room.dataset.caret = caretAtEnd ? 'end' : 'mid';
    const pos: CaretPos = { x, y, row: Math.round(y / lineH), col: Math.round(x / metricsRef.current.charW) };
    posRef.current = pos;
    return pos;
  }, []);

  // ——— Apply: push the spring state to the DOM ———
  const apply = useCallback(() => {
    const spring = springRef.current;
    const m = metricsRef.current;
    const room = roomRef.current;
    if (columnRef.current) columnRef.current.style.transform = `translate(0, ${spring.y.x.toFixed(2)}px)`;
    const rail = railY();
    const lx = spring.lx.x + m.charW / 2;
    if (railRef.current) railRef.current.style.transform = `translate3d(0, ${rail}px, 0)`;
    room?.style.setProperty('--rail-y', `${rail}px`);
    if (carriageRef.current) carriageRef.current.style.transform = `translate3d(${lx.toFixed(2)}px, ${rail}px, 0)`;
    if (guideRef.current) guideRef.current.style.transform = `translate3d(${lx.toFixed(2)}px, ${rail}px, 0)`;
    if (beamRef.current) {
      const r = -10 * Math.max(-1, Math.min(1, (lx - (m.colLeft + m.colWidth / 2)) / Math.max(1, m.colWidth / 2)));
      beamRef.current.style.transform = `translate(${lx.toFixed(2)}px, ${rail - RAIL_OFFSET}px) rotate(${r.toFixed(2)}deg)`;
    }
    if (stageRef.current) {
      stageRef.current.style.setProperty('--lx', `${lx.toFixed(1)}px`);
      stageRef.current.style.setProperty('--ly', `${rail - STAGE_LIFT}px`);
    }
    const sheet = sheetRef.current;
    if (sheet) {
      if (feedBaseRef.current === null) feedBaseRef.current = spring.y.x;
      const feed = settingsRef.current.curved ? spring.y.x - feedBaseRef.current : 0;
      const h = window.innerHeight;
      const n = (((feed % h) + h) % h) - h;
      sheet.style.setProperty('--feed', `${feed.toFixed(2)}px`);
      sheet.style.setProperty('--f1', `${n.toFixed(2)}px`);
      sheet.style.setProperty('--f2', `${(n + h).toFixed(2)}px`);
    }
    if (settingsRef.current.curved && bandRefs.current[0]) {
      const h = window.innerHeight;
      const start = Math.max(0.14 * h, rail - 0.4 * h);
      const end = Math.min(start + (rail - start) * 0.5, groundY() - 2);
      const span = Math.max(1, end - start);
      room?.style.setProperty('--curl-end', `${end.toFixed(1)}px`);
      const total = (Math.PI / 2) * span;
      for (let k = 0; k < CURL_BANDS; k += 1) {
        const band = bandRefs.current[k];
        const text = curlTextRefs.current[k];
        if (!band || !text) continue;
        const a = (total * k) / CURL_BANDS;
        const b = (total * (k + 1)) / CURL_BANDS;
        const c = end - b;
        const u = end - span * Math.sin(b / span);
        const d = end - span * Math.sin(a / span);
        const scale = (d - u) / (b - a);
        band.style.top = `${u.toFixed(2)}px`;
        band.style.height = `${(d - u + 0.6).toFixed(2)}px`;
        text.style.transform = `scaleY(${scale.toFixed(4)}) translateY(${(spring.y.x - c).toFixed(2)}px)`;
        const source = textareaRef.current?.value ?? '';
        if (text.textContent !== source) text.textContent = source;
        text.style.width = `${m.colWidth}px`;
        text.style.left = `${m.colLeft}px`;
      }
    }
    if (room) room.dataset.reading = readOffsetRef.current > 4 ? 'true' : 'false';
  }, [groundY]);

  // ——— Spring: target from the caret, then ease both axes ———
  const setTargets = useCallback(() => {
    const pos = posRef.current;
    const m = metricsRef.current;
    springRef.current.lx.t = m.colLeft + pos.x;
    springRef.current.y.t = groundY() - pos.y + readOffsetRef.current;
  }, [groundY]);

  const kick = useCallback(
    (lineChange = true) => {
      setTargets();
      const spring = springRef.current;
      if (prefersReducedMotion() || snapNextRef.current) {
        spring.y.x = spring.y.t;
        spring.y.v = 0;
        spring.lx.x = spring.lx.t;
        spring.lx.v = 0;
        snapNextRef.current = false;
        apply();
        return;
      }
      if (springRafRef.current) return;
      const stiffnessY = lineChange ? SPRING_STIFF_LINE : SPRING_STIFF_OTHER;
      lastFrameRef.current = performance.now();
      const frame = (now: number) => {
        const dt = Math.min(0.034, Math.max(0.001, (now - lastFrameRef.current) / 1000));
        lastFrameRef.current = now;
        const movingY = stepSpring(spring.y, stiffnessY, dt);
        const movingX = stepSpring(spring.lx, SPRING_STIFF_CARRIAGE, dt);
        apply();
        if (movingY || movingX) {
          springRafRef.current = requestAnimationFrame(frame);
        } else {
          springRafRef.current = 0;
        }
      };
      springRafRef.current = requestAnimationFrame(frame);
    },
    [apply, setTargets],
  );

  // ——— LEDs on the carriage: three progress lamps and a margin warning ———
  const updateLeds = useCallback((pos: CaretPos) => {
    const cols = metricsRef.current.cols;
    const lit = pos.col <= 0 ? 0 : Math.min(3, Math.floor((pos.col / cols) * 3) + 1);
    const warn = pos.col >= cols - 8;
    ledRefs.current.forEach((led, index) => {
      if (!led) return;
      led.dataset.on = index < lit ? 'true' : 'false';
      led.dataset.warn = index === 2 && warn ? 'true' : 'false';
    });
  }, []);

  // ——— Strike: the guide's key slams down on every printable character ———
  const playStrike = useCallback(() => {
    const guide = guideRef.current;
    if (!guide || prefersReducedMotion()) return;
    const depth = Math.round(0.42 * lineHRef.current + 3);
    try {
      guide.animate(
        [{ '--strike': '0px' }, { '--strike': `${depth}px`, offset: 0.24 }, { '--strike': `${depth}px`, offset: 0.42 }, { '--strike': '0px' }],
        { duration: STRIKE_MS, easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
      );
    } catch {
      // Custom-property animation is a progressive enhancement.
    }
  }, []);

  const markTyping = useCallback(() => {
    onTypingRef.current?.(true);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      typingTimerRef.current = 0;
      onTypingRef.current?.(false);
    }, TYPING_LINGER_MS);
  }, []);

  // ——— Mount: first measure, fonts, resize ———
  useLayoutEffect(() => {
    measureGeometry();
    measure();
    updateLeds(posRef.current);
    snapNextRef.current = true;
    kick();
  }, [kick, measure, measureGeometry, updateLeds]);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (!alive) return;
      measureGeometry();
      measure();
      updateLeds(posRef.current);
      snapNextRef.current = true;
      kick();
    };
    const ta = textareaRef.current;
    ta?.focus({ preventScroll: true });
    document.fonts?.ready.then(refresh).catch(() => undefined);
    window.addEventListener('resize', refresh);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', refresh);
    vv?.addEventListener('scroll', refresh);
    const onSelection = () => {
      if (document.activeElement !== textareaRef.current) return;
      const el = textareaRef.current;
      if (!el) return;
      if (settingsRef.current.noBackspace) {
        const end = el.value.length;
        if (el.selectionStart !== end || el.selectionEnd !== end) el.setSelectionRange(end, end);
      }
      measure();
      updateLeds(posRef.current);
      kick(false);
    };
    document.addEventListener('selectionchange', onSelection);
    return () => {
      alive = false;
      window.removeEventListener('resize', refresh);
      vv?.removeEventListener('resize', refresh);
      vv?.removeEventListener('scroll', refresh);
      document.removeEventListener('selectionchange', onSelection);
    };
  }, [kick, measure, measureGeometry, updateLeds]);

  // Typography, paper or sheet shape changed: reflow is a jump, not a glide.
  useLayoutEffect(() => {
    measureGeometry();
    measure();
    updateLeds(posRef.current);
    snapNextRef.current = true;
    kick();
  }, [settings.font, settings.size, settings.curved, settings.paper, revision, kick, measure, measureGeometry, updateLeds]);

  useEffect(
    () => () => {
      if (springRafRef.current) cancelAnimationFrame(springRafRef.current);
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    },
    [],
  );

  // ——— Public handle ———
  useImperativeHandle(
    ref,
    () => ({
      getText: () => textareaRef.current?.value ?? '',
      setText: (text: string) => {
        const ta = textareaRef.current;
        if (!ta) return;
        ta.value = text;
        ta.setSelectionRange(text.length, text.length);
        readOffsetRef.current = 0;
        prevWordsRef.current = countWords(text);
        measure();
        updateLeds(posRef.current);
        snapNextRef.current = true;
        kick();
      },
      focus: () => {
        const ta = textareaRef.current;
        if (!ta) return;
        if (settingsRef.current.noBackspace) {
          const end = ta.value.length;
          ta.setSelectionRange(end, end);
        }
        ta.focus({ preventScroll: true });
      },
    }),
    [kick, measure, updateLeds],
  );

  // ——— Input ———
  const handleInput = useCallback(
    (event: React.FormEvent<HTMLTextAreaElement>) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const native = event.nativeEvent as InputEvent;
      const inputType = native.inputType ?? inputTypeRef.current ?? '';
      inputTypeRef.current = '';
      const prev = posRef.current;
      const prevCols = prevColsRef.current;
      measureGeometry();
      const colsChanged = metricsRef.current.cols !== prevCols;
      if (colsChanged) prevColsRef.current = metricsRef.current.cols;
      const pos = measure();
      readOffsetRef.current = 0;
      updateLeds(pos);
      const s = settingsRef.current;
      let lineBreak = false;
      if (s.sound) {
        if (inputType === 'insertLineBreak' || inputType === 'insertParagraph') {
          if (s.carriageReturn) engine.carriageReturn();
          lineBreak = true;
        } else if (inputType.startsWith('insert')) {
          if (s.keySounds) {
            if (native.data === ' ') engine.space();
            else engine.key();
          }
          if (pos.row > prev.row) {
            if (s.carriageReturn) engine.carriageReturn();
            lineBreak = true;
          } else if (s.bell) {
            const margin = metricsRef.current.cols - 8;
            if (prev.col < margin && pos.col >= margin) engine.bell();
          }
        } else if (inputType.startsWith('delete') && s.keySounds) {
          engine.erase();
        }
      }
      if (inputType === 'insertText' && native.data && !/\s/.test(native.data)) playStrike();
      const text = ta.value;
      const nextWords = countWords(text);
      const delta = nextWords - prevWordsRef.current;
      prevWordsRef.current = nextWords;
      markTyping();
      kick(!lineBreak);
      onChange({ text, words: nextWords, delta, erase: inputType.startsWith('delete'), forwardOnly: s.noBackspace });
    },
    [engine, kick, markTyping, measure, measureGeometry, onChange, playStrike, updateLeds],
  );

  const insertAtEnd = useCallback((ta: HTMLTextAreaElement, text: string, inputType: string) => {
    const end = ta.value.length;
    ta.setRangeText(text, end, end, 'end');
    ta.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data: text }));
  }, []);

  const onBeforeInput = useCallback(
    (event: React.FormEvent<HTMLTextAreaElement>) => {
      if (!settingsRef.current.noBackspace) return;
      const native = event.nativeEvent as InputEvent;
      const type = native.inputType ?? '';
      const ta = textareaRef.current;
      if (!ta) return;
      if (type.startsWith('delete') || type === 'historyUndo' || type === 'historyRedo') {
        event.preventDefault();
        engine.blocked();
        return;
      }
      if (type.startsWith('insert') && ta.selectionStart !== ta.selectionEnd) {
        event.preventDefault();
        let inserted: string | null = null;
        if (type === 'insertLineBreak' || type === 'insertParagraph') inserted = '\n';
        else if (typeof native.data === 'string') inserted = native.data;
        else if (native.dataTransfer) inserted = native.dataTransfer.getData('text/plain');
        if (inserted !== null) insertAtEnd(ta, inserted, type);
      }
    },
    [engine, insertAtEnd],
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (!settingsRef.current.noBackspace) return;
      if (isBlockedKey(event.key, event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        engine.blocked();
      }
    },
    [engine],
  );

  // ——— Wheel and touch: reading mode. Older lines slide down; typing resets it ———
  const onWheel = useCallback(
    (event: ReactWheelEvent<HTMLDivElement>) => {
      const next = Math.min(Math.max(0, readOffsetRef.current - event.deltaY), posRef.current.y);
      if (next === readOffsetRef.current) return;
      readOffsetRef.current = next;
      kick(false);
    },
    [kick],
  );

  const onTouchStart = useCallback((event: ReactTouchEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    touchRef.current = event.touches.length === 1 && (target === event.currentTarget || target.closest('[data-stage]')) ? event.touches[0].clientY : null;
  }, []);

  const onTouchMove = useCallback(
    (event: ReactTouchEvent<HTMLDivElement>) => {
      if (touchRef.current === null || event.touches.length !== 1) return;
      const y = event.touches[0].clientY;
      const dy = y - touchRef.current;
      touchRef.current = y;
      const next = Math.min(Math.max(0, readOffsetRef.current + dy), posRef.current.y);
      if (next === readOffsetRef.current) return;
      readOffsetRef.current = next;
      kick(false);
    },
    [kick],
  );

  const onTouchEnd = useCallback(() => {
    touchRef.current = null;
  }, []);

  // ——— Pointer on the paper focuses the page ———
  const focusEditor = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (settingsRef.current.noBackspace) {
      const end = ta.value.length;
      ta.setSelectionRange(end, end);
    }
    ta.focus({ preventScroll: true });
  }, []);

  const onRoomPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (event.pointerType === 'mouse' && (target === event.currentTarget || target.dataset.stage === 'true')) {
        event.preventDefault();
        focusEditor();
      }
    },
    [focusEditor],
  );

  const onRoomClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (target === event.currentTarget || target.dataset.stage === 'true') focusEditor();
    },
    [focusEditor],
  );

  // ——— Render-time styles ———
  const roomStyle = {
    background: settings.curved ? roomColorCurved(paper) : roomColor(paper),
    color: ink,
    '--page-font': font.cssVar,
    '--faded': paper.faded,
    ...(textures.ink ? { '--ink-mask': textures.ink } : {}),
  } as CSSProperties;
  const sheetStyle = {
    background: roomColor(paper),
    ...(textures.grain ? { '--grain': textures.grain } : {}),
    ...(textures.fiber ? { '--fiber': textures.fiber } : {}),
  } as CSSProperties;
  const beamStyle = {
    width: 2 * halo,
    height: halo,
    marginLeft: -halo,
    marginTop: -halo,
    ...(beam ? { backgroundImage: beam } : {}),
  } as CSSProperties;
  const stageStyle = { '--lr': `${halo}px`, touchAction: 'none' } as CSSProperties;
  const textStyle = { fontSize: settings.size, lineHeight: `${lineH}px` } as CSSProperties;

  return (
    <div
      ref={roomRef}
      className="room"
      data-dark={paper.dark ? 'true' : 'false'}
      data-curved={settings.curved ? 'true' : 'false'}
      data-paper={settings.paper}
      style={roomStyle}
      onWheel={onWheel}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      onPointerDown={onRoomPointerDown}
      onClick={onRoomClick}
    >
      <div ref={sheetRef} className="sheet" style={sheetStyle}>
        <div
          className="vignette"
          aria-hidden="true"
          style={{ background: `radial-gradient(ellipse 120% 90% at 50% 55%, rgba(0,0,0,0) 45%, ${paper.edge} 100%)` }}
        />
        <div ref={beamRef} className="beam" aria-hidden="true" style={beamStyle} />
        <div ref={paperRef} className="paper" aria-hidden="true" data-dark={paper.dark ? 'true' : 'false'}>
          {paper.dark ? (
            <span className="night" />
          ) : (
            <>
              <span className="fiber" />
              <span className="grain" />
            </>
          )}
        </div>

        <div ref={stageRef} className="stage" data-stage="true" style={stageStyle}>
          <div ref={columnRef} className="column">
            {words === 0 && <div className="ghost" aria-hidden="true" style={textStyle}>{t.placeholder}</div>}
            <textarea
              ref={textareaRef}
              className="text"
              aria-label={t.editorLabel}
              defaultValue={initialText}
              spellCheck={settings.spellcheck}
              autoCapitalize="sentences"
              autoCorrect="off"
              autoComplete="off"
              rows={1}
              style={textStyle}
              onInput={handleInput}
              onBeforeInput={onBeforeInput}
              onKeyDown={onKeyDown}
              onCut={(event) => {
                if (settingsRef.current.noBackspace) {
                  event.preventDefault();
                  engine.blocked();
                }
              }}
              onDrop={(event) => {
                if (settingsRef.current.noBackspace) event.preventDefault();
              }}
            />
            <div ref={mirrorRef} className="mirror" aria-hidden="true" style={textStyle} />
            <span ref={gaugeRef} className="gauge" aria-hidden="true" style={{ fontSize: settings.size }}>
              0000000000
            </span>
          </div>
        </div>

        {settings.curved && (
          <div className="stage curl-stage" aria-hidden="true">
            {Array.from({ length: CURL_BANDS }, (_, index) => (
              <div
                key={index}
                ref={(el) => {
                  bandRefs.current[index] = el;
                }}
                className="curl-band"
              >
                <div
                  ref={(el) => {
                    curlTextRefs.current[index] = el;
                  }}
                  className="curl-text"
                  style={textStyle}
                />
              </div>
            ))}
          </div>
        )}
        <div className="curl" aria-hidden="true" />
      </div>

      <div ref={railRef} className="rail" aria-hidden="true" />
      <div ref={guideRef} className="guide" aria-hidden="true" />
      <div ref={carriageRef} className="carriage" aria-hidden="true">
        <span className="shine" />
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            ref={(el) => {
              ledRefs.current[index] = el;
            }}
            className="led"
            data-on="false"
            data-warn="false"
          />
        ))}
      </div>

      <BurnOverlay hasText={words > 0} reduced={prefersReducedMotion()} dark={paper.dark} t={t} onBurned={onBurned} />

      <span className="sr-only" data-lang={lang} />
    </div>
  );
});
