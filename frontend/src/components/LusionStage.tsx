"use client";

import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";

export interface SpatialBridge {
  scrollProgress: number;
  scrollVelocity: number;
  pointer: { x: number; y: number };
  pointerVel: { x: number; y: number };
  pulse: number;
}

export const createSpatialBridge = (): SpatialBridge => ({
  scrollProgress: 0,
  scrollVelocity: 0,
  pointer: { x: 0, y: 0 },
  pointerVel: { x: 0, y: 0 },
  pulse: 0,
});

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform vec2 uPointerVel;
  uniform float uScroll;
  uniform float uScrollVel;
  uniform float uPulse;
  uniform int uMaxSteps;

  varying vec2 vUv;

  // Quantum Eclipse Palette
  const vec3 COL_VOID     = vec3(0.012, 0.008, 0.031); // #030208
  const vec3 COL_INDIGO   = vec3(0.075, 0.045, 0.165); // #130B2A
  const vec3 COL_VIOLET   = vec3(0.545, 0.361, 0.965); // #8B5CF6
  const vec3 COL_EMERALD  = vec3(0.000, 1.000, 0.639); // #00FFA3
  const vec3 COL_CORAL    = vec3(1.000, 0.302, 0.427); // #FF4D6D
  const vec3 COL_TITANIUM = vec3(0.957, 0.969, 0.984); // #F4F7FB

  mat2 rot(float a) {
    float s = sin(a), c = cos(a);
    return mat2(c, -s, s, c);
  }

  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  float gyroid(vec3 p) {
    return dot(sin(p), cos(p.yzx));
  }

  float sdOctahedron(vec3 p, float s) {
    p = abs(p);
    return (p.x + p.y + p.z - s) * 0.57735027;
  }

  float sdTorus(vec3 p, vec2 t) {
    vec2 q = vec2(length(p.xz) - t.x, p.y);
    return length(q) - t.y;
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec2 mapScene(vec3 p) {
    vec3 q = p;

    float xShift = sin(uScroll * 3.14159 * 2.0) * 0.58;
    q.x -= xShift;

    q.xz *= rot(uTime * 0.18 + uScroll * 3.6 + uPointer.x * 0.52);
    q.yz *= rot(uTime * 0.12 - uPointer.y * 0.40 + uScroll * 1.5);

    // Liquid Sphere -> Crystalline Octahedron morph
    float morphFactor = smoothstep(0.15, 0.85, uScroll);
    float pulseExpand = uPulse * 0.14;
    float dSphere = length(q) - (1.02 + pulseExpand);
    float dCrystal = sdOctahedron(q, 1.48 + pulseExpand);
    float dBase = mix(dSphere, dCrystal, morphFactor * 0.72);

    float velEnergy = clamp(length(uPointerVel) * 2.5 + abs(uScrollVel) * 0.4 + uPulse * 0.9, 0.0, 1.6);

    // Orbiting satellite nodes
    float orbitSpread = 0.65 + uScroll * 0.55 + velEnergy * 0.28;
    vec3 orb1 = vec3(
      sin(uTime * 0.9) * orbitSpread + uPointer.x * 0.45,
      cos(uTime * 0.7) * 0.55 + uPointer.y * 0.45,
      cos(uTime * 0.78) * 0.46
    );
    vec3 orb2 = vec3(
      cos(uTime * 0.65 + 2.1) * (orbitSpread * 1.05) - uPointer.x * 0.32,
      sin(uTime * 0.85 + 1.1) * 0.6,
      sin(uTime * 0.58) * 0.5
    );

    float d1 = length(q - orb1) - (0.28 + velEnergy * 0.06);
    float d2 = length(q - orb2) - 0.23;

    float k = 0.52 - morphFactor * 0.22;
    float dCore = smin(dBase, d1, k);
    dCore = smin(dCore, d2, k * 0.9);

    // Gyroid surface waves amplified by click pulse
    float freq = 2.6 + uScroll * 2.4 + uPulse * 1.5;
    float amp = (0.075 - morphFactor * 0.022) + uPulse * 0.045;
    float wave = gyroid(q * freq + uTime * 0.7) * amp;
    wave += gyroid(q * (freq * 2.2) - uTime * 0.95) * 0.028;
    dCore += wave;

    // Dual Orbital Energy Filaments
    vec3 r1 = q;
    r1.xy *= rot(0.55 + uTime * 0.18);
    r1.yz *= rot(0.4);
    float ringRadius = 1.48 + uScroll * 0.3 + uPulse * 0.22;
    float ringThickness = mix(0.0025, 0.011, smoothstep(0.06, 0.48, uScroll)) + uPulse * 0.004;
    float dRing1 = sdTorus(r1, vec2(ringRadius, ringThickness));

    vec3 r2 = q;
    r2.xy *= rot(-0.65 - uTime * 0.14);
    r2.xz *= rot(0.5);
    float dRing2 = sdTorus(r2, vec2(ringRadius * 1.15, ringThickness * 0.8));

    float dRings = min(dRing1, dRing2);

    if (dRings < dCore) {
      return vec2(dRings, 1.0);
    }
    return vec2(dCore, 0.0);
  }

  vec3 calcNormal(vec3 p) {
    vec2 e = vec2(0.0014, 0.0);
    return normalize(vec3(
      mapScene(p + e.xyy).x - mapScene(p - e.xyy).x,
      mapScene(p + e.yxy).x - mapScene(p - e.yxy).x,
      mapScene(p + e.yyx).x - mapScene(p - e.yyx).x
    ));
  }

  vec3 quantumIridescence(float t) {
    vec3 vToE = mix(COL_VIOLET, COL_EMERALD, 0.5 + 0.5 * sin(t * 3.14159));
    return mix(vToE, COL_CORAL, smoothstep(0.55, 0.98, fract(t * 0.85)));
  }

  vec3 renderPass(vec2 uv, float chromaOffset) {
    vec2 shiftedUv = uv + normalize(uv + 0.0001) * chromaOffset;

    vec3 ro = vec3(uPointer.x * 0.35, uPointer.y * 0.25, 3.7 - uScroll * 0.42);
    vec3 ta = vec3(0.0, 0.0, 0.0);

    vec3 ww = normalize(ta - ro);
    vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
    vec3 vv = cross(uu, ww);
    vec3 rd = normalize(shiftedUv.x * uu + shiftedUv.y * vv + 1.62 * ww);

    float radial = 1.0 - smoothstep(0.0, 1.4, length(shiftedUv - uPointer * 0.07));
    vec3 bg = mix(COL_VOID, COL_INDIGO * 0.85, radial);
    bg += COL_VIOLET * pow(radial, 3.5) * 0.12;
    bg += COL_EMERALD * pow(max(0.0, 1.0 - length(shiftedUv - vec2(0.45, 0.3))), 4.5) * 0.05;

    float t = 0.0;
    vec2 res = vec2(0.0);
    bool hit = false;
    float glowAccum = 0.0;

    for (int i = 0; i < 88; i++) {
      if (i >= uMaxSteps) break;
      vec3 p = ro + rd * t;
      res = mapScene(p);

      glowAccum += exp(-abs(res.x) * 7.2) * 0.015;

      if (res.x < 0.0014) {
        hit = true;
        break;
      }
      t += res.x * 0.85;
      if (t > 7.5) break;
    }

    vec3 auraCol = mix(COL_VIOLET, COL_EMERALD, 0.55 + uPulse * 0.4);
    vec3 col = bg + auraCol * glowAccum * (0.55 + uPulse * 0.45);

    if (hit) {
      vec3 p = ro + rd * t;
      vec3 n = calcNormal(p);
      vec3 v = -rd;

      if (res.y > 0.5) {
        float wave = 0.5 + 0.5 * sin(p.x * 6.0 + uTime * 3.2);
        vec3 ringCol = mix(COL_EMERALD, COL_CORAL, wave * 0.45 + uPulse * 0.4);
        col = mix(ringCol, COL_TITANIUM, 0.35) * (1.45 + uPulse * 0.6);
      } else {
        vec3 keyDir = normalize(vec3(1.6, 2.2, 2.3));
        vec3 rimDir = normalize(vec3(-2.1, -1.3, -1.2));

        float diff = max(dot(n, keyDir), 0.0);
        float rimDiff = max(dot(n, rimDir), 0.0);
        float fresnel = pow(1.0 - max(dot(v, n), 0.0), 2.75);

        vec3 hKey = normalize(keyDir + v);
        float spec = pow(max(dot(n, hKey), 0.0), 88.0);

        float internalWave = gyroid(p * 3.2 - uTime * 0.42) * 0.5 + 0.5;
        vec3 iridescence = quantumIridescence(fresnel * 1.45 + internalWave * 0.45 + uScroll * 0.6 + uPulse * 0.3);

        vec3 surface = mix(COL_VOID, COL_INDIGO, diff * 0.85);
        surface += COL_CORAL * rimDiff * (0.38 + uPulse * 0.35);
        surface = mix(surface, iridescence, fresnel * 0.9 + internalWave * 0.16);
        surface += COL_EMERALD * pow(fresnel, 1.6) * 0.95;
        surface += COL_TITANIUM * spec * 1.08;

        float depthFade = smoothstep(6.4, 2.4, t);
        col = mix(bg, surface, depthFade);
      }
    }

    return col;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution.xy) / min(uResolution.x, uResolution.y);

    float velMag = clamp(length(uPointerVel) * 1.9 + abs(uScrollVel) * 0.28 + uPulse * 0.65, 0.0, 1.2);
    float chroma = velMag * 0.012;

    vec3 col;
    if (chroma > 0.0005) {
      col.r = renderPass(uv, chroma).r;
      col.g = renderPass(uv, 0.0).g;
      col.b = renderPass(uv, -chroma).b;
    } else {
      col = renderPass(uv, 0.0);
    }

    vec2 screenUv = gl_FragCoord.xy / uResolution.xy;
    float vig = 1.0 - smoothstep(0.42, 1.38, length((screenUv - 0.5) * vec2(1.15, 1.0)));
    col *= mix(0.56, 1.0, vig);

    float grain = (hash12(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.022;
    col += grain;

    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;

function QuantumParticles({ bridge }: { bridge: SpatialBridge }) {
  const pointsRef = useRef<THREE.Points>(null);

  const { positions, colors } = useMemo(() => {
    const count = 260;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const cEmerald = new THREE.Color("#00FFA3");
    const cViolet = new THREE.Color("#8B5CF6");
    const cCoral = new THREE.Color("#FF4D6D");

    for (let i = 0; i < count; i++) {
      const r = 1.6 + Math.random() * 2.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);

      const pick = Math.random();
      const chosen = pick < 0.5 ? cEmerald : pick < 0.85 ? cViolet : cCoral;
      col[i * 3] = chosen.r;
      col[i * 3 + 1] = chosen.g;
      col[i * 3 + 2] = chosen.b;
    }
    return { positions: pos, colors: col };
  }, []);

  useFrame((state, delta) => {
    if (!pointsRef.current) return;
    const t = state.clock.getElapsedTime();
    pointsRef.current.rotation.y = t * 0.045 + bridge.scrollProgress * 1.4;
    pointsRef.current.rotation.x = Math.sin(t * 0.08) * 0.15 + bridge.pointer.y * 0.12;
    pointsRef.current.position.x = THREE.MathUtils.lerp(
      pointsRef.current.position.x,
      bridge.pointer.x * 0.18,
      1 - Math.exp(-4 * delta)
    );
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.022}
        vertexColors
        transparent
        opacity={0.72}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function RaymarchQuad({ bridge }: { bridge: SpatialBridge }) {
  const { size, viewport } = useThree();
  const smoothPointer = useMemo(() => new THREE.Vector2(0, 0), []);
  const smoothVel = useMemo(() => new THREE.Vector2(0, 0), []);

  const maxSteps = useMemo(() => {
    if (typeof navigator === "undefined") return 64;
    const cores = navigator.hardwareConcurrency || 4;
    return cores <= 4 ? 52 : 84;
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPointerVel: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uScrollVel: { value: 0 },
      uPulse: { value: 0 },
      uMaxSteps: { value: maxSteps },
    }),
    [maxSteps]
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const dpr = state.viewport.dpr;

    uniforms.uTime.value = state.clock.getElapsedTime();
    uniforms.uResolution.value.set(size.width * dpr, size.height * dpr);

    const lerpFactor = 1 - Math.exp(-6.5 * dt);
    smoothPointer.x = THREE.MathUtils.lerp(smoothPointer.x, bridge.pointer.x, lerpFactor);
    smoothPointer.y = THREE.MathUtils.lerp(smoothPointer.y, bridge.pointer.y, lerpFactor);

    smoothVel.x = THREE.MathUtils.lerp(smoothVel.x, bridge.pointerVel.x, lerpFactor);
    smoothVel.y = THREE.MathUtils.lerp(smoothVel.y, bridge.pointerVel.y, lerpFactor);

    uniforms.uPointer.value.copy(smoothPointer);
    uniforms.uPointerVel.value.copy(smoothVel);

    uniforms.uScroll.value = THREE.MathUtils.lerp(
      uniforms.uScroll.value,
      bridge.scrollProgress,
      1 - Math.exp(-5.0 * dt)
    );
    uniforms.uScrollVel.value = THREE.MathUtils.lerp(
      uniforms.uScrollVel.value,
      bridge.scrollVelocity,
      1 - Math.exp(-6.0 * dt)
    );

    uniforms.uPulse.value = THREE.MathUtils.lerp(
      uniforms.uPulse.value,
      bridge.pulse,
      1 - Math.exp(-10 * dt)
    );
    bridge.pulse *= Math.pow(0.92, dt * 60);
    if (bridge.pulse < 0.001) bridge.pulse = 0;

    bridge.pointerVel.x *= Math.pow(0.88, dt * 60);
    bridge.pointerVel.y *= Math.pow(0.88, dt * 60);
  });

  return (
    <mesh position={[0, 0, -2]} scale={[viewport.width * 1.5, viewport.height * 1.5, 1]}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
}

export default function LusionStage({
  bridge,
  className = "",
}: {
  bridge: SpatialBridge;
  className?: string;
}) {
  return (
    <div
      className={`pointer-events-none fixed inset-0 z-0 bg-[#030208] ${className}`}
      aria-hidden="true"
    >
      <Canvas
        dpr={[1, 1.75]}
        gl={{
          antialias: false,
          powerPreference: "high-performance",
          alpha: false,
          stencil: false,
          depth: false,
        }}
        camera={{ position: [0, 0, 4.2], fov: 45 }}
      >
        <RaymarchQuad bridge={bridge} />
        <QuantumParticles bridge={bridge} />
      </Canvas>
    </div>
  );
}