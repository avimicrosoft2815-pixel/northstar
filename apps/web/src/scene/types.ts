/**
 * Renderer interface for the Evidence Fibres scene.
 * Implementations: WebGL2EvidenceRenderer (primary), Canvas2DEvidenceRenderer (fallback).
 * The landing page never depends on a specific backend.
 */
export interface EvidenceSceneRenderer {
  readonly backend: "webgl2" | "canvas2d";
  init(canvas: HTMLCanvasElement): boolean;
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  setProgress(tau: number): void;
  setReducedMotion(reduced: boolean): void;
  /** 0..1 fraction of strands to draw (adaptive quality). */
  setQuality(fraction: number): void;
  render(timeMs: number): void;
  dispose(): void;
}
