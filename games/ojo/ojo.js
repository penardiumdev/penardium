(() => {
'use strict';

/* ───────────────────────── constants & theme ───────────────────────── */

const W = 600;                       // logical stage size
const TAU = Math.PI * 2;
const MINUS = '−';
const NAMES = ['Segundo', 'Centro', 'Calco', 'Velocidad', 'Cambio'];
const EPOCH = Date.UTC(2026, 0, 1);  // Ojo #1
const STRIP_TOP = 452;               // reveal strip starts here
const DISPLAY = "'Archivo Black', 'Arial Black', sans-serif";
const TEXT = "'Inter Tight', system-ui, sans-serif";
const font = (weight, size, family = TEXT) => `${weight} ${size}px ${family}`;

const C = {};
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
function readTheme() {
  Object.assign(C, darkQuery.matches ? {
    paper: '#0f0f0e', ink: '#ecebe6', soft: 'rgba(236,235,230,.7)', mute: '#7d7c77',
    line: 'rgba(236,235,230,.16)', faint: 'rgba(236,235,230,.08)',
    red: '#f2584d', blue: '#5b7cf0', yellow: '#f2c14e', green: '#3fb37f',
  } : {
    paper: '#f5f4f0', ink: '#141414', soft: 'rgba(20,20,20,.68)', mute: '#8a8984',
    line: 'rgba(20,20,20,.14)', faint: 'rgba(20,20,20,.06)',
    red: '#e0483e', blue: '#3456d8', yellow: '#efb622', green: '#2f9e6b',
  });
}
readTheme();
darkQuery.addEventListener('change', readTheme);

/* ───────────────────────── utilities ───────────────────────── */

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(seed) {
  const f = mulberry32(seed);
  f.range = (a, b) => a + f() * (b - a);
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toScore = v => Math.round(clamp(v, 0, 100));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const trimNum = v => String(+v.toFixed(2));
const $ = s => document.querySelector(s);

function wrapText(c, text, x, y, maxW, lh) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (line && c.measureText(test).width > maxW) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => c.fillText(l, x, y + i * lh));
  return lines.length;
}

function pill(c, cx, cy, w, h) {
  const r = h / 2, x = cx - w / 2, y = cy - h / 2;
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.arc(x + w - r, cy, r, -Math.PI / 2, Math.PI / 2);
  c.lineTo(x + r, y + h);
  c.arc(x + r, cy, r, Math.PI / 2, Math.PI * 1.5);
  c.closePath();
  c.fill();
}

function cross(c, x, y, s, color, lw = 3) {
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - s, y - s); c.lineTo(x + s, y + s);
  c.moveTo(x + s, y - s); c.lineTo(x - s, y + s);
  c.stroke();
}

function ring(c, x, y, r, color, dashed, lw = 3) {
  c.save();
  c.strokeStyle = color; c.lineWidth = lw;
  if (dashed) c.setLineDash([8, 7]);
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  c.restore();
}

function strokeLines(c, lines, color, lw) {
  c.strokeStyle = color; c.lineWidth = lw;
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const l of lines) {
    if (!l.length) continue;
    c.beginPath();
    c.moveTo(l[0][0], l[0][1]);
    if (l.length === 1) c.lineTo(l[0][0] + 0.01, l[0][1]);
    for (let i = 1; i < l.length; i++) c.lineTo(l[i][0], l[i][1]);
    c.stroke();
  }
}

function hint(c, text, y = 562) {
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillStyle = C.mute; c.font = font(500, 15);
  c.fillText(text, W / 2, y);
}

/* ───────────────────────── date & seed ───────────────────────── */

const now0 = new Date();
const Y = now0.getFullYear(), M = now0.getMonth() + 1, D = now0.getDate();
const DATE_KEY = `${Y}-${String(M).padStart(2, '0')}-${String(D).padStart(2, '0')}`;
const DAY_NUM = Math.round((Date.UTC(Y, M - 1, D) - EPOCH) / 864e5) + 1;
const DAILY_SEED = Y * 10000 + M * 100 + D;
const DATE_LABEL = now0.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });

/* ───────────────────────── canvas & app state ───────────────────────── */

const stage = $('#stage');
const canvas = $('#canvas');
const ctx = canvas.getContext('2d');
let scale = 1;

function resize() {
  const size = stage.clientWidth;
  if (!size) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  scale = canvas.width / W;
}
new ResizeObserver(resize).observe(stage);

function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * W };
}

const app = {
  mode: 'daily',
  seed: DAILY_SEED,
  gi: 0,
  phase: 'card',     // card | play | reveal | results
  game: null,
  result: null,
  scores: [],
  changedAt: 0,
};

const guarded = () => performance.now() - app.changedAt < 300;

function setPhase(p) {
  app.phase = p;
  app.changedAt = performance.now();
  updateControls();
  updateProgress();
}

function finish(score, line) {
  if (app.phase !== 'play') return;
  app.result = { score: toScore(score), line };
  app.scores[app.gi] = app.result.score;
  setPhase('reveal');
}

/* ───────────────────────── 1. Segundo ───────────────────────── */

function Segundo(rng) {
  const target = Math.round(rng.range(3, 12) * 10) / 10;
  let stage = 'ready', t0 = 0, elapsed = 0;

  function press(now) {
    if (stage === 'ready') {
      stage = 'running';
      t0 = now;
      app.changedAt = now;  // same 300 ms guard as a screen change
    } else {
      stop(now);
    }
  }

  function stop(now) {
    elapsed = (now - t0) / 1000;
    const d = elapsed - target;
    const error = Math.abs(d) / target;
    const tail = Math.abs(d) < 0.005 ? 'right on time.' : `${Math.abs(d).toFixed(2)} s ${d < 0 ? 'early' : 'late'}.`;
    finish(100 * (1 - error / 0.25), `You stopped at ${elapsed.toFixed(2)} s, ${tail}`);
  }

  return {
    id: 'segundo',
    name: 'Segundo',
    card: `Start a hidden clock, then click again when exactly ${target.toFixed(1)} seconds have passed.`,
    start() { stage = 'ready'; },
    down(p, now) { press(now); },
    key(now) { press(now); },
    draw(c) {
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = C.ink; c.font = font(400, 150, DISPLAY);
      c.fillText(target.toFixed(1), W / 2, 315);
      c.fillStyle = C.soft; c.font = font(500, 20);
      c.fillText('seconds', W / 2, 362);
      if (stage === 'ready') {
        c.fillStyle = C.ink;
        pill(c, W / 2, 470, 220, 54);
        c.fillStyle = C.paper; c.font = font(600, 17); c.textBaseline = 'middle';
        c.fillText('Click to start clock', W / 2, 471);
      } else {
        hint(c, 'click anywhere to stop');
      }
    },
    drawReveal(c) {
      const d = elapsed - target;
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = C.ink; c.font = font(400, 84, DISPLAY);
      c.fillText(`${d < 0 ? MINUS : '+'}${Math.abs(d).toFixed(2)} s`, W / 2, 175);

      // timeline
      const x0 = 60, x1 = 540, y = 320;
      const max = Math.max(target, elapsed) * 1.12;
      const X = t => x0 + (t / max) * (x1 - x0);

      c.strokeStyle = C.line; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
      c.fillStyle = C.mute; c.font = font(500, 11);
      const step = max > 10 ? 2 : 1;
      for (let s = 0; s <= max; s += step) {
        c.fillRect(X(s) - 0.5, y - 4, 1, 8);
        c.fillText(String(s), X(s), y + 40);
      }

      c.fillStyle = C.blue;
      c.fillRect(x0, y - 8, X(elapsed) - x0, 16);
      c.font = font(600, 14);
      c.fillText(`you ${elapsed.toFixed(2)}`, X(elapsed), y + 66);

      c.fillStyle = C.red;
      c.fillRect(X(target) - 1.5, y - 40, 3, 72);
      c.fillText(`target ${target.toFixed(1)}`, X(target), y - 52);
    },
  };
}

/* ───────────────────────── 2. Centro ───────────────────────── */

function Centro(rng) {
  const type = rng.pick(['blob', 'letter', 'crescent']);
  const cx = 300 + rng.range(-12, 12);
  const cy = 270 + rng.range(-10, 10);
  let paint;

  if (type === 'blob') {
    const a1 = rng.range(0.10, 0.22), a2 = rng.range(0.08, 0.18), a3 = rng.range(0.05, 0.11);
    const p1 = rng.range(0, TAU), p2 = rng.range(0, TAU), p3 = rng.range(0, TAU);
    const pts = [];
    for (let i = 0; i < 180; i++) {
      const t = i / 180 * TAU;
      const r = 125 * (1 + a1 * Math.sin(2 * t + p1) + a2 * Math.sin(3 * t + p2) + a3 * Math.sin(5 * t + p3));
      pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
    }
    paint = c => {
      c.beginPath();
      pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
      c.closePath(); c.fill();
    };
  } else if (type === 'letter') {
    const ch = rng.pick([...'RJGKFP&?']);
    paint = c => {
      c.font = `360px ${DISPLAY}`;
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      const m = c.measureText(ch);
      const x = cx - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
      const y = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      c.fillText(ch, x, y);
    };
  } else {
    const a = rng.range(0, TAU);
    const ox = cx + 88 * Math.cos(a), oy = cy + 88 * Math.sin(a);
    paint = c => {
      c.save();
      c.beginPath(); c.arc(cx, cy, 160, 0, TAU); c.clip();
      c.beginPath();
      c.arc(cx, cy, 160, 0, TAU);
      c.moveTo(ox + 138, oy);
      c.arc(ox, oy, 138, 0, TAU);
      c.fill('evenodd');
      c.restore();
    };
  }

  let centroid = null, area = 0, outside = false, tap = null;

  function measure() {
    const off = document.createElement('canvas');
    off.width = off.height = W * 2;
    const o = off.getContext('2d', { willReadFrequently: true });
    o.scale(2, 2);
    o.fillStyle = '#000';
    paint(o);
    const data = o.getImageData(0, 0, off.width, off.height).data;
    let sx = 0, sy = 0, n = 0;
    for (let y = 0, i = 3; y < off.height; y++) {
      for (let x = 0; x < off.width; x++, i += 4) {
        if (data[i] > 127) { sx += x; sy += y; n++; }
      }
    }
    centroid = { x: (sx / n + 0.5) / 2, y: (sy / n + 0.5) / 2 };
    area = n / 4;
    const px = Math.floor(centroid.x * 2), py = Math.floor(centroid.y * 2);
    outside = data[(py * off.width + px) * 4 + 3] <= 127;
  }

  return {
    id: 'centro',
    name: 'Centro',
    card: 'A shape will appear. Click the spot where it would balance on a fingertip.',
    start() { measure(); },
    down(p) {
      tap = p;
      const error = dist(p.x, p.y, centroid.x, centroid.y) / Math.sqrt(area);
      let line = `Off by ${Math.round(error * 100)}% of the shape's size.`;
      if (outside) line += ' Its balance point is outside the shape!';
      finish(100 * (1 - error / 0.4), line);
    },
    draw(c) {
      c.fillStyle = C.blue;
      paint(c);
      hint(c, 'click the balance point');
    },
    drawReveal(c) {
      c.save(); c.globalAlpha = 0.45; c.fillStyle = C.blue; paint(c); c.restore();
      c.save();
      c.strokeStyle = C.ink; c.lineWidth = 2; c.setLineDash([6, 6]);
      c.beginPath(); c.moveTo(tap.x, tap.y); c.lineTo(centroid.x, centroid.y); c.stroke();
      c.restore();
      cross(c, tap.x, tap.y, 10, C.ink, 3.5);
      c.fillStyle = C.paper;
      c.beginPath(); c.arc(centroid.x, centroid.y, 10, 0, TAU); c.fill();
      c.fillStyle = C.red;
      c.beginPath(); c.arc(centroid.x, centroid.y, 7, 0, TAU); c.fill();
    },
  };
}

/* ───────────────────────── 3. Calco ───────────────────────── */

function calcoShape(rng) {
  const closed = pts => [...pts, pts[0]];
  const hard = rng() < 0.5;
  const kind = hard ? rng.pick(['star', 'zigzag', 'sine', 'arrow'])
                    : rng.pick(['line', 'square', 'triangle', 'circle']);
  switch (kind) {
    case 'line': {
      const L = rng.range(220, 380);
      return [[[-L / 2, 0], [L / 2, 0]]];
    }
    case 'square': {
      const h = rng.range(150, 260) / 2;
      return [closed([[-h, -h], [h, -h], [h, h], [-h, h]])];
    }
    case 'triangle': {
      const pts = [];
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + i * TAU / 3 + rng.range(-0.18, 0.18);
        const r = rng.range(130, 170);
        pts.push([r * Math.cos(a), r * Math.sin(a)]);
      }
      return [closed(pts)];
    }
    case 'circle': {
      const r = rng.range(70, 150), pts = [];
      for (let i = 0; i < 72; i++) pts.push([r * Math.cos(i / 72 * TAU), r * Math.sin(i / 72 * TAU)]);
      return [closed(pts)];
    }
    case 'star': {
      const n = rng() < 0.5 ? 5 : 6;
      const R = rng.range(150, 170), r = R * rng.range(0.38, 0.5), pts = [];
      for (let i = 0; i < n * 2; i++) {
        const a = -Math.PI / 2 + i * Math.PI / n, k = i % 2 ? r : R;
        pts.push([k * Math.cos(a), k * Math.sin(a)]);
      }
      return [closed(pts)];
    }
    case 'zigzag': {
      const k = 3 + Math.floor(rng() * 3), pts = [];
      for (let i = 0; i <= k; i++) {
        const y = (i % 2 ? 1 : -1) * rng.range(50, 110) / 2;
        pts.push([-200 + 400 * i / k, y]);
      }
      return [pts];
    }
    case 'sine': {
      const A = rng.range(50, 90), P = rng.range(1.2, 2.4), ph = rng.range(0, TAU), pts = [];
      for (let i = 0; i <= 90; i++) {
        const t = i / 90;
        pts.push([-200 + 400 * t, A * Math.sin(t * P * TAU + ph)]);
      }
      return [pts];
    }
    default: // arrow
      return [[[-170, 0], [170, 0]], [[95, -65], [170, 0], [95, 65]]];
  }
}

function resample(lines, step = 4) {
  const out = [];
  for (const l of lines) {
    if (!l.length) continue;
    out.push([l[0][0], l[0][1]]);
    let carry = 0;
    for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1], [bx, by] = l[i];
      const seg = Math.hypot(bx - ax, by - ay);
      let d = step - carry;
      while (d <= seg) {
        out.push([ax + (bx - ax) * d / seg, ay + (by - ay) * d / seg]);
        d += step;
      }
      carry = seg - (d - step);
    }
  }
  return out;
}

function meanOf(pts) {
  let x = 0, y = 0;
  for (const p of pts) { x += p[0]; y += p[1]; }
  return [x / pts.length, y / pts.length];
}

function meanNearest(A, B) {
  let sum = 0;
  for (const [ax, ay] of A) {
    let best = Infinity;
    for (const [bx, by] of B) {
      const d = (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
      if (d < best) best = d;
    }
    sum += Math.sqrt(best);
  }
  return sum / A.length;
}

function Calco(rng) {
  const rot = rng.range(0, TAU), cos = Math.cos(rot), sin = Math.sin(rot);
  const ox = 300 + rng.range(-10, 10), oy = 275 + rng.range(-10, 10);
  const target = calcoShape(rng).map(l => l.map(([x, y]) => [
    ox + 0.85 * (x * cos - y * sin),
    oy + 0.85 * (x * sin + y * cos),
  ]));

  let stage = 'show', t0 = 0, strokes = [], current = null, offset = [0, 0];

  const g = {
    id: 'calco',
    name: 'Calco',
    card: "A shape appears for 3 seconds. Then draw it from memory. Shape and size count; position doesn't.",
    get stage() { return stage; },
    start(now) { t0 = now; stage = 'show'; },
    down(p, now, e) {
      if (stage !== 'draw') return;
      canvas.setPointerCapture(e.pointerId);
      current = [[p.x, p.y]];
      strokes.push(current);
    },
    move(p) {
      if (!current) return;
      const last = current[current.length - 1];
      if (dist(p.x, p.y, last[0], last[1]) > 2) current.push([p.x, p.y]);
    },
    up() { current = null; },
    clear() { strokes = []; current = null; },
    done() {
      if (!strokes.length) return;
      const A = resample(target), B = resample(strokes);
      const ma = meanOf(A), mb = meanOf(B);
      const Ac = A.map(([x, y]) => [x - ma[0], y - ma[1]]);
      const Bc = B.map(([x, y]) => [x - mb[0], y - mb[1]]);
      const chamfer = (meanNearest(Ac, Bc) + meanNearest(Bc, Ac)) / 2;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of A) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const error = chamfer / Math.hypot(x1 - x0, y1 - y0);
      offset = [mb[0] - ma[0], mb[1] - ma[1]];
      finish(100 * (1 - error / 0.15),
        `Average gap: ${(error * 100).toFixed(1)}% of the shape's size. The original is in red.`);
    },
    draw(c, now) {
      if (stage === 'show') {
        const el = (now - t0) / 1000;
        if (el >= 3) {
          stage = 'draw';
          app.changedAt = now;
          updateControls();
        } else {
          strokeLines(c, target, C.ink, 9);
          c.fillStyle = C.faint; c.fillRect(0, W - 6, W, 6);
          c.fillStyle = C.red; c.fillRect(0, W - 6, W * (1 - el / 3), 6);
          return;
        }
      }
      if (!strokes.length) {
        c.textAlign = 'center'; c.fillStyle = C.mute; c.font = font(500, 15);
        c.fillText('now draw it from memory', W / 2, 48);
      }
      strokeLines(c, strokes, C.ink, 5);
    },
    drawReveal(c) {
      strokeLines(c, strokes, C.ink, 5);
      c.save();
      c.globalAlpha = 0.85;
      c.translate(offset[0], offset[1]);
      strokeLines(c, target, C.red, 4);
      c.restore();
    },
  };
  return g;
}

/* ───────────────────────── 4. Velocidad ───────────────────────── */

const TUNNEL = false;  // optional harder version: a block hides part of the trip

function Velocidad(rng) {
  const speed = Math.round(rng.range(2, 9) * 10) / 10;
  const pxPerSec = speed * 50;
  const DOT_Y = 340, X0 = 20, R = 13;
  let stage = 'run', t0 = 0, guess = 0;

  function ruler(c) {
    const y = 110;
    c.fillStyle = C.faint;
    for (let i = 0; i <= 12; i++) c.fillRect(i * 50 - 0.5, y, 1, W - y);
    c.fillStyle = C.ink;
    c.fillRect(0, y - 1, W, 2);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = font(500, 13);
    for (let i = 0; i <= 12; i++) {
      c.fillRect(i * 50 - 1, y - 10, 2, 10);
      if (i >= 1 && i <= 11) c.fillText(String(i), i * 50, y - 18);
    }
    // "1 unit" bracket
    c.strokeStyle = C.red; c.lineWidth = 2; c.lineCap = 'butt';
    c.beginPath();
    c.moveTo(51, 120); c.lineTo(51, 128); c.lineTo(99, 128); c.lineTo(99, 120);
    c.stroke();
    c.fillStyle = C.red; c.font = font(600, 12);
    c.fillText('1 unit', 75, 146);
  }

  return {
    id: 'velo',
    name: 'Velocidad',
    card: 'One unit is one tick on the ruler. A dot will cross the screen. Guess its speed in units per second.',
    get stage() { return stage; },
    start(now) { t0 = now; stage = 'run'; },
    submit(raw) {
      const v = parseFloat(String(raw).trim().replace(',', '.'));
      if (!(v > 0)) return false;
      guess = v;
      const error = Math.abs(Math.log(guess / speed));
      finish(100 * (1 - error / Math.LN2),
        `Actual speed: ${speed.toFixed(1)} units per second. You said ${trimNum(guess)}.`);
      return true;
    },
    draw(c, now) {
      ruler(c);
      if (stage === 'run') {
        const el = (now - t0) / 1000;
        const x = el < 0.7 ? X0 : X0 + (el - 0.7) * pxPerSec;
        if (x - R > W) {
          stage = 'ask';
          app.changedAt = now;
          updateControls();
        } else {
          c.fillStyle = C.red;
          c.beginPath(); c.arc(x, DOT_Y, R, 0, TAU); c.fill();
          if (TUNNEL) { c.fillStyle = C.ink; c.fillRect(220, DOT_Y - 60, 160, 120); }
          return;
        }
      }
      const touched = veloInput.classList.contains('touched');
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = C.ink; c.font = font(400, 130, DISPLAY);
      c.fillText(touched ? (+veloInput.value).toFixed(1) : '?', W / 2, 380);
      c.fillStyle = C.soft; c.font = font(500, 17);
      c.fillText(touched ? 'units per second' : 'drag the slider to set the speed', W / 2, 428);
    },
    drawReveal(c) {
      ruler(c);
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = C.ink; c.font = font(400, 130, DISPLAY);
      c.fillText(speed.toFixed(1), W / 2, 345);
      c.fillStyle = C.soft; c.font = font(500, 18);
      c.fillText(`units per second · you said ${trimNum(guess)}`, W / 2, 395);
    },
  };
}

/* ───────────────────────── 5. Cambio ───────────────────────── */

const PALETTE = ['red', 'blue', 'yellow', 'green', 'ink'];

function drawPiece(c, s) {
  const { x, y, r } = s;
  c.fillStyle = C[s.color];
  c.beginPath();
  if (s.type === 'circle') {
    c.arc(x, y, r, 0, TAU);
  } else if (s.type === 'square') {
    const h = r * 0.86;
    c.rect(x - h, y - h, 2 * h, 2 * h);
  } else if (s.type === 'triangle') {
    const k = r * 1.15;
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + i * TAU / 3;
      i ? c.lineTo(x + k * Math.cos(a), y + k * Math.sin(a)) : c.moveTo(x + k * Math.cos(a), y + k * Math.sin(a));
    }
    c.closePath();
  } else {
    const d = r * 1.12;
    c.moveTo(x, y - d); c.lineTo(x + d, y); c.lineTo(x, y + d); c.lineTo(x - d, y);
    c.closePath();
  }
  c.fill();
}

function Cambio(rng) {
  const types = ['circle', 'square', 'triangle', 'diamond'];
  const shapes = [];
  for (let tries = 0; tries < 5000 && shapes.length < 26; tries++) {
    const s = { x: rng.range(50, 550), y: rng.range(80, 550), r: rng.range(17, 29), type: rng.pick(types), color: rng.pick(PALETTE) };
    if (shapes.every(o => dist(o.x, o.y, s.x, s.y) - o.r - s.r >= 26)) shapes.push(s);
  }
  const target = rng.pick(shapes.filter(s => s.y < 410));
  const change = rng.pick(['color', 'gone', 'move']);
  let after = null;
  if (change === 'color') {
    after = { ...target, color: rng.pick(PALETTE.filter(c => c !== target.color)) };
  } else if (change === 'move') {
    after = { ...target };
    for (let i = 0; i < 60; i++) {
      const a = rng.range(0, TAU);
      const nx = target.x + 55 * Math.cos(a), ny = target.y + 55 * Math.sin(a);
      if (nx >= 50 && nx <= 550 && ny >= 80 && ny <= 420) { after.x = nx; after.y = ny; break; }
      if (i === 59) { after.x = target.x < 300 ? target.x + 55 : target.x - 55; }
    }
  }
  const picA = shapes;
  const picB = shapes.flatMap(s => s === target ? (after ? [after] : []) : [s]);

  let t0 = 0, foundAt = 0, timedOut = false;
  const wrong = [];

  function describe() {
    if (change === 'color') return `It changed from ${target.color === 'ink' ? 'ink' : target.color} to ${after.color}.`;
    return change === 'gone' ? 'It disappeared.' : 'It moved.';
  }

  return {
    id: 'cambio',
    name: 'Cambio',
    card: 'Two versions of a picture flicker back and forth. One thing is different. Click it as fast as you can.',
    start(now) { t0 = now; },
    down(p, now) {
      const hit = dist(p.x, p.y, target.x, target.y) <= target.r + 18 ||
                  (after && dist(p.x, p.y, after.x, after.y) <= after.r + 18);
      if (!hit) { wrong.push(p); return; }
      foundAt = (now - t0) / 1000;
      const n = wrong.length;
      const taps = n === 0 ? 'no wrong taps' : `${n} wrong tap${n === 1 ? '' : 's'}`;
      finish(100 - Math.max(0, foundAt - 2) / 28 * 100 - 10 * n,
        `Found in ${foundAt.toFixed(1)} s with ${taps}. ${describe()}`);
    },
    draw(c, now) {
      const ms = now - t0;
      if (ms >= 30000) {
        timedOut = true;
        finish(0, `Time's up: 30 s passed. ${describe()}`);
        return;
      }
      const phase = ms % 1340;
      const pic = phase < 560 ? picA : phase < 670 ? null : phase < 1230 ? picB : null;
      if (pic) pic.forEach(s => drawPiece(c, s));
      for (const w of wrong) cross(c, w.x, w.y, 9, C.red, 3);
      c.textAlign = 'right'; c.textBaseline = 'alphabetic';
      c.fillStyle = C.ink; c.font = font(600, 16);
      c.fillText((ms / 1000).toFixed(1) + ' s', 576, 40);
    },
    drawReveal(c) {
      picB.forEach(s => drawPiece(c, s));
      for (const w of wrong) cross(c, w.x, w.y, 9, C.mute, 3);
      ring(c, target.x, target.y, target.r + 14, C.red, true);
      if (change === 'move') ring(c, after.x, after.y, after.r + 14, C.red, false);
    },
  };
}

const GAMES = [Segundo, Centro, Calco, Velocidad, Cambio];

/* ───────────────────────── screens ───────────────────────── */

function drawCard(c) {
  const g = app.game;
  c.textBaseline = 'alphabetic';
  c.fillStyle = C.mute; c.font = font(500, 14);
  c.textAlign = 'left';
  c.fillText(`${app.gi + 1} / 5`, 32, 48);
  c.textAlign = 'right';
  c.fillText(app.mode === 'daily' ? `Ojo #${DAY_NUM}` : 'Unlimited', 568, 48);

  c.textAlign = 'center';
  c.fillStyle = C.ink; c.font = font(400, 64, DISPLAY);
  c.fillText(g.name, W / 2, 240);
  c.fillStyle = C.soft; c.font = font(400, 19);
  wrapText(c, g.card, W / 2, 292, 420, 28);

  c.fillStyle = C.ink;
  pill(c, W / 2, 470, 196, 54);
  c.fillStyle = C.paper; c.font = font(600, 17); c.textBaseline = 'middle';
  c.fillText('Click to start', W / 2, 471);
}

function drawStrip(c) {
  const r = app.result;
  c.fillStyle = C.paper;
  c.fillRect(0, STRIP_TOP, W, W - STRIP_TOP);
  c.fillStyle = C.line;
  c.fillRect(0, STRIP_TOP, W, 1);

  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillStyle = C.ink; c.font = font(400, 46, DISPLAY);
  c.fillText('+' + r.score, 32, 524);

  c.font = font(500, 17);
  wrapText(c, r.line, 196, 500, 372, 24);
  c.fillStyle = C.mute; c.font = font(500, 14);
  c.fillText(app.gi === 4 ? 'See results  →' : 'Click to continue  →', 196, 568);
}

function frame(now) {
  if (app.phase !== 'results' && canvas.width) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, W, W);
    if (app.phase === 'card') drawCard(ctx);
    else if (app.phase === 'play') app.game.draw(ctx, now);
    else if (app.phase === 'reveal') { app.game.drawReveal(ctx); drawStrip(ctx); }
  }
  requestAnimationFrame(frame);
}

/* ───────────────────────── flow ───────────────────────── */

function loadGame(i) {
  app.gi = i;
  app.game = GAMES[i](makeRng(app.seed + i * 1013));
  app.result = null;
  setPhase('card');
}

function startRun(mode) {
  app.mode = mode;
  app.seed = mode === 'daily' ? DAILY_SEED : Math.floor(Math.random() * 2 ** 31);
  app.scores = [];
  stopCountdown();
  $('#results').hidden = true;
  stage.hidden = false;
  updateHeader();
  loadGame(0);
}

function next() {
  if (app.gi < 4) loadGame(app.gi + 1);
  else showResults();
}

function beginPlay() {
  app.game.start(performance.now());
  setPhase('play');
}

const storeKey = 'ojo:' + DATE_KEY;
function loadDaily() {
  try { return JSON.parse(localStorage.getItem(storeKey)); } catch { return null; }
}
function saveDaily(scores) {
  try { localStorage.setItem(storeKey, JSON.stringify(scores)); } catch {}
}

const SHARE_URL = 'https://penardium.com/games/ojo.html';
let shareText = '';

function showResults(scores = app.scores) {
  if (app.mode === 'daily' && !loadDaily()) saveDaily(scores);
  app.scores = scores;
  app.phase = 'results';
  app.gi = 5;
  updateControls();
  updateProgress();
  stage.hidden = true;

  const total = scores.reduce((a, b) => a + b, 0);
  const head = app.mode === 'daily' ? `Ojo #${DAY_NUM}` : 'Ojo · unlimited';
  $('#res-kicker').textContent = app.mode === 'daily' ? `Ojo #${DAY_NUM} · ${DATE_LABEL}` : 'Unlimited run';
  $('#res-total').textContent = total;

  const bars = $('#res-bars');
  bars.innerHTML = '';
  scores.forEach((s, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${NAMES[i]}</span><span class="track"><span class="fill"></span></span><span class="num">${s}</span>`;
    bars.appendChild(li);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      li.querySelector('.fill').style.width = s + '%';
    }));
  });

  const lines = scores.map((s, i) => {
    const n = Math.round(s / 10);
    return `${NAMES[i].padEnd(10)}${'█'.repeat(n)}${'░'.repeat(10 - n)} ${s}`;
  });
  shareText = `${head} — ${total}/500\n${lines.join('\n')}\n${SHARE_URL}`;

  $('#res-again').textContent = app.mode === 'daily' ? 'Play unlimited' : 'Play again';
  const note = $('#res-note');
  if (app.mode === 'daily') {
    note.innerHTML = 'New puzzle tomorrow &middot; <span class="countdown" id="res-countdown"></span>' +
      '<br>Unlimited mode has fresh puzzles any time.';
    startCountdown();
  } else {
    stopCountdown();
    note.textContent = 'Unlimited puzzles are random and not saved.';
  }
  $('#results').hidden = false;
}

/* countdown to the next daily puzzle (local midnight) */
let countdownTimer = 0;
function stopCountdown() { clearInterval(countdownTimer); countdownTimer = 0; }
function startCountdown() {
  stopCountdown();
  const midnight = new Date(Y, M - 1, D + 1).getTime();
  const tick = () => {
    const left = midnight - Date.now();
    if (left <= 0) { stopCountdown(); location.reload(); return; }
    const s = Math.floor(left / 1000);
    const pad = n => String(n).padStart(2, '0');
    const el = $('#res-countdown');
    if (el) el.textContent = `next one in ${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  };
  tick();
  countdownTimer = setInterval(tick, 1000);
}

/* ───────────────────────── chrome: header, progress, controls ───────────────────────── */

function updateHeader() {
  $('#meta').textContent = app.mode === 'daily' ? `#${DAY_NUM} · ${DATE_LABEL}` : 'unlimited';
  $('#mode-daily').classList.toggle('active', app.mode === 'daily');
  $('#mode-unlimited').classList.toggle('active', app.mode === 'unlimited');
}

const progress = $('#progress');
NAMES.forEach(n => {
  const li = document.createElement('li');
  li.innerHTML = `${n}<span class="pts"></span>`;
  progress.appendChild(li);
});

function updateProgress() {
  [...progress.children].forEach((li, i) => {
    const done = i < app.gi || (i === app.gi && app.phase === 'reveal');
    li.classList.toggle('done', done);
    li.classList.toggle('current', i === app.gi && !done);
    li.querySelector('.pts').textContent = done && app.scores[i] != null ? app.scores[i] : '';
  });
}

const calcoControls = $('#controls-calco');
const veloControls = $('#controls-velo');
const veloInput = $('#velo-input');

function updateControls() {
  const g = app.game, playing = app.phase === 'play';
  calcoControls.hidden = !(playing && g.id === 'calco' && g.stage === 'draw');
  const showVelo = playing && g.id === 'velo' && g.stage === 'ask';
  if (showVelo && veloControls.hidden) {
    veloInput.value = '6.5';
    veloInput.classList.remove('touched');
    $('#velo-lock').disabled = true;
    veloControls.hidden = false;
  } else if (!showVelo) {
    veloControls.hidden = true;
  }
}

/* ───────────────────────── input ───────────────────────── */

canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (guarded()) return;
  const now = performance.now();
  if (app.phase === 'card') beginPlay();
  else if (app.phase === 'play') app.game.down && app.game.down(toLogical(e), now, e);
  else if (app.phase === 'reveal') next();
});

canvas.addEventListener('pointermove', e => {
  if (app.phase === 'play' && app.game.move) app.game.move(toLogical(e));
});

window.addEventListener('pointerup', () => {
  if (app.phase === 'play' && app.game.up) app.game.up();
});

window.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'BUTTON' || app.phase === 'results') return;
  e.preventDefault();
  if (guarded()) return;
  if (app.phase === 'card') beginPlay();
  else if (app.phase === 'reveal') next();
  else if (app.phase === 'play' && app.game.key) app.game.key(performance.now());
});

$('#calco-clear').addEventListener('click', e => { e.currentTarget.blur(); app.game.clear(); });
$('#calco-done').addEventListener('click', e => { e.currentTarget.blur(); if (!guarded()) app.game.done(); });

veloInput.addEventListener('input', () => {
  veloInput.classList.add('touched');
  $('#velo-lock').disabled = false;
});

veloControls.addEventListener('submit', e => {
  e.preventDefault();
  if (guarded() || !veloInput.classList.contains('touched')) return;
  if (app.game.submit(veloInput.value)) document.activeElement.blur();
});

$('#mode-daily').addEventListener('click', e => {
  e.currentTarget.blur();
  const saved = loadDaily();
  if (saved) { app.mode = 'daily'; updateHeader(); showResults(saved); }
  else startRun('daily');
});
$('#mode-unlimited').addEventListener('click', e => { e.currentTarget.blur(); startRun('unlimited'); });
$('#res-again').addEventListener('click', e => { e.currentTarget.blur(); startRun('unlimited'); });

$('#res-copy').addEventListener('click', async e => {
  const btn = e.currentTarget;
  try { await navigator.clipboard.writeText(shareText); }
  catch {
    // fallback for file:// or older browsers
    const ta = document.createElement('textarea');
    ta.value = shareText;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  btn.textContent = 'Copied';
  setTimeout(() => { btn.textContent = 'Copy result'; }, 1500);
});

/* ───────────────────────── boot ───────────────────────── */

const fontsReady = Promise.race([
  Promise.all([
    document.fonts.load(`360px 'Archivo Black'`),
    document.fonts.load(`500 16px 'Inter Tight'`),
  ]),
  new Promise(r => setTimeout(r, 2000)),
]).catch(() => {});

fontsReady.then(() => {
  resize();
  const saved = loadDaily();
  if (saved) {
    app.mode = 'daily';
    updateHeader();
    showResults(saved);
  } else {
    startRun('daily');
  }
  requestAnimationFrame(frame);
});

})();
