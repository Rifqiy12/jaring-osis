"use client";

import { useEffect, useRef } from "react";

export function SpiderWebCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    const pointer = { x: -9999, y: -9999 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    // Build lightweight corner web nodes
    const drawCornerWeb = (cx: number, cy: number, radius: number, spokes: number, rings: number) => {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;

      const pts: Array<Array<{ x: number; y: number }>> = [];
      for (let r = 1; r <= rings; r++) {
        const ringPts: Array<{ x: number; y: number }> = [];
        const baseR = (radius / rings) * r;
        for (let s = 0; s <= spokes; s++) {
          const angle = (Math.PI / 2) * (s / spokes);
          let px = cx + (cx === 0 ? 1 : -1) * Math.cos(angle) * baseR;
          let py = cy + Math.sin(angle) * baseR;

          const dx = px - pointer.x;
          const dy = py - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 140 && dist > 1) {
            const push = ((140 - dist) / 140) * 14;
            px += (dx / dist) * push;
            py += (dy / dist) * push;
          }
          ringPts.push({ x: px, y: py });
        }
        pts.push(ringPts);
      }

      // Spokes
      for (let s = 0; s <= spokes; s++) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let r = 0; r < rings; r++) {
          ctx.lineTo(pts[r][s].x, pts[r][s].y);
        }
        ctx.stroke();
      }

      // Concentric web arcs
      for (let r = 0; r < rings; r++) {
        ctx.beginPath();
        ctx.moveTo(pts[r][0].x, pts[r][0].y);
        for (let s = 1; s <= spokes; s++) {
          ctx.lineTo(pts[r][s].x, pts[r][s].y);
        }
        ctx.stroke();
      }
    };

    const render = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      drawCornerWeb(0, 0, 260, 7, 5);
      drawCornerWeb(window.innerWidth, 0, 240, 7, 5);

      if (pointer.x > 0 && pointer.y > 0) {
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 44, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(225, 29, 72, 0.18)";
        ctx.stroke();
      }
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          width: "100vw",
          height: "100vh",
          pointerEvents: "none",
          zIndex: 10,
        }}
      />
      {/* 2 lightweight GPU-animated edge SVG spiders */}
      <div
        aria-hidden="true"
        className="spider-edge-left"
        style={{
          position: "fixed",
          left: 0,
          top: 0,
          pointerEvents: "none",
          zIndex: 11,
          opacity: 0.72,
        }}
      >
        <svg width="26" height="26" viewBox="0 0 36 36" fill="none">
          <ellipse cx="18" cy="20" rx="4" ry="5.5" fill="#E11D48" />
          <circle cx="18" cy="13" r="2.5" fill="#E11D48" />
          <path
            d="M14 14L8 9M22 14L28 9M14 18L6 18M22 18L30 18M14 22L8 27M22 22L28 27"
            stroke="#CBD5E1"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div
        aria-hidden="true"
        className="spider-edge-right"
        style={{
          position: "fixed",
          right: 0,
          top: 0,
          pointerEvents: "none",
          zIndex: 11,
          opacity: 0.65,
        }}
      >
        <svg width="24" height="24" viewBox="0 0 36 36" fill="none">
          <ellipse cx="18" cy="20" rx="4" ry="5.5" fill="#1D4ED8" />
          <circle cx="18" cy="13" r="2.5" fill="#E11D48" />
          <path
            d="M14 14L8 9M22 14L28 9M14 18L6 18M22 18L30 18M14 22L8 27M22 22L28 27"
            stroke="#CBD5E1"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </>
  );
}
