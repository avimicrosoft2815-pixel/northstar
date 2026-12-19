import type { EvidenceSceneRenderer } from "./types";
import { generateStrands, stageMixes, strandCountForViewport, toLinear, type Strand } from "./strands";

/**
 * WebGL2 instanced-style ribbon renderer.
 * Vertex shader evaluates seeded quadratic-bezier curves (no CPU vertex regeneration).
 * Blending: premultiplied alpha, additive-feeling accumulation with conservative alpha.
 * Colour: authored sRGB converted to linear in JS; tone curve in fragment clamps highlights.
 * A separate bloom FBO pass is intentionally deferred (see docs/ARCHITECTURE.md) —
 * glow comes from soft ribbon edges + node points, keeping integrated-GPU cost bounded.
 */

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 aS0; layout(location=1) in vec2 aS1; layout(location=2) in vec2 aS2;
layout(location=3) in vec2 aG0; layout(location=4) in vec2 aG1; layout(location=5) in vec2 aG2;
layout(location=6) in vec4 aInfo; // cls, phase, widthPx, alpha
layout(location=7) in vec3 aColor;
layout(location=8) in float aT;
layout(location=9) in float aSide;
uniform vec2 uRes; uniform float uAspect;
uniform float uConv,uGate,uPlan,uSandbox,uReceipt,uReveal,uTime,uPointScale;
out vec3 vColor; out float vAlpha; out float vSide; out float vT; out float vCls;
vec2 bez(vec2 p0, vec2 p1, vec2 p2, float t){ float u=1.0-t; return u*u*p0 + 2.0*u*t*p1 + t*t*p2; }
float m(float a,float b,float k){ return a+(b-a)*k; }
vec2 pointAt(float t){
  vec2 scattered = bez(aS0,aS1,aS2,t);
  vec2 gathered  = bez(aG0,aG1,aG2,t);
  vec2 p = mix(scattered, gathered, uConv);
  float ang = -0.95 + t*1.9 + (aInfo.y-0.5)*0.18;
  float r = 0.52 + aInfo.y*0.22;
  vec2 arc = vec2(cos(ang)*r, 0.04 + sin(ang)*r*0.55);
  p = mix(p, arc, uPlan*0.85);
  p.y += sin(t*14.0 + aInfo.y*6.2831 + uTime*0.6) * 0.035 * uSandbox;
  p.x += cos(t*11.0 + aInfo.y*6.2831 + uTime*0.5) * 0.016 * uSandbox;
  vec2 receiptPos = vec2(m(-0.8,0.8,t), -0.6 + (aInfo.y-0.5)*0.16);
  p = mix(p, receiptPos, uReceipt);
  vec2 revealPos = vec2(m(-0.72,0.72,t), m(0.42,-0.42,t) + (aInfo.y-0.5)*0.05);
  p = mix(p, revealPos, uReveal);
  return p;
}
void main(){
  float cls = aInfo.x;
  vec2 p = pointAt(aT);
  vec2 pAhead = pointAt(min(aT+0.02, 1.0));
  vec2 tangent = normalize((pAhead-p)*vec2(uAspect,1.0) + vec2(1e-5));
  vec2 normal = vec2(-tangent.y, tangent.x);
  float widthWorld = aInfo.z / uRes.y;
  vec2 offset = normal * aSide * widthWorld;
  vec2 world = p + offset;
  float alpha = aInfo.w;
  alpha *= 1.0 - 0.5*uReveal;
  if(cls > 1.5 && cls < 2.5) alpha *= 1.0 - 0.45*uGate*0.0; // stale dim handled via boot factor below
  if(cls > 2.5) alpha *= 1.0 - 0.72*uGate;
  vColor = aColor; vAlpha = alpha; vSide = aSide; vT = aT; vCls = cls;
  vec2 clip = vec2(world.x * uAspect, world.y);
  gl_Position = vec4(clip, 0.0, 1.0);
  bool isPoint = abs(aSide) < 0.01 && (aT < 0.001 || aT > 0.999);
  gl_PointSize = isPoint ? uPointScale * (aT > 0.5 ? 7.0 : 4.0) : 1.0;
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vColor; in float vAlpha; in float vSide; in float vT; in float vCls;
uniform float uIsPoints;
out vec4 outColor;
void main(){
  float a = vAlpha;
  if(uIsPoints > 0.5){
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    a *= smoothstep(0.5, 0.05, d) * 1.6;
    if(vT < 0.5) a *= 0.55;
  } else {
    a *= 1.0 - abs(vSide)*0.6; // soft ribbon edge
  }
  vec3 c = vColor;
  // conservative tone curve: soft highlight rolloff in linear space
  c = c / (1.0 + c*0.35);
  outColor = vec4(c * a, a); // premultiplied
}`;

const STRIDE = 21; // floats per vertex
const SEG = 22;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
  return sh;
}

export class WebGL2EvidenceRenderer implements EvidenceSceneRenderer {
  readonly backend = "webgl2" as const;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private ribbonVbo: WebGLBuffer | null = null;
  private ribbonIbo: WebGLBuffer | null = null;
  private pointVbo: WebGLBuffer | null = null;
  private strandCount = 0;
  private indexCount = 0;
  private pointVertexCount = 0;
  private tau = 0;
  private timeScale = 1;
  private quality = 1;
  private width = 0; private height = 0; private dpr = 1;
  private disposed = false;
  private uni: Record<string, WebGLUniformLocation | null> = {};

  init(canvas: HTMLCanvasElement): boolean {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, depth: false, stencil: false, powerPreference: "high-performance" }) as WebGL2RenderingContext | null;
    if (!gl) return false;
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    const program = gl.createProgram();
    if (!program) return false;
    gl.attachShader(program, vs); gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;

    this.gl = gl; this.program = program;
    for (const name of ["uRes", "uAspect", "uConv", "uGate", "uPlan", "uSandbox", "uReceipt", "uReveal", "uTime", "uPointScale", "uIsPoints"]) {
      this.uni[name] = gl.getUniformLocation(program, name);
    }

    const isMobile = Math.min(window.innerWidth, window.innerHeight) < 700 || /Mobi|Android/i.test(navigator.userAgent);
    const strands: Strand[] = generateStrands(strandCountForViewport(window.innerWidth, isMobile));
    this.strandCount = strands.length;
    this.buildBuffers(strands);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.027, 0.043, 0.071, 1); // #070B12 in linear-ish scene space (canvas is opaque)
    return true;
  }

  private pushVertex(arr: number[], s: Strand, t: number, side: number) {
    arr.push(s.s0[0], s.s0[1], s.s1[0], s.s1[1], s.s2[0], s.s2[1]);
    arr.push(s.g0[0], s.g0[1], s.g1[0], s.g1[1], s.g2[0], s.g2[1]);
    arr.push(s.cls, s.phase, s.width, s.alpha);
    arr.push(toLinear(s.rgb[0]), toLinear(s.rgb[1]), toLinear(s.rgb[2]));
    arr.push(t, side);
  }

  private buildBuffers(strands: Strand[]) {
    const gl = this.gl!;
    const verts: number[] = [];
    const indices: number[] = [];
    strands.forEach((s, si) => {
      const base = si * (SEG + 1) * 2;
      for (let i = 0; i <= SEG; i++) {
        const t = i / SEG;
        this.pushVertex(verts, s, t, -1);
        this.pushVertex(verts, s, t, 1);
      }
      for (let i = 0; i < SEG; i++) {
        const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    });
    const points: number[] = [];
    for (const s of strands) { this.pushVertex(points, s, 0, 0); this.pushVertex(points, s, 1, 0); }

    const bindAttribs = (buf: WebGLBuffer, data: Float32Array) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const b = STRIDE * 4;
      const loc = (i: number, size: number, off: number) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, b, off); };
      loc(0, 2, 0); loc(1, 2, 8); loc(2, 2, 16); loc(3, 2, 24); loc(4, 2, 32); loc(5, 2, 40);
      loc(6, 4, 48); loc(7, 3, 64); loc(8, 1, 76); loc(9, 1, 80);
    };

    this.ribbonVbo = gl.createBuffer();
    if (this.ribbonVbo) bindAttribs(this.ribbonVbo, new Float32Array(verts));
    this.ribbonIbo = gl.createBuffer();
    if (this.ribbonIbo) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ribbonIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
    }
    this.indexCount = indices.length;
    this.pointVbo = gl.createBuffer();
    if (this.pointVbo) bindAttribs(this.pointVbo, new Float32Array(points));
    this.pointVertexCount = points.length / STRIDE;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  }

  resize(cssWidth: number, cssHeight: number, dpr: number) {
    this.width = cssWidth; this.height = cssHeight; this.dpr = dpr;
    const gl = this.gl; if (!gl) return;
    const canvas = gl.canvas as HTMLCanvasElement;
    canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  setProgress(tau: number) { this.tau = Math.min(20, Math.max(0, tau)); }
  setReducedMotion(reduced: boolean) { this.timeScale = reduced ? 0 : 1; }
  setQuality(fraction: number) { this.quality = Math.min(1, Math.max(0.15, fraction)); }

  render(timeMs: number) {
    const gl = this.gl; if (!gl || !this.program || this.disposed) return;
    gl.useProgram(this.program);
    const m = stageMixes(this.tau);
    const aspect = this.height > 0 ? this.width / this.height : 1;
    const u = this.uni;
    gl.uniform2f(u.uRes ?? null, this.width * this.dpr, this.height * this.dpr);
    // x is compressed on narrow (portrait) screens so strands stay in frame
    gl.uniform1f(u.uAspect ?? null, aspect >= 1 ? 1 : aspect);
    gl.uniform1f(u.uConv ?? null, m.conv); gl.uniform1f(u.uGate ?? null, m.gate);
    gl.uniform1f(u.uPlan ?? null, m.plan); gl.uniform1f(u.uSandbox ?? null, m.sandbox);
    gl.uniform1f(u.uReceipt ?? null, m.receipt); gl.uniform1f(u.uReveal ?? null, m.reveal);
    gl.uniform1f(u.uTime ?? null, (timeMs / 1000) * this.timeScale);
    gl.uniform1f(u.uPointScale ?? null, this.dpr);

    gl.clear(gl.COLOR_BUFFER_BIT);
    const visibleStrands = Math.max(20, Math.floor(this.strandCount * this.quality));
    const visibleIndices = Math.min(this.indexCount, visibleStrands * SEG * 6);

    gl.uniform1f(u.uIsPoints ?? null, 0);
    if (this.ribbonVbo) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVbo);
      this.bindAttribsAgain();
      if (this.ribbonIbo) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ribbonIbo);
      gl.drawElements(gl.TRIANGLES, visibleIndices, gl.UNSIGNED_INT, 0);
    }
    gl.uniform1f(u.uIsPoints ?? null, 1);
    if (this.pointVbo) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pointVbo);
      this.bindAttribsAgain();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
      gl.drawArrays(gl.POINTS, 0, Math.min(this.pointVertexCount, visibleStrands * 2));
    }
  }

  private bindAttribsAgain() {
    const gl = this.gl!; const b = STRIDE * 4;
    const loc = (i: number, size: number, off: number) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, b, off); };
    loc(0, 2, 0); loc(1, 2, 8); loc(2, 2, 16); loc(3, 2, 24); loc(4, 2, 32); loc(5, 2, 40);
    loc(6, 4, 48); loc(7, 3, 64); loc(8, 1, 76); loc(9, 1, 80);
  }

  dispose() {
    this.disposed = true;
    const gl = this.gl; if (!gl) return;
    if (this.ribbonVbo) gl.deleteBuffer(this.ribbonVbo);
    if (this.ribbonIbo) gl.deleteBuffer(this.ribbonIbo);
    if (this.pointVbo) gl.deleteBuffer(this.pointVbo);
    if (this.program) gl.deleteProgram(this.program);
    // NOTE: intentionally no WEBGL_lose_context — React StrictMode remounts
    // effects in dev, and losing the context would permanently kill this canvas.
    this.gl = null; this.program = null;
  }
}
