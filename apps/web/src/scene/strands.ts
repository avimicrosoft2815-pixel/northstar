import { mulberry32, smoothstep, clamp01 } from "@northstar/evidence-core";

/**
 * Deterministic strand field for the Evidence Fibres scene.
 * Every strand has identity: source class, seed, phase, width, layer.
 * Colour maps to evidence state — never decorative randomness:
 *   0 evidence (cyan) · 1 verified (mint) · 2 stale (amber) · 3 blocked (red, dimmed at the gate)
 */

export type StrandClass = 0 | 1 | 2 | 3;

export interface Strand {
  s0: [number, number]; s1: [number, number]; s2: [number, number]; // scattered bezier
  g0: [number, number]; g1: [number, number]; g2: [number, number]; // gathered bezier
  cls: StrandClass;
  phase: number;
  width: number; // px at DPR 1
  alpha: number;
  rgb: [number, number, number]; // sRGB 0..1 for canvas fallback
}

export interface StageMixes {
  conv: number; gate: number; plan: number; sandbox: number; receipt: number; reveal: number;
}

/** Story-clock (τ 0..20) → stage mix factors. Shared by WebGL uniforms and the Canvas2D fallback. */
export function stageMixes(tau: number): StageMixes {
  return {
    conv: smoothstep(3.8, 6.4, tau),
    gate: smoothstep(6.4, 8.2, tau),
    plan: smoothstep(8.2, 10.8, tau),
    sandbox: smoothstep(10.8, 12.6, tau) * (1 - smoothstep(14.1, 16.4, tau) * 0.85),
    receipt: smoothstep(14.1, 16.4, tau) * (1 - smoothstep(16.4, 18.2, tau)),
    reveal: smoothstep(16.4, 19.2, tau),
  };
}

function bez(p0: number[], p1: number[], p2: number[], t: number): [number, number] {
  const u = 1 - t;
  return [u * u * p0[0]! + 2 * u * t * p1[0]! + t * t * p2[0]!, u * u * p0[1]! + 2 * u * t * p1[1]! + t * t * p2[1]!];
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** CPU mirror of the shader curve — used by the Canvas2D fallback. */
export function strandPoint(strand: Strand, t: number, m: StageMixes, time: number): [number, number] {
  const scattered = bez(strand.s0, strand.s1, strand.s2, t);
  const gathered = bez(strand.g0, strand.g1, strand.g2, t);
  let x = mix(scattered[0], gathered[0], m.conv);
  let y = mix(scattered[1], gathered[1], m.conv);

  const ang = -0.95 + t * 1.9 + (strand.phase - 0.5) * 0.18;
  const r = 0.52 + strand.phase * 0.22;
  const arcX = Math.cos(ang) * r;
  const arcY = 0.04 + Math.sin(ang) * r * 0.55;
  x = mix(x, arcX, m.plan * 0.85);
  y = mix(y, arcY, m.plan * 0.85);

  const braid = Math.sin(t * 14 + strand.phase * 6.283 + time * 0.6) * 0.035 * m.sandbox;
  y += braid;
  x += Math.cos(t * 11 + strand.phase * 6.283 + time * 0.5) * 0.016 * m.sandbox;

  const receiptX = mix(-0.8, 0.8, t);
  const receiptY = -0.6 + (strand.phase - 0.5) * 0.16;
  x = mix(x, receiptX, m.receipt);
  y = mix(y, receiptY, m.receipt);

  const revealX = mix(-0.72, 0.72, t);
  const revealY = mix(0.42, -0.42, t) + (strand.phase - 0.5) * 0.05;
  x = mix(x, revealX, m.reveal);
  y = mix(y, revealY, m.reveal);
  return [x, y];
}

export function strandAlpha(strand: Strand, m: StageMixes, tau: number): number {
  let a = strand.alpha;
  const boot = clamp01(tau / 1.4);
  a *= 0.25 + 0.75 * boot;
  if (strand.cls === 2) a *= 1 - 0.45 * smoothstep(1.4, 3.8, tau); // goes stale in Beat 1
  if (strand.cls === 3) a *= 1 - 0.72 * m.gate; // stopped at the permission gate in Beat 3
  a *= 1 - 0.5 * m.reveal;
  return Math.max(0, a);
}

const CLASS_RGB: Record<StrandClass, [number, number, number]> = {
  0: [0.392, 0.851, 0.961], // #64D9F5 fiber cyan
  1: [0.478, 0.941, 0.765], // #7AF0C3 fiber mint
  2: [0.957, 0.722, 0.376], // #F4B860 signal amber
  3: [1.0, 0.42, 0.471], // #FF6B78 danger
};

/** sRGB → linear (proper conversion, not channel squaring). */
export function toLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function generateStrands(count: number, seed = 20261219): Strand[] {
  const rnd = mulberry32(seed);
  const clusters: [number, number][] = [
    [-0.38, 0.28], [0.02, 0.38], [0.42, 0.05], [0.12, -0.38], [-0.52, -0.18], [0.55, 0.32],
  ];
  const strands: Strand[] = [];
  for (let i = 0; i < count; i++) {
    const roll = rnd();
    const cls: StrandClass = roll < 0.68 ? 0 : roll < 0.8 ? 1 : roll < 0.9 ? 2 : 3;

    const edge = Math.floor(rnd() * 4);
    const s0: [number, number] = [
      edge === 0 ? -1.25 : edge === 1 ? 1.25 : -1.2 + rnd() * 2.4,
      edge === 2 ? -0.85 : edge === 3 ? 0.85 : -0.8 + rnd() * 1.6,
    ];
    const s2: [number, number] = [-1.1 + rnd() * 2.2, -0.75 + rnd() * 1.5];
    const s1: [number, number] = [(s0[0] + s2[0]) / 2 + (rnd() - 0.5) * 0.5, (s0[1] + s2[1]) / 2 + (rnd() - 0.5) * 0.5];

    const cluster = clusters[Math.floor(rnd() * clusters.length)]!;
    let gx = cluster[0] + (rnd() - 0.5) * 0.34;
    const gy = cluster[1] + (rnd() - 0.5) * 0.3;
    if (cls === 3) gx = Math.min(gx, -0.06 - rnd() * 0.14); // blocked strands never cross the gate plane
    const g2: [number, number] = [gx, gy];
    const g0: [number, number] = [s0[0] * 0.7, s0[1] * 0.7 + (rnd() - 0.5) * 0.2];
    const g1: [number, number] = [(g0[0] + g2[0]) / 2 + (rnd() - 0.5) * 0.3, (g0[1] + g2[1]) / 2 + (rnd() - 0.5) * 0.3];

    strands.push({
      s0, s1, s2, g0, g1, g2, cls,
      phase: rnd(),
      width: cls === 1 ? 2.2 : 1.1 + rnd() * 1.1,
      alpha: cls === 3 ? 0.5 : 0.16 + rnd() * 0.3,
      rgb: CLASS_RGB[cls],
    });
  }
  return strands;
}

export function strandCountForViewport(width: number, isMobile: boolean): number {
  if (isMobile || width < 700) return 300;
  if (width < 1100) return 700;
  return 1400;
}
