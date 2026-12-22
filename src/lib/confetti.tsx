import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  shape: 'rect' | 'circle' | 'ribbon';
  life: number;
  ttl: number;
  sway: number;
  phase: number;
  gravity: number;
  drag: number;
}

const COLORS = ['#ff5a5f', '#ffd36b', '#27d18b', '#6fc3ff', '#ffffff', '#ff8fd0', '#ffb043', '#b891ff'];
const particles: Particle[] = [];
let raf = 0;
let canvas: HTMLCanvasElement | null = null;
let ctx2d: CanvasRenderingContext2D | null = null;

function resize(): void {
  if (!canvas) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx2d = canvas.getContext('2d');
  ctx2d?.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function spawn(p: Partial<Particle> & { x: number; y: number }): void {
  particles.push({
    vx: 0,
    vy: 0,
    size: 7,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 10,
    shape: 'rect',
    life: 0,
    ttl: 1.6 + Math.random() * 1.2,
    sway: 20 + Math.random() * 40,
    phase: Math.random() * Math.PI * 2,
    gravity: 900,
    drag: 1.4,
    ...p,
  });
}

function tick(now: number): void {
  if (!ctx2d || !canvas) {
    raf = 0;
    return;
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx2d.clearRect(0, 0, w, h);
  let alive = 0;
  const dt = 1 / 60;
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life += dt;
    if (p.life > p.ttl || p.y > h + 40) {
      particles.splice(i, 1);
      continue;
    }
    alive += 1;
    p.vy += p.gravity * dt;
    p.vx *= 1 - Math.min(1, p.drag * dt);
    p.vy *= 1 - Math.min(0.6, p.drag * 0.35 * dt);
    p.x += p.vx * dt + Math.sin(now / 260 + p.phase) * p.sway * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;

    const alpha = Math.min(1, (p.ttl - p.life) / 0.45);
    ctx2d.save();
    ctx2d.globalAlpha = alpha;
    ctx2d.translate(p.x, p.y);
    ctx2d.rotate(p.rot);
    ctx2d.fillStyle = p.color;
    if (p.shape === 'circle') {
      ctx2d.beginPath();
      ctx2d.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
      ctx2d.fill();
    } else if (p.shape === 'ribbon') {
      const squash = Math.max(0.18, Math.abs(Math.cos(p.rot * 1.7)));
      ctx2d.fillRect(-p.size * 1.3, (-p.size * 0.28) / squash, p.size * 2.6, (p.size * 0.56) / squash);
    } else {
      const squash = Math.max(0.2, Math.abs(Math.cos(p.rot * 1.3)));
      ctx2d.fillRect(-p.size / 2, -p.size * 0.3 * squash, p.size, p.size * 0.6 * squash);
    }
    ctx2d.restore();
  }
  if (alive > 0) {
    raf = requestAnimationFrame(tick);
  } else {
    ctx2d.clearRect(0, 0, w, h);
    raf = 0;
  }
}

function ensureLoop(): void {
  if (!raf && canvas) raf = requestAnimationFrame(tick);
}

export interface BurstOptions {
  x?: number;
  y?: number;
  count?: number;
  power?: number;
  spread?: number;
  angle?: number;
  shapes?: Array<'rect' | 'circle' | 'ribbon'>;
}

export function burstConfetti(options: BurstOptions = {}): void {
  if (typeof window === 'undefined') return;
  const { x = window.innerWidth / 2, y = window.innerHeight * 0.42, count = 46, power = 620, spread = Math.PI * 2, angle = -Math.PI / 2 } = options;
  for (let i = 0; i < count; i += 1) {
    const a = angle + (Math.random() - 0.5) * spread;
    const speed = power * (0.35 + Math.random() * 0.75);
    spawn({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      size: 6 + Math.random() * 8,
      shape: Math.random() < 0.55 ? 'rect' : Math.random() < 0.6 ? 'ribbon' : 'circle',
      gravity: 820 + Math.random() * 320,
      ttl: 1.5 + Math.random() * 1.3,
    });
  }
  ensureLoop();
}

export function confettiRain(duration = 2400, countPerWave = 26): void {
  if (typeof window === 'undefined') return;
  const waves = Math.max(1, Math.floor(duration / 180));
  for (let w = 0; w < waves; w += 1) {
    window.setTimeout(() => {
      for (let i = 0; i < countPerWave; i += 1) {
        spawn({
          x: Math.random() * window.innerWidth,
          y: -20 - Math.random() * 80,
          vx: (Math.random() - 0.5) * 90,
          vy: 140 + Math.random() * 160,
          size: 6 + Math.random() * 8,
          shape: Math.random() < 0.5 ? 'rect' : Math.random() < 0.5 ? 'ribbon' : 'circle',
          gravity: 380 + Math.random() * 200,
          drag: 0.7,
          ttl: 2.4 + Math.random() * 1.2,
        });
      }
      ensureLoop();
    }, w * 180);
  }
}

export function ConfettiLayer() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    canvas = ref.current;
    resize();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (canvas === ref.current) canvas = null;
    };
  }, []);
  return <canvas ref={ref} className="confetti-layer" aria-hidden="true" />;
}
