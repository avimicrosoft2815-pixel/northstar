import type { EvidenceSceneRenderer } from "./types";
import { generateStrands, stageMixes, strandAlpha, strandCountForViewport, strandPoint, type Strand } from "./strands";

/** Canvas2D fallback implementing the same visuals (used when WebGL2 is unavailable). */
export class Canvas2DEvidenceRenderer implements EvidenceSceneRenderer {
  readonly backend = "canvas2d" as const;
  private ctx: CanvasRenderingContext2D | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private strands: Strand[] = [];
  private tau = 0;
  private timeScale = 1;
  private quality = 1;
  private width = 0; private height = 0; private dpr = 1;

  init(canvas: HTMLCanvasElement): boolean {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return false;
    this.canvas = canvas; this.ctx = ctx;
    const isMobile = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.strands = generateStrands(strandCountForViewport(window.innerWidth, isMobile));
    return true;
  }

  resize(cssWidth: number, cssHeight: number, dpr: number) {
    this.width = cssWidth; this.height = cssHeight; this.dpr = Math.min(dpr, 1.5);
    if (this.canvas) { this.canvas.width = Math.round(cssWidth * this.dpr); this.canvas.height = Math.round(cssHeight * this.dpr); }
  }

  setProgress(tau: number) { this.tau = Math.min(20, Math.max(0, tau)); }
  setReducedMotion(reduced: boolean) { this.timeScale = reduced ? 0 : 1; }
  setQuality(fraction: number) { this.quality = Math.min(1, Math.max(0.15, fraction)); }

  render(timeMs: number) {
    const ctx = this.ctx; if (!ctx || this.width === 0) return;
    const m = stageMixes(this.tau);
    const time = (timeMs / 1000) * this.timeScale;
    ctx.fillStyle = "#070B12";
    ctx.fillRect(0, 0, this.canvas!.width, this.canvas!.height);
    const scaleX = this.canvas!.width / 2.6;
    const scaleY = this.canvas!.height / 1.9;
    const ox = this.canvas!.width / 2, oy = this.canvas!.height / 2;
    const visible = Math.max(20, Math.floor(this.strands.length * this.quality));
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (let si = 0; si < visible; si++) {
      const s = this.strands[si]!;
      const alpha = strandAlpha(s, m, this.tau);
      if (alpha <= 0.005) continue;
      const [r, g, b] = s.rgb;
      ctx.strokeStyle = `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.7, s.width * this.dpr * 0.8);
      ctx.beginPath();
      const SEG = 24;
      for (let i = 0; i <= SEG; i++) {
        const [x, y] = strandPoint(s, i / SEG, m, time);
        const px = ox + x * scaleX, py = oy + y * scaleY;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  dispose() { this.ctx = null; this.canvas = null; this.strands = []; }
}
