"use client";

import React, { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import LusionStage, {
  createSpatialBridge,
  type SpatialBridge,
} from "@/components/LusionStage";
import MagneticCursor from "@/components/MagneticCursor";

gsap.registerPlugin(ScrollTrigger);

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789//<>";
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001";

const SECTIONS = [
  { id: "hero", code: "00", label: "CORE" },
  { id: "vision", code: "01", label: "VISION" },
  { id: "intelligence", code: "02", label: "MODELS" },
  { id: "architecture", code: "03", label: "AGENTS" },
  { id: "research", code: "04", label: "LAUNCH" },
];

const TELEMETRY_DEMOS = [
  {
    label: "HYBRID RRF QUERY",
    command: 'query("Extract verified technical skills & CGPA")',
    trace: [
      "PLANNER  :: Decomposed entity + metric retrieval graph",
      "PGVECTOR :: Hybrid cosine + GIN FTS returned 3 chunks (SIM: 0.52)",
      "OLLAMA   :: Synthesized locally via llama3.2:3b in 2.1s",
    ],
  },
  {
    label: "MEMORY DEDUP AUDIT",
    command: 'memory.upsert(category="project", content="AETHER-AI local RAG")',
    trace: [
      "EMBED    :: Generated 384-D vector signature",
      "DEDUP    :: Cosine similarity 0.94 > 0.88 — merged into node #14",
      "POSTGRES :: Committed to persistent memory graph (port 5433)",
    ],
  },
  {
    label: "HALLUCINATION GATE",
    command: 'verifier.audit(evidence_confidence=0.50, threshold=0.35)',
    trace: [
      "VERIFIER :: Cross-checked 3 page-level citations [resume.pdf · p.1]",
      "GUARD    :: Confidence 0.50 exceeds threshold (0.35) — PASSED",
      "OUTPUT   :: Citation-locked response streamed to Operator",
    ],
  },
];

function scrambleText(el: HTMLElement, finalText: string) {
  let iteration = 0;
  const interval = window.setInterval(() => {
    el.innerText = finalText
      .split("")
      .map((char, idx) => {
        if (char === " ") return " ";
        if (idx < iteration) return finalText[idx];
        return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      })
      .join("");

    if (iteration >= finalText.length) {
      window.clearInterval(interval);
    }
    iteration += 1 / 2;
  }, 24);
}

export default function HomePage() {
  const bridgeRef = useRef<SpatialBridge>(createSpatialBridge());
  const lenisRef = useRef<Lenis | null>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const telemetryRef = useRef<HTMLSpanElement>(null);
  const velocityRef = useRef<HTMLSpanElement>(null);

  // Direct refs for 60fps jitter-free preloader updates
  const curtainRef = useRef<HTMLDivElement>(null);
  const bootNumberRef = useRef<HTMLSpanElement>(null);
  const bootBarRef = useRef<HTMLDivElement>(null);
  const [bootComplete, setBootComplete] = useState(false);

  // Futuristic interactive UI states
  const [activeSection, setActiveSection] = useState("hero");
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [activeDemoIdx, setActiveDemoIdx] = useState(0);

  // Check local FastAPI runtime status silently
  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/health`)
      .then((res) => {
        if (active) setBackendOnline(res.ok);
      })
      .catch(() => {
        if (active) setBackendOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // 1. Shader Warm-Up Preloader Curtain (Strict-Mode Safe & Direct DOM Driven)
  useEffect(() => {
    const counter = { val: 0 };
    const tl = gsap.timeline({
      onComplete: () => {
        if (!curtainRef.current) {
          setBootComplete(true);
          return;
        }
        gsap.to(curtainRef.current, {
          yPercent: -100,
          duration: 0.9,
          ease: "expo.inOut",
          onComplete: () => setBootComplete(true),
        });
      },
    });

    tl.to(counter, {
      val: 100,
      duration: 1.4,
      ease: "power2.out",
      onUpdate: () => {
        const current = Math.round(counter.val);
        if (bootNumberRef.current) {
          bootNumberRef.current.textContent = String(current).padStart(3, "0");
        }
        if (bootBarRef.current) {
          bootBarRef.current.style.transform = `scaleX(${counter.val / 100})`;
        }
      },
    });

    return () => {
      tl.kill();
    };
  }, []);

  // 2. Lenis + Pointer Velocity + Click/Space Pulse + GSAP Scramble & Reveals
  useEffect(() => {
    const bridge = bridgeRef.current;

    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on("scroll", (e: { progress: number; velocity: number }) => {
      bridge.scrollProgress = e.progress;
      bridge.scrollVelocity = e.velocity * 0.05;

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${e.progress})`;
      }
      if (telemetryRef.current) {
        telemetryRef.current.textContent = `DEPTH // ${(e.progress * 100)
          .toFixed(0)
          .padStart(3, "0")}%`;
      }
      if (velocityRef.current) {
        const vel = Math.min(99, Math.abs(Math.round(e.velocity * 10)));
        velocityRef.current.textContent = `FLUX // ${String(vel).padStart(2, "0")}`;
      }

      // Active section detection for right-edge waypoint HUD
      const idx = Math.min(
        SECTIONS.length - 1,
        Math.floor(e.progress * SECTIONS.length)
      );
      setActiveSection(SECTIONS[idx].id);

      ScrollTrigger.update();
    });

    const updateTicker = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(updateTicker);
    gsap.ticker.lagSmoothing(0);

    let lastX = 0;
    let lastY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -((e.clientY / window.innerHeight) * 2 - 1);

      bridge.pointerVel.x = nx - lastX;
      bridge.pointerVel.y = ny - lastY;
      bridge.pointer.x = nx;
      bridge.pointer.y = ny;

      lastX = nx;
      lastY = ny;
    };

    const onPointerDown = () => {
      bridge.pulse = 1.0;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        bridge.pulse = 1.0;
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("keydown", onKeyDown);

    const ctx = gsap.context(() => {
      gsap.from(".hero-reveal", {
        yPercent: 115,
        opacity: 0,
        duration: 1.2,
        stagger: 0.1,
        ease: "power4.out",
        delay: 1.5,
      });

      gsap.utils.toArray<HTMLElement>(".section-block").forEach((section) => {
        gsap.from(section.querySelectorAll(".reveal-line"), {
          y: 42,
          opacity: 0,
          duration: 0.95,
          stagger: 0.09,
          ease: "power3.out",
          scrollTrigger: {
            trigger: section,
            start: "top 78%",
            toggleActions: "play none none reverse",
          },
        });

        section.querySelectorAll<HTMLElement>("[data-scramble]").forEach((tag) => {
          const original = tag.dataset.scramble || tag.innerText;
          ScrollTrigger.create({
            trigger: section,
            start: "top 80%",
            once: true,
            onEnter: () => scrambleText(tag, original),
          });
        });
      });
    }, mainRef);

    return () => {
      ctx.revert();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      gsap.ticker.remove(updateTicker);
      lenis.destroy();
    };
  }, []);

  // 3D Magnetic Perspective Tilt + Spotlight Glow on Cards
  const handleCardMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rotateX = ((y / rect.height) - 0.5) * -6;
    const rotateY = ((x / rect.width) - 0.5) * 6;

    e.currentTarget.style.setProperty("--mouse-x", `${x}px`);
    e.currentTarget.style.setProperty("--mouse-y", `${y}px`);
    e.currentTarget.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(
      2
    )}deg) rotateY(${rotateY.toFixed(2)}deg) translateZ(4px)`;
  };

  const handleCardMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    e.currentTarget.style.transform =
      "perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0px)";
  };

  const triggerCorePulse = () => {
    bridgeRef.current.pulse = 1.0;
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el && lenisRef.current) {
      lenisRef.current.scrollTo(el);
    }
  };

  return (
    <div
      ref={mainRef}
      className="relative min-h-screen bg-[#030208] text-[#F4F7FB] selection:bg-[#00FFA3] selection:text-[#030208]"
    >
      <MagneticCursor />
      <LusionStage bridge={bridgeRef.current} />

      {/* Preloader Curtain */}
      {!bootComplete && (
        <div
          ref={curtainRef}
          className="aether-curtain fixed inset-0 z-50 flex flex-col justify-between bg-[#030208] p-8 md:p-12"
        >
          <div className="flex items-center justify-between font-mono text-[11px] tracking-[0.28em] text-[#8E9BAE] uppercase">
            <span>AETHER // QUANTUM KERNEL</span>
            <span>GLSL RAYMARCH + PARTICLE LATTICE</span>
          </div>

          <div className="flex items-end justify-between">
            <div>
              <p className="font-mono text-xs tracking-[0.25em] text-[#00FFA3] uppercase">
                Calibrating Neural Field
              </p>
              <div className="mt-4 h-[2px] w-48 overflow-hidden bg-white/10 sm:w-72">
                <div
                  ref={bootBarRef}
                  className="h-full w-full origin-left scale-x-0 bg-gradient-to-r from-[#8B5CF6] via-[#00FFA3] to-[#FF4D6D] will-change-transform"
                />
              </div>
            </div>
            <span
              ref={bootNumberRef}
              className="font-display text-5xl font-semibold tracking-tight tabular-nums text-[#F4F7FB] sm:text-7xl"
            >
              000
            </span>
          </div>
        </div>
      )}

      {/* Subtle Architectural Frame Lines */}
      <div
        className="pointer-events-none fixed inset-0 z-10 mx-4 border-x border-white/[0.04] md:mx-10"
        aria-hidden="true"
      />

      {/* Top Scroll Progress Hairline */}
      <div className="fixed top-0 left-0 right-0 z-40 h-[2px] bg-white/[0.05]">
        <div
          ref={progressBarRef}
          className="h-full origin-left scale-x-0 bg-gradient-to-r from-[#8B5CF6] via-[#00FFA3] to-[#FF4D6D]"
        />
      </div>

      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-30 flex items-center justify-between px-6 py-6 md:px-14">
        <a href="#hero" data-magnetic className="group flex items-center gap-3.5">
          <span className="relative flex h-2.5 w-2.5 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00FFA3] opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#00FFA3]" />
          </span>
          <span className="font-display text-sm font-semibold tracking-[0.26em] text-[#F4F7FB] uppercase">
            AETHER
          </span>
          <span className="hidden border-l border-white/15 pl-3 font-mono text-[10px] tracking-[0.24em] text-[#8E9BAE] uppercase sm:inline">
            QUANTUM.V2
          </span>
          {backendOnline !== null && (
            <span
              className={`hidden items-center gap-1.5 border px-2 py-0.5 font-mono text-[9px] tracking-[0.2em] uppercase lg:inline-flex ${
                backendOnline
                  ? "border-[#00FFA3]/30 bg-[#00FFA3]/10 text-[#00FFA3]"
                  : "border-white/10 bg-white/[0.03] text-[#8E9BAE]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendOnline ? "bg-[#00FFA3]" : "bg-amber-400"
                }`}
              />
              {backendOnline ? "OLLAMA // ONLINE" : "CORE // STANDBY"}
            </span>
          )}
        </a>

        <nav className="hidden items-center gap-9 font-mono text-[11px] tracking-[0.22em] text-[#8E9BAE] uppercase md:flex">
          <a href="#vision" data-magnetic className="transition-colors hover:text-[#00FFA3]">
            01 / Vision
          </a>
          <a href="#intelligence" data-magnetic className="transition-colors hover:text-[#00FFA3]">
            02 / Models
          </a>
          <a href="#architecture" data-magnetic className="transition-colors hover:text-[#00FFA3]">
            03 / Agents
          </a>
          <a href="#research" data-magnetic className="transition-colors hover:text-[#00FFA3]">
            04 / Research
          </a>
        </nav>

        <a
          href="/workspace"
          data-magnetic
          className="group relative overflow-hidden border border-[#00FFA3]/40 bg-[#00FFA3]/[0.07] px-5 py-2.5 font-mono text-[11px] tracking-[0.22em] text-[#F4F7FB] uppercase backdrop-blur-md transition-all hover:border-[#00FFA3] hover:bg-[#00FFA3] hover:text-[#030208]"
        >
          Launch Workspace ↗
        </a>
      </header>

      {/* Right-Edge Quantum Depth Waypoint HUD */}
      <aside className="fixed right-5 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-3 xl:flex">
        {SECTIONS.map((sec) => {
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              onClick={() => scrollToSection(sec.id)}
              data-magnetic
              className="group flex items-center gap-2.5 font-mono text-[10px] tracking-[0.22em] uppercase"
            >
              <span
                className={`transition-all ${
                  isActive
                    ? "text-[#00FFA3] opacity-100"
                    : "text-[#8E9BAE] opacity-0 group-hover:opacity-100"
                }`}
              >
                {sec.code} // {sec.label}
              </span>
              <span
                className={`block h-[2px] transition-all ${
                  isActive
                    ? "w-6 bg-[#00FFA3] shadow-[0_0_10px_#00FFA3]"
                    : "w-2.5 bg-white/25 group-hover:w-4 group-hover:bg-white/60"
                }`}
              />
            </button>
          );
        })}
      </aside>

      {/* Bottom Fixed Interactive Micro-Telemetry HUD */}
      <div className="fixed bottom-5 left-6 right-6 z-30 hidden items-center justify-between font-mono text-[10px] tracking-[0.26em] text-[#8E9BAE]/85 uppercase md:flex md:px-8 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            onClick={triggerCorePulse}
            data-magnetic
            className="border border-white/15 bg-[#030208]/70 px-3 py-1.5 text-[10px] tracking-[0.22em] text-[#00FFA3] backdrop-blur-md transition hover:border-[#00FFA3] hover:bg-[#00FFA3]/15"
          >
            ⚡ PULSE CORE [SPACE]
          </button>
          <span ref={velocityRef} className="text-[#8E9BAE]">
            FLUX // 00
          </span>
        </div>

        <span ref={telemetryRef}>DEPTH // 000%</span>
      </div>

      {/* Main Scroll Choreography */}
      <main className="relative z-20">
        {/* 01. HERO */}
        <section
          id="hero"
          className="flex min-h-screen flex-col justify-between px-6 pt-32 pb-16 md:px-14"
        >
          <div />

          <div className="max-w-6xl">
            <div className="overflow-hidden">
              <div className="hero-reveal mb-6 inline-flex items-center gap-3 border border-white/10 bg-white/[0.02] px-3.5 py-1.5 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00FFA3]" />
                <span className="font-mono text-[11px] tracking-[0.28em] text-[#00FFA3] uppercase">
                  00 // Autonomous Cognitive Ecosystem
                </span>
              </div>
            </div>

            <div className="overflow-hidden">
              <h1 className="hero-reveal font-display text-5xl font-semibold tracking-[-0.03em] leading-[0.95] text-[#F4F7FB] sm:text-7xl lg:text-[6.6rem]">
                SOVEREIGN
              </h1>
            </div>
            <div className="overflow-hidden">
              <h1 className="hero-reveal text-aether-gradient font-display text-5xl font-semibold tracking-[-0.03em] leading-[0.98] sm:text-7xl lg:text-[6.6rem]">
                INTELLIGENCE.
              </h1>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-6 border-t border-white/10 pt-6 sm:flex-row sm:items-end">
            <p className="max-w-lg text-sm leading-relaxed text-[#8E9BAE] sm:text-base">
              Built from the tensor layer up—custom PyTorch Transformers, hybrid{" "}
              <span className="text-[#F4F7FB]">pgvector</span> retrieval, deduplicated memory, and multi-agent verification.
            </p>
            <div className="flex items-center gap-4 font-mono text-[11px] tracking-[0.24em] text-[#00FFA3] uppercase">
              <span>Scroll to morph core</span>
              <span className="inline-block animate-bounce">↓</span>
            </div>
          </div>
        </section>

        {/* 02. VISION */}
        <section
          id="vision"
          className="section-block flex min-h-screen items-center px-6 py-24 md:px-14"
        >
          <div className="max-w-3xl">
            <p
              data-scramble="01 // ARCHITECTURAL PHILOSOPHY"
              className="reveal-line mb-4 font-mono text-xs tracking-[0.3em] text-[#00FFA3] uppercase"
            >
              01 // Architectural Philosophy
            </p>
            <h2 className="reveal-line font-display mb-8 text-3xl font-medium tracking-[-0.02em] leading-[1.08] text-[#F4F7FB] sm:text-5xl lg:text-6xl">
              Not an API wrapper.{" "}
              <span className="text-[#8E9BAE]">Full-stack neural ownership.</span>
            </h2>
            <p className="reveal-line max-w-2xl text-base leading-relaxed text-[#8E9BAE] sm:text-lg">
              AETHER replaces black-box dependencies with inspectable model weights, deterministic RAG citations, user-controlled persistent memory, and auditable agent execution.
            </p>
          </div>
        </section>

        {/* 03. INTELLIGENCE */}
        <section
          id="intelligence"
          className="section-block flex min-h-screen items-center justify-end px-6 py-24 md:px-14"
        >
          <div className="w-full max-w-2xl">
            <p
              data-scramble="02 // FOUNDATION MODELS"
              className="reveal-line mb-4 font-mono text-xs tracking-[0.3em] text-[#00FFA3] uppercase"
            >
              02 // Foundation Models
            </p>
            <h2 className="reveal-line font-display mb-10 text-3xl font-medium tracking-[-0.02em] text-[#F4F7FB] sm:text-5xl">
              Custom Neural Engines
            </h2>

            <div className="space-y-5">
              <div
                data-magnetic
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                className="reveal-line aether-glass p-6 transition-transform duration-200 ease-out"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs tracking-[0.24em] text-[#00FFA3] uppercase">
                    AETHER-LM · LOCAL OLLAMA + PYTORCH
                  </span>
                  <span className="font-mono text-[10px] tracking-[0.2em] text-[#8E9BAE]">
                    LLAMA3.2:3B // BPE
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#8E9BAE]">
                  Decoder-only Transformer engineered with custom BPE tokenization, rotary embeddings, KV-cache inference, and local air-gapped synthesis.
                </p>
              </div>

              <div
                data-magnetic
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                className="reveal-line aether-glass p-6 transition-transform duration-200 ease-out"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs tracking-[0.24em] text-[#FF4D6D] uppercase">
                    AETHER-EMBED · SEMANTIC VECTORS
                  </span>
                  <span className="font-mono text-[10px] tracking-[0.2em] text-[#8E9BAE]">
                    PGVECTOR // RRF
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#8E9BAE]">
                  Dense semantic bi-encoder paired with lexical keyword fusion, cross-encoder reranking, and strict page-level source attribution.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 04. MULTI-AGENT & LIVE TELEMETRY PROBE */}
        <section
          id="architecture"
          className="section-block flex min-h-screen items-center px-6 py-24 md:px-14"
        >
          <div className="w-full max-w-5xl">
            <p
              data-scramble="03 // AUTONOMOUS ORCHESTRATION"
              className="reveal-line mb-4 font-mono text-xs tracking-[0.3em] text-[#00FFA3] uppercase"
            >
              03 // Autonomous Orchestration
            </p>
            <h2 className="reveal-line font-display mb-12 text-3xl font-medium tracking-[-0.02em] text-[#F4F7FB] sm:text-5xl">
              Coordinated Cognitive Agents
            </h2>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <div
                data-magnetic
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                className="reveal-line aether-glass p-6 transition-transform duration-200 ease-out"
              >
                <span className="font-mono text-[11px] tracking-[0.24em] text-[#00FFA3]">
                  01 // PLANNER &amp; RESEARCHER
                </span>
                <h3 className="font-display mt-3 text-xl font-medium text-[#F4F7FB]">
                  Task Decomposition
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#8E9BAE]">
                  Breaks multi-step research goals into directed execution graphs with hybrid knowledge retrieval.
                </p>
              </div>

              <div
                data-magnetic
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                className="reveal-line aether-glass p-6 transition-transform duration-200 ease-out"
              >
                <span className="font-mono text-[11px] tracking-[0.24em] text-[#8B5CF6]">
                  02 // MEMORY ENGINE
                </span>
                <h3 className="font-display mt-3 text-xl font-medium text-[#F4F7FB]">
                  Persistent Context
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#8E9BAE]">
                  Extracts and deduplicates entity, project, and user memories with confidence scoring and instant deletion controls.
                </p>
              </div>

              <div
                data-magnetic
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                className="reveal-line aether-glass p-6 transition-transform duration-200 ease-out"
              >
                <span className="font-mono text-[11px] tracking-[0.24em] text-[#FF4D6D]">
                  03 // VERIFIER &amp; AUDIT
                </span>
                <h3 className="font-display mt-3 text-xl font-medium text-[#F4F7FB]">
                  Grounded Synthesis
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#8E9BAE]">
                  Audits generated claims against retrieved evidence and triggers abstention when confidence falls below threshold.
                </p>
              </div>
            </div>

            {/* Interactive Kernel Execution Probe */}
            <div className="reveal-line aether-glass mt-8 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <span className="font-mono text-[11px] tracking-[0.24em] text-[#00FFA3] uppercase">
                  LIVE KERNEL TELEMETRY // SELECT TRACE
                </span>
                <div className="flex flex-wrap gap-2">
                  {TELEMETRY_DEMOS.map((demo, idx) => (
                    <button
                      key={demo.label}
                      onClick={() => {
                        setActiveDemoIdx(idx);
                        triggerCorePulse();
                      }}
                      className={`border px-3 py-1 font-mono text-[10px] tracking-[0.2em] uppercase transition ${
                        activeDemoIdx === idx
                          ? "border-[#00FFA3] bg-[#00FFA3]/15 text-[#00FFA3]"
                          : "border-white/10 bg-white/[0.02] text-[#8E9BAE] hover:border-white/30"
                      }`}
                    >
                      {demo.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 font-mono text-xs">
                <div className="text-[#8E9BAE]">
                  <span className="text-[#00FFA3]">$</span>{" "}
                  {TELEMETRY_DEMOS[activeDemoIdx].command}
                </div>
                <div className="mt-3 space-y-1.5 border-l border-[#00FFA3]/40 pl-3.5 text-[11px] text-[#F4F7FB]/90">
                  {TELEMETRY_DEMOS[activeDemoIdx].trace.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 05. RESEARCH CTA FOOTER */}
        <section
          id="research"
          className="section-block flex min-h-[70vh] flex-col justify-between border-t border-white/10 px-6 py-24 md:px-14"
        >
          <div className="max-w-4xl">
            <p
              data-scramble="04 // LIVE ENVIRONMENT"
              className="reveal-line mb-4 font-mono text-xs tracking-[0.3em] text-[#00FFA3] uppercase"
            >
              04 // Live Environment
            </p>
            <h2 className="reveal-line font-display text-4xl font-semibold tracking-[-0.02em] text-[#F4F7FB] sm:text-6xl">
              Enter the AETHER Workspace.
            </h2>
            <div className="reveal-line mt-10 flex flex-wrap gap-4">
              <a
                href="/workspace"
                data-magnetic
                className="bg-[#00FFA3] px-7 py-3.5 font-mono text-xs font-medium tracking-[0.22em] text-[#030208] uppercase transition-transform hover:scale-[1.03]"
              >
                Open Workspace →
              </a>
              <a
                href="/research"
                data-magnetic
                className="border border-white/20 bg-white/[0.03] px-7 py-3.5 font-mono text-xs tracking-[0.22em] text-[#F4F7FB] uppercase backdrop-blur-md transition-colors hover:border-[#00FFA3]"
              >
                Inspect Benchmarks
              </a>
            </div>
          </div>

          <div className="mt-20 flex flex-col justify-between gap-4 border-t border-white/10 pt-6 font-mono text-[11px] tracking-[0.22em] text-[#8E9BAE] uppercase sm:flex-row">
            <span>AETHER AI — PRIVATE INTELLIGENCE PLATFORM</span>
            <span>PYTORCH · FASTAPI · PGVECTOR · OLLAMA</span>
          </div>
        </section>
      </main>
    </div>
  );
}