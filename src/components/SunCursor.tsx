import { useEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { gsap } from "../lib/gsap";
import { usePrefs } from "../state/prefs";

/*
 * The hero's sun, drawn on one fixed canvas over the page so it can leave the hero.
 *
 * At the top of the page it is the disc it always was, reaching for the pointer with a droplet and
 * rippling where it is clicked. Scrolling down makes it shiver, then melt and shrink into a small
 * ball that follows the pointer (a DOM element from then on, so it costs nothing to keep around).
 * Over a control that fills with the accent on hover, the ball leaves the pointer and pours itself
 * into that control, and comes back out when the pointer leaves. Scrolling back up reverses it all.
 * On touch screens the sun only shivers and melts away as the page scrolls.
 */

const VERT = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `precision highp float;
uniform vec2 res; uniform float dpr;
uniform vec2 c; uniform float W;          // disc centre (CSS px) and box size: the disc's radius is 0.47 W
uniform vec2 m; uniform float s;          // pointer, in box units from the centre, and how close it is (0..1)
uniform float time; uniform float J; uniform float M; uniform float glow;
uniform vec3 trail;                       // xy: a lagging blob in box units, z: its radius
uniform vec3 color; uniform vec3 deep;
uniform vec4 hits[4];                     // ripples: xy offset from the centre, z amplitude, w age
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
void main() {
  vec2 css = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / dpr;
  vec2 p = (css - c) / W;
  vec2 d = p - m; float dist = length(d);
  vec2 dir = dist > 0.0001 ? d / dist : vec2(0.0);
  float near = exp(-dist * 4.0) * s;
  float w = sin(dist * 24.0 - time * 4.5) * near;
  vec2 q_off = vec2(0.0); float rings = 0.0;
  for (int i = 0; i < 4; i++) {
    float amp = hits[i].z;
    if (amp <= 0.001) continue;
    vec2 hd = p - hits[i].xy; float hdist = length(hd);
    float age = hits[i].w;
    float front = hdist - age * 0.5;
    float wave = sin(front * 44.0) * exp(-front * front * 24.0);
    float ring = wave * exp(-age * 1.3) * exp(-hdist * 0.7) * amp;
    float core = exp(-hdist * hdist * (260.0 - 90.0 * amp)) * exp(-age * 2.6) * amp;
    vec2 hdir = hdist > 0.0001 ? hd / hdist : vec2(0.0);
    q_off += hdir * ring * 0.1;
    rings += ring * 0.75 + core;
  }
  vec2 q = p + dir * w * 0.07 + q_off;
  float r = length(q);
  float ang = atan(q.y, q.x);
  // the shiver: fast, uneven ripples running round the edge
  float shiver = J * (0.045 * sin(ang * 9.0 + time * 31.0) + 0.03 * sin(ang * 5.0 - time * 23.0) + 0.025 * sin(ang * 14.0 + time * 47.0));
  // the melt: slow lobes while it changes shape
  float melt = M * (1.0 - M) * 4.0 * (0.06 * sin(ang * 3.0 + time * 3.2) + 0.04 * sin(ang * 2.0 - time * 2.3));
  float sd = r - 0.47 - shiver - melt;
  // a droplet reaching out towards the pointer
  float ml = length(m);
  vec2 tip = ml > 0.0001 ? m / ml * min(ml, 0.64) : vec2(0.0);
  sd = smin(sd, length(p - tip) - 0.13 * s + (1.0 - smoothstep(0.0, 0.04, s)) * 10.0, 0.22 * s + 0.0001);
  // what is left behind while it travels
  sd = smin(sd, length(p - trail.xy) - trail.z + step(trail.z, 0.0001) * 10.0, 0.22);
  float aa = 1.0 / (W * dpr);
  float a = 1.0 - smoothstep(-aa, aa, sd);
  vec3 col = mix(color, deep, smoothstep(0.24, 0.47, r) * 0.5 * (1.0 - M));
  col += 0.07 * sin(dist * 90.0 - time * 3.5) * near + 0.08 * near + 0.42 * rings;
  float g = glow * 0.42 * exp(-max(sd, 0.0) * W / 42.0) * (1.0 - a);
  gl_FragColor = vec4(col * a + color * g, a + g);
}`;

/** Controls whose hover fill is the accent: the ball pours itself into these. */
const FILL = ".hero__action--primary, .editorial-work__toggle, .service, .btn, .contact__cv a, .salute button, .orgs__card-x";
const BALL = 18;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src); gl.compileShader(sh);
  return sh;
}

export function SunCursor({ area, sun }: { area: RefObject<HTMLElement | null>; sun: RefObject<HTMLDivElement | null> }) {
  const { motionOn } = usePrefs();
  const ball = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = sun.current, el = ball.current, hero = area.current;
    if (!host || !el || !hero || !motionOn) return;
    // a fresh canvas per run: a context lost on cleanup can never be had back from the same element
    const cv = document.createElement("canvas");
    cv.className = "sun-layer";
    cv.setAttribute("aria-hidden", "true");
    const gl = cv.getContext("webgl", { antialias: true, premultipliedAlpha: true, alpha: true });
    if (!gl) return;
    document.body.appendChild(cv);
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const root = document.documentElement;
    host.classList.add("is-gl");
    cv.classList.add("is-on");

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const aLoc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(aLoc); gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const u = { res: U("res"), dpr: U("dpr"), c: U("c"), W: U("W"), m: U("m"), s: U("s"), time: U("time"), J: U("J"), M: U("M"), glow: U("glow"), trail: U("trail"), color: U("color"), deep: U("deep"), hits: U("hits") };
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.SCISSOR_TEST);

    // ---- colours follow the theme and the light/dark scheme
    let color: number[] = [0, 0, 0], deep: number[] = [0, 0, 0], glow = 0;
    const readTheme = () => {
      const css = getComputedStyle(root);
      color = hexToRgb(css.getPropertyValue("--accent").trim() || "#e3301c");
      deep = hexToRgb(css.getPropertyValue("--accent-deep").trim() || "#b8230f");
      const dark = root.dataset.scheme === "dark" || (root.dataset.scheme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
      glow = dark ? 1 : 0;
      cv.classList.toggle("is-dark", dark);
      gl.uniform3fv(u.color, color); gl.uniform3fv(u.deep, deep); gl.uniform1f(u.glow, glow);
    };
    readTheme();

    // ---- canvas size
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
      cv.style.width = `${innerWidth}px`; cv.style.height = `${innerHeight}px`;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(u.res, cv.width, cv.height); gl.uniform1f(u.dpr, dpr);
      kick();
    };

    // ---- state
    const t0 = performance.now();
    let raf = 0, last = t0;
    const mouse = { x: innerWidth * 0.75, y: innerHeight * 0.5, seen: false };
    const pos = { x: mouse.x, y: mouse.y, vx: 0, vy: 0 };      // the ball, trailing the pointer
    const trailPt = { x: 0, y: 0, init: false };
    let pull = 0;
    let wasBall = false;
    const lastBox = { x: 0, y: 0, w: 0 };
    const hits = new Float32Array(16);
    // the pour: the ball's shape while it fills a control (null when it is just a ball)
    let pour: { x: number; y: number; w: number; h: number; r: number; o: number } | null = null;
    let pourTween: ReturnType<typeof gsap.timeline> | null = null;
    let pourEl: Element | null = null;

    const progress = () => {
      const h = hero.offsetHeight || innerHeight;
      return clamp01(window.scrollY / (h * 0.62));
    };

    const draw = () => {
      raf = 0;
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const time = (now - t0) / 1000;
      const P = progress();
      const J = smooth(0.0, 0.28, P) * (1 - smooth(0.62, 0.95, P));
      const M = smooth(0.22, 1, P);
      let busy = false;

      // the ball chases the pointer like something heavy and wet
      const k = 1 - Math.pow(0.0008, dt);
      const nx = lerp(pos.x, mouse.x, k), ny = lerp(pos.y, mouse.y, k);
      pos.vx = (nx - pos.x) / Math.max(dt, 0.001); pos.vy = (ny - pos.y) / Math.max(dt, 0.001);
      pos.x = nx; pos.y = ny;
      if (Math.hypot(mouse.x - pos.x, mouse.y - pos.y) > 0.3) busy = true;

      // where the sun sits in the hero (its box carries the intro scale and the parallax)
      const r = host.getBoundingClientRect();
      const ox = r.left + r.width / 2, oy = r.top + r.height / 2, W0 = r.width;
      if (ox !== lastBox.x || oy !== lastBox.y || W0 !== lastBox.w) { busy = true; lastBox.x = ox; lastBox.y = oy; lastBox.w = W0; }
      const target = fine ? { x: pos.x, y: pos.y } : { x: ox, y: oy + W0 * 0.35 };
      const e = M * M * (3 - 2 * M);
      // jitter the whole disc too, not only its edge
      const jx = (Math.random() - 0.5) * 2 * J * W0 * 0.025, jy = (Math.random() - 0.5) * 2 * J * W0 * 0.025;
      const cx = lerp(ox, target.x, e) + jx, cy = lerp(oy, target.y, e) + jy;
      const Wend = fine ? BALL / 0.94 : 0;
      const W = Math.max(lerp(W0, Wend, e), 0.0001);

      // the trail lags behind the moving centre and melts away as the ball forms
      if (!trailPt.init) { trailPt.x = cx; trailPt.y = cy; trailPt.init = true; }
      trailPt.x = lerp(trailPt.x, cx, 1 - Math.pow(0.02, dt)); trailPt.y = lerp(trailPt.y, cy, 1 - Math.pow(0.02, dt));
      const trailR = M > 0 && M < 1 ? 0.3 * Math.sin(Math.PI * M) : 0;
      if (trailR > 0) busy = true;

      // the droplet: strong while the pointer is near the disc at the top of the page
      const mx = (mouse.x - cx) / W, my = (mouse.y - cy) / W;
      const pullTo = fine && mouse.seen && P < 0.05 && Math.hypot(mx, my) < 1.5 ? 1 : 0;
      pull += (pullTo - pull) * (1 - Math.pow(0.004, dt));
      if (Math.abs(pullTo - pull) > 0.003) busy = true;

      for (let i = 0; i < 4; i++) {
        if (hits[i * 4 + 2] <= 0.001) continue;
        hits[i * 4 + 3] += dt;
        hits[i * 4 + 2] *= 1 - dt * 1.35;
        if (hits[i * 4 + 2] <= 0.001 || hits[i * 4 + 3] > 3) hits[i * 4 + 2] = 0; else busy = true;
      }

      const isBall = fine && P >= 1;
      const visible = !isBall && W > 0.5;
      cv.style.opacity = visible ? "1" : "0";
      if (visible) {
        gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
        // only shade the box the shape can reach (disc + droplet + trail + glow)
        const reach = W * 0.75 + 70;
        const x0 = Math.min(cx, trailPt.x) - reach, x1 = Math.max(cx, trailPt.x) + reach;
        const y0 = Math.min(cy, trailPt.y) - reach, y1 = Math.max(cy, trailPt.y) + reach;
        gl.scissor(Math.floor(x0 * dpr), Math.floor((innerHeight - y1) * dpr), Math.ceil((x1 - x0) * dpr), Math.ceil((y1 - y0) * dpr));
        gl.uniform2f(u.c, cx, cy); gl.uniform1f(u.W, W);
        gl.uniform2f(u.m, mx, my); gl.uniform1f(u.s, pull);
        gl.uniform1f(u.time, time); gl.uniform1f(u.J, J); gl.uniform1f(u.M, M);
        gl.uniform3f(u.trail, (trailPt.x - cx) / W, (trailPt.y - cy) / W, trailR);
        gl.uniform4fv(u.hits, hits);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        if (J > 0.001 || (M > 0 && M < 1)) busy = true;   // the shiver and the melt are alive
      } else if (cv.dataset.cleared !== "1") {
        gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
      }
      cv.dataset.cleared = visible ? "0" : "1";

      // the ball, or the ball pouring into a control
      if (isBall !== wasBall) { root.classList.toggle("has-sunball", isBall); wasBall = isBall; if (!isBall) endPour(true); }
      if (isBall && mouse.seen) {
        if (pour) {
          el.style.opacity = String(pour.o);
          el.style.width = `${pour.w}px`; el.style.height = `${pour.h}px`; el.style.borderRadius = `${pour.r}px`;
          el.style.transform = `translate3d(${pour.x}px, ${pour.y}px, 0)`;
          busy = true;
        } else {
          const speed = Math.hypot(pos.vx, pos.vy);
          const st = Math.min(speed / 1400, 0.55);
          const ang = Math.atan2(pos.vy, pos.vx);
          el.style.opacity = "1";
          el.style.width = `${BALL}px`; el.style.height = `${BALL}px`; el.style.borderRadius = "50%";
          el.style.transform = `translate3d(${pos.x - BALL / 2}px, ${pos.y - BALL / 2}px, 0) rotate(${ang}rad) scale(${1 + st}, ${1 - st * 0.5})`;
        }
      } else {
        el.style.opacity = "0";
      }

      if (busy) kick();
    };
    function kick() { if (!raf) raf = requestAnimationFrame(draw); }

    // ---- the pour
    function startPour(target: Element) {
      if (pourEl === target) return;
      pourTween?.kill();
      pourEl = target;
      const rect = target.getBoundingClientRect();
      const cs = getComputedStyle(target);
      const radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, rect.width / 2, rect.height / 2);
      pour = pour ?? { x: pos.x - BALL / 2, y: pos.y - BALL / 2, w: BALL, h: BALL, r: BALL / 2, o: 1 };
      pour.o = 1;
      pourTween = gsap.timeline({ onUpdate: kick })
        .to(pour, { x: rect.left, y: rect.top, w: rect.width, h: rect.height, r: radius, duration: 0.34, ease: "power3.out" })
        .to(pour, { o: 0, duration: 0.24, ease: "power1.out" }, 0.16);
      kick();
    }
    function endPour(instant = false) {
      if (!pour) return;
      pourTween?.kill();
      pourEl = null;
      if (instant) { pour = null; return; }
      const p = pour;
      p.o = 1;
      pourTween = gsap.timeline({ onUpdate: kick, onComplete: () => { pour = null; kick(); } })
        .to(p, { x: () => pos.x - BALL / 2, y: () => pos.y - BALL / 2, w: BALL, h: BALL, r: BALL / 2, duration: 0.32, ease: "power3.inOut" });
      kick();
    }

    // ---- input
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerType !== "mouse" && !fine) return;
      mouse.x = ev.clientX; mouse.y = ev.clientY;
      if (!mouse.seen) { mouse.seen = true; pos.x = mouse.x; pos.y = mouse.y; }
      kick();
    };
    const onOver = (ev: PointerEvent) => {
      if (!wasBall) return;
      const t = (ev.target as Element | null)?.closest?.(FILL);
      if (t) startPour(t); else if (pourEl) endPour();
    };
    const onLeaveDoc = () => { mouse.seen = false; el.style.opacity = "0"; };
    const onScroll = () => { if (pourEl && !pourEl.matches(":hover")) endPour(); kick(); };
    const onShot = (ev: Event) => {
      const { x, y, power } = (ev as CustomEvent<{ x: number; y: number; power: number }>).detail;
      const r = host.getBoundingClientRect();
      const W = r.width, nx = (x - (r.left + W / 2)) / W, ny = (y - (r.top + W / 2)) / W;
      if (progress() > 0.05 || Math.abs(nx) > 1.1 || Math.abs(ny) > 1.1) return;
      let slot = 0, oldest = -1;
      for (let i = 0; i < 4; i++) {
        const score = hits[i * 4 + 2] <= 0.001 ? 1e6 : hits[i * 4 + 3];
        if (score > oldest) { oldest = score; slot = i; }
      }
      hits.set([nx, ny, Math.min(0.55 + power * 0.35, 1.8), 0], slot * 4);
      kick();
    };
    const onTheme = () => requestAnimationFrame(() => { readTheme(); kick(); });
    const scheme = matchMedia("(prefers-color-scheme: dark)");

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerover", onOver);
    root.addEventListener("pointerleave", onLeaveDoc);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resize);
    window.addEventListener("lb:shot", onShot);
    window.addEventListener("lb:theme", onTheme);
    scheme.addEventListener("change", onTheme);
    const ro = new ResizeObserver(kick);
    ro.observe(host);
    // the intro, the parallax and the scroll drift all move the sun's box through its inline style
    const mo = new MutationObserver(kick);
    mo.observe(host, { attributes: true, attributeFilter: ["style"] });
    resize();

    return () => {
      cancelAnimationFrame(raf);
      pourTween?.kill();
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerleave", onLeaveDoc);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resize);
      window.removeEventListener("lb:shot", onShot);
      window.removeEventListener("lb:theme", onTheme);
      scheme.removeEventListener("change", onTheme);
      root.classList.remove("has-sunball");
      host.classList.remove("is-gl");
      cv.classList.remove("is-on");
      el.style.opacity = "0";
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      cv.remove();
    };
  }, [area, sun, motionOn]);

  return (
    <>
      {createPortal(
        <>
          <div className="sun-ball" ref={ball} aria-hidden="true" />
        </>,
        document.body,
      )}
    </>
  );
}
