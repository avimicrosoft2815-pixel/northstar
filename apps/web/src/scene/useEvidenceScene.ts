import { useEffect, useRef, useState } from "react";
import { monotoneCubicTrack } from "@northstar/evidence-core";
import type { EvidenceSceneRenderer } from "./types";
import { WebGL2EvidenceRenderer } from "./webglRenderer";
import { Canvas2DEvidenceRenderer } from "./canvasRenderer";

/** progress 0..1 → story clock τ 0..20 (monotone cubic through beat boundaries). */
const progressToTau = monotoneCubicTrack(
  [0, 0.07, 0.19, 0.32, 0.41, 0.54, 0.705, 0.82, 1],
  [0, 1.4, 3.8, 6.4, 8.2, 10.8, 14.1, 16.4, 20],
);

export type SceneBackend = "webgl2" | "canvas2d" | "static";

export function useEvidenceScene(opts: { reducedMotion: boolean; paused: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<EvidenceSceneRenderer | null>(null);
  const [backend, setBackend] = useState<SceneBackend>("webgl2");
  const [tau, setTau] = useState(0);
  const stateRef = useRef({ reducedMotion: opts.reducedMotion, paused: opts.paused });
  stateRef.current = opts;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let disposed = false;
    let renderer: EvidenceSceneRenderer | null = null;

    const webgl = new WebGL2EvidenceRenderer();
    if (!disposed && webgl.init(canvas)) renderer = webgl;
    else {
      const fallback = new Canvas2DEvidenceRenderer();
      if (!disposed && fallback.init(canvas)) renderer = fallback;
    }
    if (!renderer) { setBackend("static"); return; }
    rendererRef.current = renderer;
    setBackend(renderer.backend);

    let width = canvas.clientWidth || window.innerWidth;
    let height = canvas.clientHeight || window.innerHeight;
    const dprCap = () => Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.25 : 1.5);
    const doResize = () => {
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      renderer?.resize(width, height, dprCap());
    };
    doResize();

    let resizeTimer: number | undefined;
    const onResize = () => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(doResize, 120); };

    // Scroll → target τ; displayed τ follows exponentially (τc ≈ 130ms), or snaps under reduced motion.
    let targetTau = 0;
    let displayedTau = stateRef.current.reducedMotion ? 20 : 0;
    const computeTarget = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      targetTau = progressToTau(p);
    };
    computeTarget();
    if (stateRef.current.reducedMotion) displayedTau = 20;

    let lastT = performance.now();
    let emaFrame = 16;
    let frameCount = 0;
    const loop = (now: number) => {
      if (disposed) return;
      raf = requestAnimationFrame(loop);
      const dtMs = now - lastT; lastT = now;
      const { reducedMotion, paused } = stateRef.current;
      renderer?.setReducedMotion(reducedMotion || paused);
      if (reducedMotion) { displayedTau = 20; targetTau = 20; }
      else if (!paused) {
        const k = 1 - Math.exp(-dtMs / 130);
        displayedTau += (targetTau - displayedTau) * k;
        if (Math.abs(targetTau - displayedTau) < 0.001) displayedTau = targetTau;
      }
      // adaptive quality: step down if frames are consistently slow
      emaFrame = emaFrame * 0.95 + dtMs * 0.05;
      if (++frameCount % 90 === 0 && renderer) {
        if (emaFrame > 26) renderer.setQuality(Math.max(0.35, (renderer as unknown as { quality?: number }).quality ?? 1) * 0.8);
      }
      renderer?.setProgress(displayedTau);
      renderer?.render(now);
      setTau((prev) => (Math.abs(prev - displayedTau) > 0.25 ? displayedTau : prev));
    };

    const onScroll = () => computeTarget();
    const onVisibility = () => { lastT = performance.now(); };
    const onContextLost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); };
    const onContextRestored = () => { doResize(); lastT = performance.now(); raf = requestAnimationFrame(loop); };

    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      renderer?.dispose();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { canvasRef, backend, tau };
}
