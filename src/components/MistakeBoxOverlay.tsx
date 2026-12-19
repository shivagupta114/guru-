/**
 * @fileoverview Transparent animated highlight overlay canvas for P1 ("Guru points at the mistake").
 *
 * Renders an animated red rounded rectangle / focus ring scaled from Gemini's
 * `[ymin, xmin, ymax, xmax]` normalized `0–1000` bounding box directly over the
 * displayed Ruled Notebook, Live Camera feed, or uploaded Step Photo, and fades
 * out after the configured duration (`6s`) or when cleared on student input.
 */

import { useEffect, useRef, useState } from 'react';
import { GURU_CLIENT_CONFIG } from '../config/tutorConfig';
import type { MistakeBox } from '../types/guru';

interface MistakeBoxOverlayProps {
  box: MistakeBox | null;
  label?: string;
  onDismiss?: () => void;
}

export function MistakeBoxOverlay({ box, label, onDismiss }: MistakeBoxOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [opacity, setOpacity] = useState(0);

  useEffect(() => {
    if (!box) {
      setOpacity(0);
      return;
    }

    setOpacity(1);
    const fadeDelay = Math.max(1000, GURU_CLIENT_CONFIG.highlights.fadeDurationMs - 600);
    const fadeTimer = window.setTimeout(() => {
      setOpacity(0);
    }, fadeDelay);
    const clearTimer = window.setTimeout(() => {
      onDismiss?.();
    }, GURU_CLIENT_CONFIG.highlights.fadeDurationMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(clearTimer);
    };
  }, [box, onDismiss]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !box) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startedAt = performance.now();

    const syncSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = Math.max(1, Math.round(parent.clientWidth));
      const h = Math.max(1, Math.round(parent.clientHeight));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const drawFrame = (now: number) => {
      syncSize();
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const [ymin, xmin, ymax, xmax] = box;
      const pad = 6;
      const x = Math.max(4, (xmin / 1000) * w - pad);
      const y = Math.max(4, (ymin / 1000) * h - pad);
      const rectW = Math.min(w - x - 4, Math.max(28, ((xmax - xmin) / 1000) * w + pad * 2));
      const rectH = Math.min(h - y - 4, Math.max(22, ((ymax - ymin) / 1000) * h + pad * 2));

      const pulse =
        0.5 + 0.5 * Math.sin(((now - startedAt) / GURU_CLIENT_CONFIG.highlights.pulsePeriodMs) * Math.PI * 2);

      // Soft highlight fill
      ctx.fillStyle = `rgba(220, 38, 38, ${0.08 + pulse * 0.08})`;
      ctx.beginPath();
      ctx.roundRect(x, y, rectW, rectH, 10);
      ctx.fill();

      // Animated outer pulse ring
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.35 + pulse * 0.35})`;
      ctx.lineWidth = 4 + pulse * 2;
      ctx.beginPath();
      ctx.roundRect(x - 2, y - 2, rectW + 4, rectH + 4, 12);
      ctx.stroke();

      // Crisp inner red ring
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x, y, rectW, rectH, 10);
      ctx.stroke();

      if (label) {
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        const textWidth = ctx.measureText(label).width;
        const tagW = textWidth + 14;
        const tagH = 20;
        const tagY = y > 24 ? y - tagH - 4 : y + rectH + 4;
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.roundRect(x, tagY, tagW, tagH, 6);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(label, x + 7, tagY + 14);
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    const resizeObserver = new ResizeObserver(() => syncSize());
    if (canvas.parentElement) resizeObserver.observe(canvas.parentElement);
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, [box, label]);

  if (!box) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-20 transition-opacity duration-500"
      style={{ opacity }}
    />
  );
}
