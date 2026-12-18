/**
 * Ember particle field — raw WebGL 1, zero dependencies (≈3.7 KB minified, ≈1.9 KB gzip).
 * Particles are fully animated in the vertex shader (no per-frame CPU work besides 6 uniforms):
 * each point rises like a spark, sways, fades in/out and is pushed away from the pointer.
 * Colours are read from the design tokens (--ember, --ember-ink, --bone) — never hard-coded.
 * Loaded lazily by <EmberField/> only on capable devices; returns a cleanup function.
 */
const VS = `attribute vec4 a;uniform float t;uniform vec2 r;uniform vec3 m;uniform float px;varying float va;varying float vc;
void main(){float l=fract(a.y+t*(.015+a.z*.045));vec2 p=vec2(a.x*2.-1.,l*2.4-1.2);
p.x+=sin(t*(.25+a.z*.8)+a.x*31.)*.05+sin(l*9.+a.w*20.)*.02;
vec2 d=p-m.xy;d.x*=r.x/r.y;float f=m.z*exp(-dot(d,d)*7.);vec2 n=normalize(d+vec2(1e-4));n.x*=r.y/r.x;p+=n*f*.14;
gl_Position=vec4(p,0.,1.);gl_PointSize=(2.+a.w*a.w*10.)*px*(1.+f*.8);
va=sin(l*3.1416)*(.4+a.w*.6)*(1.+f*1.6);vc=fract(a.w*7.31+a.x)*.7+f;}`;
const FS = `precision mediump float;uniform vec3 c1;uniform vec3 c2;uniform vec3 c3;varying float va;varying float vc;
void main(){float d=length(gl_PointCoord-.5);float s=smoothstep(.5,0.,d);s*=s;
vec3 c=mix(c1,c2,clamp(vc,0.,1.));c=mix(c,c3,smoothstep(.16,0.,d)*.45);float al=s*clamp(va,0.,1.);gl_FragColor=vec4(c*al,al);}`;

type RGB = [number, number, number];

function tokenColor(name: string): RGB {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx || !raw) return [1, 0.4, 0.2];
  ctx.fillStyle = 'transparent';
  ctx.fillStyle = raw; // browser normalises any CSS colour → "#rrggbb" | "rgba(...)"
  const s = String(ctx.fillStyle);
  if (s.startsWith('#')) return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as RGB;
  const n = (s.match(/[\d.]+/g) ?? []).map(Number);
  return [(n[0] ?? 255) / 255, (n[1] ?? 100) / 255, (n[2] ?? 50) / 255];
}

export function startEmbers(canvas: HTMLCanvasElement, opts: { count?: number } = {}): () => void {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return () => {};
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return () => {};
  gl.useProgram(prog);

  const count = opts.count ?? 160;
  const data = new Float32Array(count * 4);
  for (let i = 0; i < data.length; i++) data[i] = Math.random();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);

  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uT = u('t'), uR = u('r'), uM = u('m'), uPx = u('px');
  const setColors = () => {
    gl.uniform3fv(u('c1'), tokenColor('--ember'));
    gl.uniform3fv(u('c2'), tokenColor('--ember-ink'));
    gl.uniform3fv(u('c3'), tokenColor('--bone'));
  };
  setColors();

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const resize = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uR, w, h);
    gl.uniform1f(uPx, dpr);
  };
  resize();

  // pointer (clip space) — smoothed every frame
  const target = { x: 0, y: -2, k: 0 };
  const cur = { x: 0, y: -2, k: 0 };
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    target.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    target.y = 1 - ((e.clientY - r.top) / r.height) * 2;
    target.k = inside ? 1 : 0;
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  let raf = 0;
  let visible = true;
  const t0 = performance.now();
  const frame = (now: number) => {
    cur.x += (target.x - cur.x) * 0.08;
    cur.y += (target.y - cur.y) * 0.08;
    cur.k += (target.k - cur.k) * 0.05;
    gl.uniform1f(uT, (now - t0) / 1000);
    gl.uniform3f(uM, cur.x, cur.y, cur.k);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, count);
    raf = requestAnimationFrame(frame);
  };
  const play = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); };
  const pause = () => { cancelAnimationFrame(raf); raf = 0; };

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) play(); else pause(); });
  io.observe(canvas);
  const onVis = () => (document.hidden ? pause() : play());
  document.addEventListener('visibilitychange', onVis);
  const mo = new MutationObserver(setColors);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  play();

  return () => {
    pause();
    ro.disconnect();
    io.disconnect();
    mo.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pointermove', onMove);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}
