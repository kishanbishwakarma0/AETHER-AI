"use client";

import React, { useEffect, useRef } from "react";

export default function MagneticCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined" || window.matchMedia("(pointer: coarse)").matches) {
      return;
    }

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let ringX = mouseX;
    let ringY = mouseY;
    let isHovering = false;
    let isClicking = false;
    let rafId = 0;

    const onMove = (e: PointerEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      const target = e.target as HTMLElement | null;
      isHovering = Boolean(target?.closest("a, button, [data-magnetic]"));
    };

    const onDown = () => {
      isClicking = true;
    };
    const onUp = () => {
      isClicking = false;
    };

    const animate = () => {
      ringX += (mouseX - ringX) * 0.16;
      ringY += (mouseY - ringY) * 0.16;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0) translate(-50%, -50%)`;
        dotRef.current.style.backgroundColor = isClicking ? "#FF4D6D" : "#00FFA3";
      }

      if (ringRef.current) {
        const scale = isClicking ? 0.72 : isHovering ? 1.9 : 1;
        ringRef.current.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%) scale(${scale})`;
        ringRef.current.style.borderColor = isClicking
          ? "rgba(255, 77, 109, 0.9)"
          : isHovering
          ? "rgba(0, 255, 163, 0.85)"
          : "rgba(244, 247, 251, 0.28)";
        ringRef.current.style.backgroundColor = isHovering
          ? "rgba(0, 255, 163, 0.08)"
          : "transparent";
      }

      rafId = requestAnimationFrame(animate);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    rafId = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-50 hidden md:block" aria-hidden="true">
      <div
        ref={dotRef}
        className="fixed top-0 left-0 h-1.5 w-1.5 rounded-full bg-[#00FFA3] shadow-[0_0_12px_#00FFA3] transition-colors duration-150"
      />
      <div
        ref={ringRef}
        className="fixed top-0 left-0 h-10 w-10 rounded-full border border-white/30 transition-[border-color,background-color] duration-200"
      />
    </div>
  );
}