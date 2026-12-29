import { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext.tsx';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  alt: boolean;
}

const ORB_LAYOUTS: Array<[string, string, string]> = [
  [
    '-top-36 -left-28 w-[500px] h-[500px]',
    'top-1/4 -right-32 w-[460px] h-[460px]',
    '-bottom-40 left-1/3 w-[440px] h-[440px]',
  ],
  [
    '-top-28 right-1/4 w-[520px] h-[520px]',
    'bottom-1/4 -left-32 w-[440px] h-[440px]',
    '-bottom-32 -right-24 w-[460px] h-[460px]',
  ],
  [
    '-top-40 left-1/4 w-[480px] h-[480px]',
    'top-1/3 -left-28 w-[420px] h-[420px]',
    '-bottom-36 right-1/4 w-[460px] h-[460px]',
  ],
  [
    'top-10 -left-24 w-[460px] h-[460px]',
    '-top-32 -right-20 w-[500px] h-[500px]',
    '-bottom-44 left-1/2 -translate-x-1/2 w-[520px] h-[420px]',
  ],
];

/**
 * Dynamic multi-layer atmospheric backdrop driven by the visit's active theme.
 * Combines radial light orbs, geometric patterns, subtle 3D-inspired SVG orbits,
 * and a lightweight hardware-accelerated constellation canvas.
 */
export function AmbientBackdrop() {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [orbACls, orbBCls, orbCCls] = ORB_LAYOUTS[theme.orbLayout];

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];

    const init = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = width < 768 ? 20 : 40;
      particles = Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.22,
        vy: (Math.random() - 0.5) * 0.22,
        r: Math.random() * 1.6 + 0.6,
        alpha: Math.random() * (theme.mode === 'light' ? 0.28 : 0.38) + 0.14,
        alt: idx % 3 === 0,
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `${p.alt ? theme.particle2 : theme.particle1}${p.alpha})`;
        ctx.fill();

        for (let j = i + 1; j < particles.length; j += 1) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 130) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = `${theme.lineColor}${(1 - dist / 130) * (theme.mode === 'light' ? 0.1 : 0.09)})`;
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    init();
    draw();
    window.addEventListener('resize', init);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', init);
    };
  }, [theme]);

  return (
    <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden" aria-hidden="true">
      {/* Dynamic architectural geometric pattern */}
      <div className={`absolute inset-0 pattern-${theme.pattern}`} />

      {/* Multi-layer radial lighting orbs */}
      <div
        className={`absolute rounded-full blur-[125px] orb-float-a ${orbACls}`}
        style={{ background: theme.orb1 }}
      />
      <div
        className={`absolute rounded-full blur-[130px] orb-float-b ${orbBCls}`}
        style={{ background: theme.orb2 }}
      />
      <div
        className={`absolute rounded-full blur-[125px] subtle-glow-pulse ${orbCCls}`}
        style={{ background: theme.orb3 }}
      />

      {/* Subtle abstract 3D-inspired orbital wireframe */}
      <svg
        viewBox="0 0 800 800"
        className="absolute -top-44 -right-44 w-[680px] h-[680px] opacity-[0.14] slow-spin"
        fill="none"
      >
        <ellipse
          cx="400"
          cy="400"
          rx="320"
          ry="135"
          transform="rotate(24 400 400)"
          stroke={theme.accent1}
          strokeWidth="1"
        />
        <ellipse
          cx="400"
          cy="400"
          rx="270"
          ry="110"
          transform="rotate(-38 400 400)"
          stroke={theme.accent2}
          strokeWidth="0.9"
        />
        <circle cx="400" cy="400" r="190" stroke={theme.accent3} strokeWidth="0.7" strokeDasharray="6 10" />
      </svg>

      {/* Lightweight animated particle constellation */}
      <canvas ref={canvasRef} className="w-full h-full opacity-90" />
    </div>
  );
}
