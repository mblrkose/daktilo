import { useCallback, useEffect, useRef, useState } from 'react';
import type { Strings } from '../i18n';
import { IconFlame } from '../components/icons';

interface BurnOverlayProps {
  hasText: boolean;
  reduced: boolean;
  dark: boolean;
  t: Strings;
  onBurned: () => void;
}

type Phase = 'idle' | 'confirm' | 'burning';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  seed: number;
}

const BURN_RISE_MS = 1700;
const BURN_FADE_MS = 600;

function drawFlameFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  progress: number,
  fade: number,
  particles: Particle[],
  dt: number,
  emit: boolean,
): void {
  ctx.clearRect(0, 0, w, h);
  const burnFront = h - progress * (h + 80);
  // Charred area below the burning front.
  if (progress > 0) {
    const gradient = ctx.createLinearGradient(0, burnFront, 0, h);
    gradient.addColorStop(0, 'rgba(26, 14, 8, 0.0)');
    gradient.addColorStop(0.08, 'rgba(26, 14, 8, 0.92)');
    gradient.addColorStop(1, 'rgba(12, 8, 6, 0.98)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, burnFront, w, h - burnFront + 1);
  }
  // Glowing edge along the front.
  if (progress > 0 && progress < 1) {
    const edge = ctx.createLinearGradient(0, burnFront - 46, 0, burnFront + 14);
    edge.addColorStop(0, 'rgba(255, 140, 30, 0)');
    edge.addColorStop(0.55, `rgba(255, 120, 24, ${0.5 * (1 - progress * 0.4)})`);
    edge.addColorStop(0.85, `rgba(255, 220, 130, ${0.75 * (1 - progress * 0.5)})`);
    edge.addColorStop(1, 'rgba(60, 20, 6, 0)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, burnFront - 46, w, 62);
  }
  // Emit new embers at the front.
  if (emit && progress < 1) {
    const count = 7;
    for (let i = 0; i < count; i += 1) {
      const maxLife = 0.55 + Math.random() * 0.6;
      particles.push({
        x: Math.random() * w,
        y: burnFront + (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 46,
        vy: -(60 + Math.random() * 150),
        life: maxLife,
        maxLife,
        size: 1.4 + Math.random() * 3.2,
        seed: Math.random() * 10,
      });
    }
  }
  // Advance and draw particles with additive blending.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  let write = 0;
  for (const p of particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt + Math.sin((p.life + p.seed) * 9) * 0.5;
    p.y += p.vy * dt;
    p.vy -= 26 * dt;
    p.vx *= 0.985;
    const k = p.life / p.maxLife;
    const r = Math.round(p.size * (0.6 + k * 0.6));
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
    g.addColorStop(0, `rgba(255, 236, 180, ${0.85 * k * fade})`);
    g.addColorStop(0.35, `rgba(255, 150, 40, ${0.6 * k * fade})`);
    g.addColorStop(1, 'rgba(255, 70, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
    ctx.fill();
    particles[write] = p;
    write += 1;
  }
  particles.length = write;
  ctx.restore();
}

export function BurnOverlay({ hasText, reduced, dark, t, onBurned }: BurnOverlayProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [hintVisible, setHintVisible] = useState(false);
  const [doneVisible, setDoneVisible] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const intervalRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  useEffect(
    () => () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      for (const id of timersRef.current) window.clearTimeout(id);
    },
    [],
  );

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  const requestBurn = useCallback(() => {
    if (!hasText) {
      setHintVisible(true);
      later(() => setHintVisible(false), 2400);
      return;
    }
    setPhase('confirm');
    later(() => cancelRef.current?.focus(), 30);
  }, [hasText, later]);

  const cancel = useCallback(() => setPhase('idle'), []);

  const runBurn = useCallback(() => {
    setPhase('burning');
    const canvas = canvasRef.current;
    const reducedNow = reduced;
    if (!canvas) {
      onBurned();
      setPhase('idle');
      return;
    }
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = Math.ceil(window.innerWidth * dpr);
    const h = Math.ceil(window.innerHeight * dpr);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onBurned();
      setPhase('idle');
      return;
    }

    let cleared = false;
    let finished = false;
    // Frames are driven by a timer, not requestAnimationFrame: animation frames
    // stop entirely in hidden tabs and throttled remote desktops, and the burn
    // must still finish on time there. Each step draws with the real elapsed time.
    const finish = () => {
      if (finished) return;
      finished = true;
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = 0;
      }
      if (!cleared) {
        cleared = true;
        onBurned();
      }
      setPhase('idle');
      setDoneVisible(true);
      later(() => setDoneVisible(false), 1600);
    };

    if (reducedNow) {
      ctx.fillStyle = 'rgba(18, 10, 6, 0.9)';
      ctx.fillRect(0, 0, w, h);
      later(finish, 260);
      return;
    }

    const particles: Particle[] = [];
    const started = performance.now();
    let last = started;
    const step = () => {
      const now = performance.now();
      const elapsed = now - started;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const progress = Math.min(1, elapsed / BURN_RISE_MS);
      let fade = 1;
      let emit = true;
      if (elapsed > BURN_RISE_MS) {
        emit = false;
        fade = Math.max(0, 1 - (elapsed - BURN_RISE_MS) / BURN_FADE_MS);
      }
      // The page dissolves under the fire as it covers most of it.
      if (!cleared && elapsed > BURN_RISE_MS * 0.72) {
        cleared = true;
        onBurned();
      }
      // The glow recedes as the fire dies down.
      drawFlameFrame(ctx, w, h, progress, fade, particles, dt, emit);
      if (elapsed >= BURN_RISE_MS + BURN_FADE_MS) finish();
    };
    intervalRef.current = window.setInterval(step, 33);
    step();
  }, [later, onBurned, reduced]);

  // Escape closes the confirmation.
  useEffect(() => {
    if (phase !== 'confirm') return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [cancel, phase]);

  const burning = phase === 'burning';

  return (
    <>
      <canvas ref={canvasRef} className="burn-fire" aria-hidden="true" data-active={burning ? 'true' : 'false'} />

      {doneVisible && (
        <p className="burn-typed" data-dark={dark ? 'true' : 'false'} role="status">
          {t.burn.done}
        </p>
      )}

      {phase === 'confirm' && (
        <div className="burn-veil" data-keep-panel="true" onPointerDown={(e) => e.target === e.currentTarget && cancel()}>
          <div className="burn-confirm" role="alertdialog" aria-modal="true" aria-labelledby="burn-title" aria-describedby="burn-text">
            <IconFlame size={26} filled className="burn-confirm-flame" />
            <h2 id="burn-title" className="burn-confirm-title">
              {t.burn.title}
            </h2>
            <p id="burn-text" className="burn-confirm-text">
              {t.burn.text}
            </p>
            <div className="burn-confirm-actions">
              <button ref={cancelRef} type="button" className="burn-confirm-keep" onClick={cancel}>
                {t.burn.cancel}
              </button>
              <button type="button" className="burn-confirm-go" onClick={runBurn}>
                <IconFlame size={16} filled />
                {t.burn.confirm}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="burn" data-keep-panel="true" data-burning={burning ? 'true' : 'false'}>
        <div className="burn-controls">
          {hintVisible && (
            <p className="burn-hint" role="status">
              {t.burn.hint}
            </p>
          )}
          <button
            type="button"
            className="burn-button"
            aria-label={t.burn.label}
            title={t.burn.label}
            data-holding="false"
            onClick={requestBurn}
            disabled={burning}
          >
            <svg className="burn-ring" viewBox="0 0 38 38" aria-hidden="true">
              <circle cx="19" cy="19" r="15" pathLength="100" />
            </svg>
            <span className="burn-flame">
              <IconFlame size={20} />
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
