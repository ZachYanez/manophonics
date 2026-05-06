"use client";

import { useEffect, useRef } from "react";

type Props = {
  className?: string;
};

export function SkiaBackdrop({ className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    let animationFrame = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = (time: number) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;

      context.clearRect(0, 0, width, height);

      const radial = context.createRadialGradient(
        width * 0.6,
        height * 0.3,
        20,
        width * 0.5,
        height * 0.5,
        Math.max(width, height),
      );

      radial.addColorStop(0, "rgba(255,255,255,0.12)");
      radial.addColorStop(1, "rgba(0,0,0,0)");
      context.fillStyle = radial;
      context.fillRect(0, 0, width, height);

      context.globalCompositeOperation = "screen";
      for (let index = 0; index < 7; index += 1) {
        const wave = time * 0.0014 + index;
        const radius = 70 + index * 42 + Math.sin(wave) * 15;
        const x = width * (0.15 + index * 0.12);
        const y = height * (0.15 + Math.cos(wave * 0.7) * 0.05 + index * 0.08);

        context.beginPath();
        context.strokeStyle = `rgba(255,255,255,${0.2 - index * 0.02})`;
        context.lineWidth = 1 + index * 0.35;
        context.arc(x, y, Math.max(20, radius), 0, Math.PI * 2);
        context.stroke();
      }

      context.globalCompositeOperation = "source-over";
      animationFrame = window.requestAnimationFrame(draw);
    };

    animationFrame = window.requestAnimationFrame(draw);

    return () => {
      window.removeEventListener("resize", resize);
      window.cancelAnimationFrame(animationFrame);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={className} />;
}
