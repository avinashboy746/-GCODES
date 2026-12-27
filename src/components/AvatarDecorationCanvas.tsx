import { useEffect, useRef } from 'react';
import type { DiscordProfile } from '../../shared/types.ts';

interface AvatarDecorationCanvasProps {
  decoration?: DiscordProfile['decorationFile'];
}

export function AvatarDecorationCanvas({ decoration }: AvatarDecorationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!decoration || decoration === 'none') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const size = 150;
    const cx = size / 2;
    const cy = size / 2;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let tick = 0;

    const drawFrame = () => {
      ctx.clearRect(0, 0, size, size);

      if (decoration === 'matrix-frame') {
        // Outer cyber ring + rotating emerald segments + floating data ticks
        ctx.save();
        ctx.translate(cx, cy);

        // Soft emerald halo
        const grad = ctx.createRadialGradient(0, 0, 44, 0, 0, 66);
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.0)');
        grad.addColorStop(0.55, 'rgba(34, 197, 94, 0.28)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 66, 0, Math.PI * 2);
        ctx.fill();

        // Crisp segmented arcs
        ctx.lineWidth = 2.4;
        for (let i = 0; i < 6; i++) {
          const start = tick * 0.012 + i * (Math.PI / 3);
          ctx.strokeStyle = i % 2 === 0 ? '#22c55e' : 'rgba(74, 222, 128, 0.55)';
          ctx.beginPath();
          ctx.arc(0, 0, 50, start, start + 0.55);
          ctx.stroke();
        }

        // Counter-rotating outer dashed ring
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 18; i++) {
          const angle = -tick * 0.008 + i * ((Math.PI * 2) / 18);
          const r1 = 55;
          const r2 = i % 3 === 0 ? 63 : 58.5;
          ctx.strokeStyle = i % 3 === 0 ? '#86efac' : 'rgba(34, 197, 94, 0.45)';
          ctx.beginPath();
          ctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
          ctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
          ctx.stroke();
        }

        // Subtle falling matrix glyphs confined to ring annulus
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const chars = ['0', '1', 'ア', 'カ', '7', 'X', '9', 'Σ'];
        for (let i = 0; i < 12; i++) {
          const angle = i * ((Math.PI * 2) / 12) + Math.sin(tick * 0.02 + i) * 0.08;
          const radius = 58 + Math.sin(tick * 0.03 + i * 1.7) * 5;
          const alpha = 0.35 + (Math.sin(tick * 0.04 + i) + 1) * 0.3;
          ctx.fillStyle = `rgba(134, 239, 172, ${alpha.toFixed(2)})`;
          ctx.fillText(chars[(i + Math.floor(tick / 18)) % chars.length], Math.cos(angle) * radius, Math.sin(angle) * radius);
        }

        ctx.restore();
      } else if (decoration === 'ocean-frame') {
        ctx.save();
        ctx.translate(cx, cy);
        const grad = ctx.createRadialGradient(0, 0, 44, 0, 0, 64);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
        grad.addColorStop(0.6, 'rgba(56, 189, 248, 0.3)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 64, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = 2.6;
        for (let i = 0; i < 3; i++) {
          const start = tick * 0.015 + i * ((Math.PI * 2) / 3);
          ctx.strokeStyle = i === 0 ? '#38bdf8' : 'rgba(125, 211, 252, 0.7)';
          ctx.beginPath();
          ctx.arc(0, 0, 50 + Math.sin(tick * 0.03 + i) * 1.6, start, start + 1.3);
          ctx.stroke();
        }
        for (let i = 0; i < 8; i++) {
          const angle = tick * 0.01 + i * ((Math.PI * 2) / 8);
          const r = 57 + Math.sin(tick * 0.05 + i) * 3;
          ctx.fillStyle = 'rgba(186, 230, 253, 0.75)';
          ctx.beginPath();
          ctx.arc(Math.cos(angle) * r, Math.sin(angle) * r, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (decoration === 'flower-wreath') {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 50, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 10; i++) {
          const angle = tick * 0.004 + i * ((Math.PI * 2) / 10);
          const px = Math.cos(angle) * 51;
          const py = Math.sin(angle) * 51;
          ctx.fillStyle = i % 2 === 0 ? '#f472b6' : '#fbcfe8';
          ctx.beginPath();
          ctx.arc(px, py, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(px, py, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      tick += 1;
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [decoration]);

  if (!decoration || decoration === 'none') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute -top-[30px] -left-[30px] h-[150px] w-[150px] z-[3]"
    />
  );
}
