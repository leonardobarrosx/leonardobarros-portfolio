import { useEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { gsap } from "../lib/gsap";
import { usePrefs } from "../state/prefs";

/*
 * The hero's sun, drawn on one fixed canvas over the page so its liquid can leave the hero.
 *
 * Three moments, all driven by how far the hero has been scrolled (scroll back up and they unwind):
 *  1. At rest the disc leans towards a pointer that comes close: a soft bulge that reaches for it,
 *     and a faint sheen under the pointer when it is over the disc. A click sends a ripple through it.
 *  2. Scrolling makes it shiver, harder the faster the page moves.
 *  3. Then it melts: a drop swells out of the side that faces the pointer, runs to the pointer on a
 *     thinning thread while the disc drains away, and becomes the ball that follows the pointer.
 *     With no mouse (touch screens) the drop just falls and is gone.
 * The ball is a DOM element. Over a control that fills with the accent on hover it is absorbed, and
 * the control fills from the point where it went in, like ink; leaving drains the fill back towards
 * the pointer and the ball comes back out.
 */

const VERT = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

// Everything is in CSS pixels.
const FRAG = `precision highp float;
uniform vec2 res; uniform float dpr; uniform float time;
uniform vec4 body;     // xy: centre, z: radius now, w: the sun's full radius
uniform vec4 drop;     // xy: centre, z: radius, w: radius of the thread back to the body
uniform vec4 tip;      // xy: centre, z: radius, w: how softly it joins the disc
uniform vec2 tail;     // where the drop was a moment ago: it stretches into a tear while it moves
uniform vec2 wob;      // x: shiver, y: melting lobes (both in px)
uniform vec3 sheen;    // xy: pointer, z: strength
uniform float shade; uniform float glow;
uniform vec3 color; uniform vec3 deep;
uniform vec4 hits[4];  // ripples: xy offset from the centre, z amplitude, w age (s)
float smin(float a, float b, float k) { k = max(k, 0.001); float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float taper(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0); return length(pa - ba * h) - mix(ra, rb, h); }
float segment(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0); return length(pa - ba * h); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / dpr;
  float R = max(body.w, 1.0);
  vec2 pb = p - body.xy; float rb = length(pb); float ang = atan(pb.y, pb.x);
  float edge = wob.x * (0.5 * sin(ang * 7.0 + time * 29.0) + 0.32 * sin(ang * 12.0 - time * 43.0) + 0.18 * sin(ang * 3.0 + time * 19.0))
             + wob.y * (0.6 * sin(ang * 3.0 + time * 2.6) + 0.4 * sin(ang * 2.0 - time * 1.9));
  float ripple = 0.0, crest = 0.0;
  for (int i = 0; i < 4; i++) {
    float amp = hits[i].z;
    if (amp <= 0.001) continue;
    float age = hits[i].w;
    float front = (length(pb - hits[i].xy) - age * R * 0.9) / R;
    float wave = sin(front * 38.0) * exp(-front * front * 28.0) * exp(-age * 1.4) * amp;
    ripple += wave; crest += max(wave, 0.0);
  }
  float sd = body.z > 0.5 ? rb - body.z - edge - ripple * R * 0.022 : 1e4;
  if (tip.z > 0.05) sd = smin(sd, length(p - tip.xy) - tip.z, tip.w);
  if (drop.z > 0.05 || drop.w > 0.05) {
    float dd = length(p - drop.xy) - drop.z;
    if (drop.z > 0.5 && length(tail - drop.xy) > 0.5) dd = smin(dd, taper(p, drop.xy, tail, drop.z * 0.7, drop.z * 0.12), drop.z * 0.6);
    if (drop.w > 0.05) dd = smin(dd, segment(p, body.xy, drop.xy) - drop.w, drop.w * 2.5 + 3.0);
    sd = smin(sd, dd, max(drop.w * 3.0, drop.z * 0.9) + 2.0);
  }
  float a = clamp(0.5 - sd * dpr, 0.0, 1.0);
  float S = max(body.z, drop.z * 2.5) + 1.0;
  vec3 col = mix(color, deep, smoothstep(-0.55 * S, 0.0, sd) * shade);
  vec2 sp = p - sheen.xy;
  col += 0.08 * sheen.z * exp(-dot(sp, sp) / (R * R * 0.1));
  col += 0.22 * crest;
  float g = glow * 0.42 * exp(-max(sd, 0.0) / (0.14 * S + 8.0)) * (1.0 - a);
  gl_FragColor = vec4(col * a + color * g, a + g);
}`;

/** Controls whose hover fill is the accent: the ball pours itself into these. */
const FILL = ".hero__action--primary, .editorial-work__toggle, .service, .btn, .contact__cv a, .salute button, .orgs__card-x";
const BALL = 18;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Smoothstep; with a > b it runs downhill. */
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Frame-rate independent easing towards a target: `rate` is what is left of the gap after one second. */
const ease = (rate: number, dt: number) => 1 - Math.pow(rate, dt);
function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src); gl.compileShader(sh);
  return sh;
}

type Fill = { span: HTMLSpanElement; dot: HTMLElement; tw: ReturnType<typeof gsap.to> | null };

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
    const gl = cv.getContext("webgl", { antialias: false, premultipliedAlpha: true, alpha: true });
    if (!gl) return;
    document.body.appendChild(cv);
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const root = document.documentElement;
    const cursorEl = document.querySelector(".cursor");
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
    const u = { res: U("res"), dpr: U("dpr"), time: U("time"), body: U("body"), drop: U("drop"), tip: U("tip"), tail: U("tail"), wob: U("wob"), sheen: U("sheen"), shade: U("shade"), glow: U("glow"), color: U("color"), deep: U("deep"), hits: U("hits") };
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.SCISSOR_TEST);

    // ---- colours follow the theme and the light/dark scheme
    let glow = 0;
    const readTheme = () => {
      const css = getComputedStyle(root);
      const dark = root.dataset.scheme === "dark" || (root.dataset.scheme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
      glow = dark ? 1 : 0;
      cv.classList.toggle("is-dark", dark);
      gl.uniform3fv(u.color, hexToRgb(css.getPropertyValue("--accent").trim() || "#e3301c"));
      gl.uniform3fv(u.deep, hexToRgb(css.getPropertyValue("--accent-deep").trim() || "#b8230f"));
      gl.uniform1f(u.glow, glow);
    };
    readTheme();

    // ---- canvas size
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
      cv.style.width = `${innerWidth}px`; cv.style.height = `${innerHeight}px`;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(u.res, cv.width, cv.height); gl.uniform1f(u.dpr, dpr);
      kick();
    };

    // ---- state
    const t0 = performance.now();
    let raf = 0, last = t0;
    const mouse = { x: 0, y: 0, seen: false };
    const pos = { x: NaN, y: NaN, vx: 0, vy: 0 };        // where the drop / ball is: it trails the pointer
    const tipPt = { x: NaN, y: NaN };
    const tailPt = { x: NaN, y: NaN };
    let reach = 0, sheenAmt = 0, seenAmt = 0;
    let lastY = window.scrollY, vel = 0;
    let bs = 1, bv = 0;                                  // the ball's scale, on a spring
    let isBall = false;
    const hits = new Float32Array(16);
    const fills = new Map<Element, Fill>();
    let pourEl: Element | null = null;

    const progress = () => clamp01(window.scrollY / ((hero.offsetHeight || innerHeight) * 0.62));

    const draw = () => {
      raf = 0;
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      const time = (now - t0) / 1000;
      const P = progress();
      const e = smooth(0.26, 1, P);                       // how far the melt has gone
      let busy = false;

      // scroll speed, smoothed: the faster the page moves, the harder the sun shivers
      const y = window.scrollY;
      vel = lerp(vel, (y - lastY) / Math.max(dt, 0.001), ease(0.0005, dt));
      lastY = y;
      if (Math.abs(vel) > 4) busy = true;

      // the sun's box carries the intro scale, the pointer parallax and the scroll drift
      const r = host.getBoundingClientRect();
      const R0 = r.width * 0.47;
      const bx0 = r.left + r.width / 2, by0 = r.top + r.height / 2;

      const shiver = (0.04 * smooth(0.02, 0.22, P) + 0.065 * smooth(120, 2200, Math.abs(vel))) * (1 - smooth(0.5, 0.88, e));
      const Rb = R0 * (1 - smooth(0.1, 0.92, e));
      const sway = R0 * shiver * 0.3;
      const bx = bx0 + sway * (Math.sin(time * 41) + Math.sin(time * 67 + 1.3)) * 0.5;
      const by = by0 + sway * (Math.sin(time * 53 + 0.7) + Math.sin(time * 31 + 2.1)) * 0.5;
      if (shiver > 0.0005) busy = true;

      // where the liquid goes: the pointer, or straight down when there is no pointer to go to
      const seen = fine && mouse.seen;
      const gx = seen ? mouse.x : bx0, gy = seen ? mouse.y : by0 + R0 * 2.4;
      if (Number.isNaN(pos.x)) { pos.x = gx; pos.y = gy; }
      const k = ease(P >= 1 ? 1e-9 : 2e-4, dt);
      const nx = lerp(pos.x, gx, k), ny = lerp(pos.y, gy, k);
      pos.vx = lerp(pos.vx, (nx - pos.x) / Math.max(dt, 0.001), ease(1e-4, dt));
      pos.vy = lerp(pos.vy, (ny - pos.y) / Math.max(dt, 0.001), ease(1e-4, dt));
      pos.x = nx; pos.y = ny;
      if (Math.hypot(gx - pos.x, gy - pos.y) > 0.2 || Math.hypot(pos.vx, pos.vy) > 2) busy = true;
      seenAmt = lerp(seenAmt, seen ? 1 : 0, ease(0.002, dt));
      if (Math.abs(seenAmt - (seen ? 1 : 0)) > 0.002) busy = true;

      // the drop: swells out of the rim facing its target, runs there on a thread that thins and snaps
      const dx = pos.x - bx, dy = pos.y - by, dist = Math.max(Math.hypot(dx, dy), 0.001);
      const ux = dx / dist, uy = dy / dist;
      const along = lerp(Math.min(Rb * 0.72 + R0 * 0.06, dist), dist, smooth(0.04, 0.86, e));
      const dropX = bx + ux * along, dropY = by + uy * along;
      const dropR = lerp(R0 * 0.2, (BALL / 2) * seenAmt, smooth(0.3, 1, e)) * smooth(0, 0.12, e);
      // the thread thins as it stretches and snaps well before it would cross the page
      const stretch = along - Rb;
      const neck = R0 * 0.09 * smooth(0.02, 0.16, e) * (1 - smooth(0.5, 0.78, e)) * (1 - smooth(R0 * 0.5, R0 * 1.5, stretch));
      if (Number.isNaN(tailPt.x)) { tailPt.x = dropX; tailPt.y = dropY; }
      tailPt.x = lerp(tailPt.x, dropX, ease(2e-5, dt)); tailPt.y = lerp(tailPt.y, dropY, ease(2e-5, dt));
      // a short tear, never a streak
      const tlx = tailPt.x - dropX, tly = tailPt.y - dropY, tlen = Math.hypot(tlx, tly), tmax = dropR * 4;
      if (tlen > tmax) { tailPt.x = dropX + (tlx / tlen) * tmax; tailPt.y = dropY + (tly / tlen) * tmax; }
      if (tlen > 0.3 && dropR > 0.3) busy = true;

      // at rest: the rim reaches for a pointer that comes close, and a sheen follows it over the disc
      let L = Infinity;
      if (seen) L = Math.hypot(mouse.x - bx, mouse.y - by);
      const atRest = 1 - smooth(0, 0.12, P);
      const reachTo = seen ? smooth(R0 * 2.1, R0 * 1.08, L) * smooth(R0 * 0.7, R0 * 1.0, L) * atRest : 0;
      reach = lerp(reach, reachTo, ease(0.004, dt));
      if (Math.abs(reach - reachTo) > 0.002) busy = true;
      const tl = Math.min(L, R0 * (1 + 0.22 * reach)), tdx = seen ? (mouse.x - bx) / (L || 1) : 0, tdy = seen ? (mouse.y - by) / (L || 1) : 0;
      const tx = bx + tdx * tl, ty = by + tdy * tl;
      if (Number.isNaN(tipPt.x)) { tipPt.x = tx; tipPt.y = ty; }
      tipPt.x = lerp(tipPt.x, tx, ease(0.002, dt)); tipPt.y = lerp(tipPt.y, ty, ease(0.002, dt));
      if (reach > 0.002 && Math.hypot(tx - tipPt.x, ty - tipPt.y) > 0.2) busy = true;
      const tipR = R0 * 0.17 * reach;
      const sheenTo = seen && L < R0 ? atRest : 0;
      sheenAmt = lerp(sheenAmt, sheenTo, ease(0.01, dt));
      if (Math.abs(sheenAmt - sheenTo) > 0.002) busy = true;

      for (let i = 0; i < 4; i++) {
        if (hits[i * 4 + 2] <= 0.001) continue;
        hits[i * 4 + 3] += dt;
        if (hits[i * 4 + 3] > 2.6) hits[i * 4 + 2] = 0; else busy = true;
      }

      // ---- the canvas: everything until the drop has become the ball
      const nowBall = fine && P >= 1;
      const visible = !nowBall && (Rb > 0.3 || dropR > 0.3 || neck > 0.3);
      if (visible) {
        // only shade the box the shape can reach
        const pad = (glow ? 0.14 * Math.max(Rb, dropR * 2.5) * 5 + 50 : 0) + 6;
        const rbx = Rb * (1.2 + shiver);
        let x0 = bx - rbx, x1 = bx + rbx, y0 = by - rbx, y1 = by + rbx;
        if (dropR > 0.05 || neck > 0.05) {
          const dr = dropR * 1.6 + neck * 3 + 6;
          x0 = Math.min(x0, dropX - dr, tailPt.x - dr); x1 = Math.max(x1, dropX + dr, tailPt.x + dr); y0 = Math.min(y0, dropY - dr, tailPt.y - dr); y1 = Math.max(y1, dropY + dr, tailPt.y + dr);
        }
        if (tipR > 0.05) {
          const tr = tipR * 3;
          x0 = Math.min(x0, tipPt.x - tr); x1 = Math.max(x1, tipPt.x + tr); y0 = Math.min(y0, tipPt.y - tr); y1 = Math.max(y1, tipPt.y + tr);
        }
        x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(innerWidth, x1 + pad); y1 = Math.min(innerHeight, y1 + pad);
        gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
        if (x1 > x0 && y1 > y0) {
          gl.scissor(Math.floor(x0 * dpr), Math.floor((innerHeight - y1) * dpr), Math.ceil((x1 - x0) * dpr) + 1, Math.ceil((y1 - y0) * dpr) + 1);
          gl.uniform1f(u.time, time);
          gl.uniform4f(u.body, bx, by, Rb, R0);
          gl.uniform4f(u.drop, dropX, dropY, dropR, neck);
          gl.uniform4f(u.tip, tipPt.x, tipPt.y, tipR, R0 * 0.45 * reach);
          gl.uniform2f(u.tail, tailPt.x, tailPt.y);
          gl.uniform2f(u.wob, Rb * shiver, Rb * 0.06 * Math.sin(Math.PI * e));
          gl.uniform3f(u.sheen, mouse.x, mouse.y, sheenAmt);
          gl.uniform1f(u.shade, 0.42 * Math.sqrt(Rb / Math.max(R0, 1)));
          gl.uniform4fv(u.hits, hits);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
        if (e > 0 && e < 1) busy = true;                 // the melting lobes are alive
        cv.dataset.cleared = "0";
      } else if (cv.dataset.cleared !== "1") {
        gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
        cv.dataset.cleared = "1";
      }

      // ---- the ball
      if (nowBall !== isBall) {
        isBall = nowBall;
        root.classList.toggle("has-sunball", isBall);
        if (isBall) { bs = 1; bv = 0; } else drainAll();
      }
      if (isBall && mouse.seen) {
        // absorbed into a control, or sized for what the pointer is over (smaller over text, gone over a "view" ring)
        const c = cursorEl?.classList;
        const want = pourEl ? 0 : c?.contains("is-view") || c?.contains("is-close") ? 0 : c?.contains("is-text") ? 0.4 : 1;
        bv += ((want - bs) * 420 - bv * 26) * dt;
        bs += bv * dt;
        if (Math.abs(want - bs) > 0.002 || Math.abs(bv) > 0.01) busy = true;
        const speed = Math.hypot(pos.vx, pos.vy);
        const st = Math.min(speed / 2600, 0.4);
        const s = Math.max(bs, 0);
        el.style.opacity = s > 0.01 ? "1" : "0";
        el.style.transform = `translate3d(${pos.x - BALL / 2}px, ${pos.y - BALL / 2}px, 0) rotate(${Math.atan2(pos.vy, pos.vx)}rad) scale(${s * (1 + st)}, ${s * (1 - st * 0.45)})`;
      } else {
        el.style.opacity = "0";
      }

      if (busy) kick();
    };
    function kick() { if (!raf) raf = requestAnimationFrame(draw); }

    // ---- the pour: the control fills from where the ball went in, and drains back out where it left
    function place(dot: HTMLElement, rect: DOMRect, x: number, y: number) {
      const fx = x - rect.left, fy = y - rect.top;
      const rr = Math.hypot(Math.max(fx, rect.width - fx), Math.max(fy, rect.height - fy)) + 2;
      dot.style.left = `${fx - rr}px`; dot.style.top = `${fy - rr}px`;
      dot.style.width = dot.style.height = `${rr * 2}px`;
    }
    function pourIn(target: Element, x: number, y: number) {
      pourEl = target;
      let f = fills.get(target);
      const rect = target.getBoundingClientRect();
      if (!f) {
        const span = document.createElement("span");
        span.className = "sun-fill";
        span.setAttribute("aria-hidden", "true");
        const dot = document.createElement("i");
        span.appendChild(dot);
        target.insertBefore(span, target.firstChild);
        target.classList.add("is-sunfill");
        gsap.set(dot, { scale: 0 });
        place(dot, rect, x, y);
        f = { span, dot, tw: null };
        fills.set(target, f);
      } else if (Number(gsap.getProperty(f.dot, "scale")) < 0.05) {
        place(f.dot, rect, x, y);
      }
      f.tw?.kill();
      f.tw = gsap.to(f.dot, { scale: 1, duration: 0.62, ease: "power3.out" });
      kick();
    }
    function pourOut(target: Element, x: number, y: number, fast = false) {
      if (pourEl === target) pourEl = null;
      const f = fills.get(target);
      if (!f) return;
      // a full fill can drain towards wherever the pointer left; a partial one shrinks back where it started
      if (Number(gsap.getProperty(f.dot, "scale")) > 0.98) place(f.dot, target.getBoundingClientRect(), x, y);
      f.tw?.kill();
      f.tw = gsap.to(f.dot, {
        scale: 0, duration: fast ? 0.2 : 0.42, ease: "power2.inOut",
        onComplete: () => { f.span.remove(); target.classList.remove("is-sunfill"); fills.delete(target); },
      });
      kick();
    }
    function drainAll() { fills.forEach((_, t) => pourOut(t, mouse.x, mouse.y, true)); }
    const fillAt = (t: Element | null) => {
      const c = t?.closest?.(FILL) ?? null;
      return c && !c.classList.contains("is-active") ? c : null;
    };
    function retarget(t: Element | null, x: number, y: number) {
      if (!isBall) return;
      const next = fillAt(t);
      if (next === pourEl) return;
      if (pourEl) pourOut(pourEl, x, y);
      if (next) pourIn(next, x, y);
    }

    // ---- input
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerType !== "mouse" && !fine) return;
      mouse.x = ev.clientX; mouse.y = ev.clientY;
      if (!mouse.seen) { mouse.seen = true; if (progress() >= 1) { pos.x = mouse.x; pos.y = mouse.y; } }
      kick();
    };
    const onOver = (ev: PointerEvent) => retarget(ev.target as Element | null, ev.clientX, ev.clientY);
    const onLeaveDoc = () => { mouse.seen = false; if (pourEl) pourOut(pourEl, mouse.x, mouse.y); el.style.opacity = "0"; kick(); };
    // scrolling moves things under a pointer that stands still: check what it is over now
    let scrollCheck = 0;
    const onScroll = () => {
      kick();
      if (!isBall || !mouse.seen || scrollCheck) return;
      scrollCheck = requestAnimationFrame(() => { scrollCheck = 0; retarget(document.elementFromPoint(mouse.x, mouse.y), mouse.x, mouse.y); });
    };
    const onShot = (ev: Event) => {
      const { x, y, power } = (ev as CustomEvent<{ x: number; y: number; power: number }>).detail;
      const r = host.getBoundingClientRect();
      const R0 = r.width * 0.47, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (progress() > 0.08 || Math.hypot(x - cx, y - cy) > R0 * 1.6) return;
      let slot = 0, oldest = -1;
      for (let i = 0; i < 4; i++) {
        const score = hits[i * 4 + 2] <= 0.001 ? 1e6 : hits[i * 4 + 3];
        if (score > oldest) { oldest = score; slot = i; }
      }
      hits.set([x - cx, y - cy, Math.min(0.6 + power * 0.3, 1.4), 0], slot * 4);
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
      cancelAnimationFrame(scrollCheck);
      fills.forEach((f, t) => { f.tw?.kill(); f.span.remove(); t.classList.remove("is-sunfill"); });
      fills.clear();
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
      el.style.opacity = "0";
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      cv.remove();
    };
  }, [area, sun, motionOn]);

  return createPortal(<div className="sun-ball" aria-hidden="true" ref={ball} />, document.body);
}
