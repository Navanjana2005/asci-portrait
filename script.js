// Living ASCII Portrait v3: plain HTML + Canvas, no libraries, no build step.
// Welcome heart -> bloom reveal -> wind-blown hair that sheds petals, heartbeat pulse, eye sparkles, drifting hearts.
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const fx = document.getElementById('fx'), fg = fx.getContext('2d');
const hp = document.getElementById('heart'), cap = document.getElementById('cap'), btn = document.getElementById('go');
const music = document.getElementById('backgroundMusic');
const img = new Image();
let rt, first = true, started = false;

function playMusic() {
  music.play().catch(error => console.warn('Background music could not be played:', error));
}
playMusic();

let cols, rows, cw, chh, ox, oy, dw, dh, S, VW, VH, aw, ah, atlas, A, V, LB, Wt, T, cur, act;
let rev = false, t0 = 0, tEnd = 5, running = false;
let ft = 0, fw = 0, fu = 1, bt = 0, fst = 0, ba = 0, bv = 0, nextSp = 0, sp = null;
const NG = 14, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const P = [], eyes = [[.484, .345], [.595, .266]];
const px = c => Math.round((ox + c * cw) * S), py = r => Math.round((oy + r * chh) * S);
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const h32 = (i, s) => { let h = Math.imul(i ^ Math.imul(s, 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ h >>> 16) >>> 0; };
// lub-dub heartbeat, period 1.6s, returns 0..1
const beat = t => { const p = (t % 1.6) / 1.6; return Math.exp(-(((p - .08) * 14) ** 2)) + .7 * Math.exp(-(((p - .28) * 14) ** 2)); };

/* ---------- welcome screen: a glowing ASCII rose ---------- */
const HW = 50, HH = 27, CH = ' .:-=+*#%@';
function roseFrame(now) {
  if (started) return;
  const t = now / 1000, sw = 1.6 * Math.sin(t * .7), br = 1 + .05 * Math.sin(t * 1.1), cx = 25 + sw, cy = 9;
  const xs = y => 25 + sw * Math.max(0, HH - 1 - y) / (HH - 1 - cy);     // stem bends with the breeze
  let s = '';
  for (let y = 0; y < HH; y++) {
    let row = '', ty = 0;
    for (let x = 0; x < HW; x++) {
      let ch = ' ', k = 0;
      const u = x - cx, v = (y - cy) * 2, rr = Math.hypot(u, v) / 16 / br, th = Math.atan2(v, u), edge = 1 + .1 * Math.cos(5 * th + t * .4);
      if (rr < edge) {                                                    // petals: spiral arms + bright rim
        const n = .3 + .45 * (.5 + .5 * Math.sin(3 * th + 9 * rr - t * .5)) + .25 * (1 - rr) + .3 * sm(.8, 1, rr / edge);
        ch = CH[Math.min(9, Math.max(1, n * 9 | 0))];
      } else if (y > cy + 7 && Math.round(x - xs(y)) === 0) { ch = '|'; k = 1; }
      else if (y > cy + 7 && (Math.pow((x - (xs(21) - 5)) / 5, 2) + Math.pow((y - 21) / 1.4, 2) < 1 || Math.pow((x - (xs(19) + 5)) / 5, 2) + Math.pow((y - 19) / 1.4, 2) < 1)) { ch = ';'; k = 1; }
      else { const h = h32(y * HW + x, t * 3 | 0) & 255; ch = h < 2 ? '.' : h === 2 ? '*' : ' '; }   // twinkling glitter
      if (k !== ty) { row += k ? '<i>' : '</i>'; ty = k; }
      row += ch;
    }
    s += row + (ty ? '</i>' : '') + '\n';
  }
  hp.innerHTML = s; requestAnimationFrame(roseFrame);
}
requestAnimationFrame(roseFrame);
{ const msg = 'a little something, just for you.\nbecause you deserve a brighter day.', el = document.getElementById('hello'); let n = 0;
  const id = setInterval(() => { el.textContent = msg.slice(0, ++n) + (n < msg.length ? '_' : ''); if (n >= msg.length) clearInterval(id); }, 60); }

img.onload = () => { layout(); addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 150); }); };
img.src = 'image3.png';
btn.onclick = () => {
  if (started) return;
  playMusic();
  started = true; document.body.classList.add('go'); t0 = performance.now();
  if (still) { rev = true; fw = 0; render(); return; }
  running = true; requestAnimationFrame(frame);
};
addEventListener('pointerdown', e => { if (started && rev && !still) burst(e.clientX, e.clientY, 10, 1); });

/* ---------- portrait ---------- */
function layout() {
  S = Math.min(devicePixelRatio || 1, 2);
  VW = innerWidth; VH = innerHeight;
  const a = img.width / img.height;
  dh = VH * .96; dw = dh * a;
  if (dw > VW * .96) { dw = VW * .96; dh = dw / a; }
  rows = Math.max(150, Math.min(240, Math.round(dh / 4.6)));
  cols = Math.round(dw / (dh / rows * .6));
  cw = dw / cols; chh = dh / rows; ox = (VW - dw) / 2; oy = (VH - dh) / 2;
  for (const k of [cv, fx]) { k.width = VW * S; k.height = VH * S; k.style.width = VW + 'px'; k.style.height = VH + 'px'; }
  try { sample(); } catch (e) {
    document.body.insertAdjacentHTML('beforeend', '<div class="msg">Open this page through a web server (VS Code Live Server or GitHub Pages), not as a plain file.</div>');
    return;
  }
  tone(); makeAtlas(); weights();
  cur = new Uint8Array(cols * rows); fu = cols / 660;
  if (first) { first = false; rev = still; btn.disabled = false; } else rev = true;
  if (started && still) render();
}

// Average the photo down to one brightness value per character cell.
function sample() {
  const k = 3, s = document.createElement('canvas'); s.width = cols * k; s.height = rows * k;
  const g = s.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, s.width, s.height);
  const d = g.getImageData(0, 0, s.width, s.height).data;
  A = new Float32Array(cols * rows); V = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let l = 0, a = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const p = ((r * k + j) * s.width + c * k + i) * 4, al = d[p + 3] / 255;
      l += al * (.2126 * d[p] + .7152 * d[p + 1] + .0722 * d[p + 2]) / 255; a += al;
    }
    A[r * cols + c] = a / (k * k); V[r * cols + c] = a > 0 ? l / a : 0;
  }
}

// Stretch contrast, lift shadows, sharpen detail. Keeps a blurred copy (LB) to tell hair from skin.
function tone() {
  const n = cols * rows, fgv = [];
  for (let i = 0; i < n; i++) if (A[i] > .5) fgv.push(V[i]);
  fgv.sort((x, y) => x - y);
  const lo = fgv[fgv.length * .02 | 0], hi = fgv[fgv.length * .98 | 0];
  const N = new Float32Array(n); let m = 0, cnt = 0;
  for (let i = 0; i < n; i++) if (A[i] > .5) { N[i] = Math.min(1, Math.max(0, (V[i] - lo) / (hi - lo))); m += N[i]; cnt++; }
  m /= cnt;
  for (let i = 0; i < n; i++) if (A[i] <= .5) N[i] = m;
  let B = N; for (let p = 0; p < 2; p++) B = blur(blur(B, 1, 0, 5), 0, 1, 5);
  LB = B;
  for (let i = 0; i < n; i++) V[i] = Math.pow(Math.min(1, Math.max(0, N[i] + 1.1 * (N[i] - B[i]))), .8);
}
function blur(src, dx, dy, rad) {
  const out = new Float32Array(src.length);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let s = 0, k = 0;
    for (let o = -rad; o <= rad; o++) {
      const cc = c + o * dx, rr = r + o * dy;
      if (cc >= 0 && cc < cols && rr >= 0 && rr < rows) { s += src[rr * cols + cc]; k++; }
    }
    out[r * cols + c] = s / k;
  }
  return out;
}

// Per-cell wind freedom (0 = face/skin/dress, 1 = loose hair tips) + bloom timing spreading from the face.
function weights() {
  const n = cols * rows, a = img.width / img.height, fx0 = .54 * a;
  Wt = new Float32Array(n); T = new Float32Array(n);
  const Ad = blur(blur(A, 1, 0, 10), 0, 1, 4), list = []; tEnd = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, u = c / cols, v = r / rows, x = u * a;
    let w = sm(1.05, 2.6, Math.hypot((x - fx0) / .22, (v - .38) / .28)) * sm(.62, .4, LB[i]);
    w *= 1 - sm(-.03, .05, u - (.58 + (.94 - v) * .5)) * sm(.45, .58, v);
    w *= 1 - .6 * sm(.85, 1, v);
    Wt[i] = w;
    T[i] = .35 + Math.hypot(x - fx0, v - .4) * 1.9 + Math.random() * .5;
    if (A[i] >= .4 || (w > .01 && Ad[i] > .01)) { list.push(i); if (T[i] > tEnd) tEnd = T[i]; }
  }
  act = Int32Array.from(list); tEnd += 1;
}

// Pick characters by ink density; tint them from deep rose (shadows) to pale blush (highlights).
function makeAtlas() {
  aw = Math.ceil(cw * S); ah = Math.ceil(chh * S);
  const cand = ` .'\`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$`;
  const t = document.createElement('canvas'); t.width = aw; t.height = ah;
  const g = t.getContext('2d', { willReadFrequently: true });
  const put = (g2, ch, x, col) => { g2.font = `bold ${ah * .92}px "Courier New",monospace`; g2.textAlign = 'center'; g2.textBaseline = 'top'; g2.fillStyle = col; g2.fillText(ch, x + aw / 2, 0); };
  const dens = [...cand].map(ch => {
    g.clearRect(0, 0, aw, ah); put(g, ch, 0, '#fff');
    const d = g.getImageData(0, 0, aw, ah).data; let k = 0;
    for (let i = 3; i < d.length; i += 4) k += d[i];
    return [ch, k];
  }).sort((a, b) => a[1] - b[1]);
  atlas = document.createElement('canvas'); atlas.width = aw * NG; atlas.height = ah;
  const ag = atlas.getContext('2d');
  for (let i = 1; i < NG; i++) {
    const k = Math.pow(i / (NG - 1), .7), col = `rgb(${140 + 115 * k | 0},${18 + 214 * k | 0},${52 + 186 * k | 0})`;
    put(ag, dens[Math.round(i * (dens.length - 1) / (NG - 1))][0], i * aw, col);
  }
}

function draw(i, g) {
  const c = i % cols, r = i / cols | 0, x = px(c), y = py(r), w = px(c + 1) - x, h = py(r + 1) - y;
  ctx.clearRect(x, y, w, h);
  if (g > 0) ctx.drawImage(atlas, g * aw, 0, aw, ah, x, y, w, h);
}
function put(i, g) { if (cur[i] !== g) { cur[i] = g; draw(i, g); } }

// Alpha-weighted bilinear sample at fractional cell coordinates -> ba (coverage), bv (brightness).
function bl(x, y) {
  x = x < 0 ? 0 : x > cols - 1.01 ? cols - 1.01 : x; y = y < 0 ? 0 : y > rows - 1.01 ? rows - 1.01 : y;
  const x0 = x | 0, y0 = y | 0, fx1 = x - x0, fy = y - y0, k = y0 * cols + x0;
  const p0 = (1 - fx1) * (1 - fy) * A[k], p1 = fx1 * (1 - fy) * A[k + 1], p2 = (1 - fx1) * fy * A[k + cols], p3 = fx1 * fy * A[k + cols + 1];
  ba = p0 + p1 + p2 + p3;
  bv = ba > 0 ? (p0 * V[k] + p1 * V[k + 1] + p2 * V[k + cols] + p3 * V[k + cols + 1]) / ba : 0;
}

// Glyph level (0..NG-1) for one cell at the current frame.
function cell(i) {
  const c = i % cols, r = i / cols | 0, w = Wt[i];
  let q = 1;
  if (!rev) {
    q = (ft - T[i]) / .9;
    if (q < 0) return 0;
    if (q < .3) return 1 + h32(i, fst) % (NG - 1);           // scrambled glyphs at the bloom's leading edge
  }
  let sx = c, sy = r;
  if (w > .004 && fw > 0) {                                    // wind: lean + travelling waves + tip flutter
    const k = w * fu * fw;
    sx -= k * (-2 + 5 * Math.sin(ft * 1.7 + r * .05 + c * .025) + 2.5 * Math.sin(ft * 3.1 - r * .12 + c * .04) + 1.2 * w * Math.sin(ft * 5.3 + c * .2 + r * .17));
    sy -= .6 * k * (2.2 * Math.sin(ft * 1.3 + c * .05 - r * .02) + 1.2 * Math.sin(ft * 2.6 + r * .1 - c * .03));
  }
  let a, v;
  if (sx === c && sy === r) { a = A[i]; v = V[i]; } else { bl(sx, sy); a = ba; v = bv; }
  if (a < .4) return 0;
  if (!still) v += w * .09 * Math.sin(c * .07 - r * .03 - ft * 1.7) * fw + .07 * bt * sm(5, 6, ft);   // strand shimmer + heartbeat
  if (q < 1) v += (1 - q) * .55;                                                                  // flash as each cell settles
  let g = Math.round(Math.min(1, Math.max(0, v)) * (NG - 1));
  if (!still) { const h = h32(i, ft * 10 | 0) & 255; if (h < 5) g += h & 1 ? 1 : -1; }              // ambient shimmer
  return g < 0 ? 0 : g > NG - 1 ? NG - 1 : g;
}
function render() { fst = ft * 16 | 0; for (let n = 0; n < act.length; n++) { const i = act[n]; put(i, cell(i)); } }

/* ---------- floating hearts, petals shed by the hair, eye sparkles, captions ---------- */
function spawn(x, y, ch, s, vx, vy, bx, by, m, h) { P.push({ x, y, c: ch, s, vx, vy, bx, by, m, h, l: 0, ph: Math.random() * 6.28 }); }
function burst(x, y, n, k) {
  for (let i = 0; i < n; i++) {
    const an = Math.random() * 6.283, sp0 = (60 + Math.random() * 160) * k;
    spawn(x, y, '♥', 10 + Math.random() * 18, 0, -12, Math.cos(an) * sp0, Math.sin(an) * sp0 - 50 * k, 3.5 + Math.random() * 3, 1);
  }
}
const lines = ['hey you. yes, you. you are wonderful.', 'bad days end, and you are still glowing.', 'your smile can change a whole room.', 'be proud of how far you have come.', 'better things are already on their way.', 'someone is really lucky to know you.', 'take a deep breath. you are doing great.', 'a slow day does not make you any less amazing.', 'you deserve every good thing coming your way.', 'i hope this made you smile.'];
function say(n) {
  cap.textContent = lines[n % lines.length]; cap.classList.add('on');
  setTimeout(() => cap.classList.remove('on'), 4800); setTimeout(() => say(n + 1), 7600);
}
function fxFrame(dt) {
  fg.setTransform(S, 0, 0, S, 0, 0); fg.clearRect(0, 0, VW, VH);
  if (rev && !still) {
    if (P.length < 110) {
      if (Math.random() < dt * 16) for (let k = 0; k < 12; k++) {          // hair tips turn into petals and blow away
        const i = act[Math.random() * act.length | 0];
        if (Wt[i] > .5 && A[i] > .4) { spawn(ox + (i % cols + .5) * cw, oy + ((i / cols | 0) + .5) * chh, '*.+~'[Math.random() * 4 | 0], 8 + Math.random() * 9, -10 - Math.random() * 20, -6 - Math.random() * 14, 0, 0, 3 + Math.random() * 3, 0); break; }
      }
      if (Math.random() < dt * 1.8) spawn(Math.random() * VW, VH + 12, '♥', 10 + Math.random() * 16, (Math.random() - .5) * 10, -(22 + Math.random() * 30), 0, 0, 9 + Math.random() * 5, 1);
    }
    if (ft > nextSp) { sp = { e: eyes[Math.random() * 2 | 0], t: ft }; nextSp = ft + 2.5 + Math.random() * 3; }
    if (sp) {
      const k = (ft - sp.t) / .9;
      if (k > 1) sp = null; else {
        const e = Math.sin(Math.PI * k), x = ox + sp.e[0] * dw, y = oy + sp.e[1] * dh, L = 22 * e, d = L * .4;
        fg.globalAlpha = e; fg.strokeStyle = '#fff0f4'; fg.lineWidth = 1.5; fg.beginPath();
        fg.moveTo(x - L, y); fg.lineTo(x + L, y); fg.moveTo(x, y - L); fg.lineTo(x, y + L);
        fg.moveTo(x - d, y - d); fg.lineTo(x + d, y + d); fg.moveTo(x - d, y + d); fg.lineTo(x + d, y - d); fg.stroke();
      }
    }
  }
  for (let n = P.length - 1; n >= 0; n--) {
    const p = P[n]; p.l += dt;
    if (p.l > p.m) { P.splice(n, 1); continue; }
    p.bx *= 1 - 1.6 * dt; p.by *= 1 - 1.6 * dt;
    p.x += (p.vx - 28 * fw + p.bx) * dt + Math.sin(p.l * 1.6 + p.ph) * 14 * dt; p.y += (p.vy + p.by) * dt;
    fg.globalAlpha = Math.min(1, p.l * 3) * (1 - p.l / p.m) * .9;
    fg.fillStyle = p.h ? '#ff4d79' : '#ffc9d6'; fg.font = p.s + 'px monospace'; fg.fillText(p.c, p.x, p.y);
  }
  fg.globalAlpha = 1;
}

function frame(now) {
  const t = (now - t0) / 1000, dt = Math.min(.05, Math.max(0, t - ft)); ft = t;
  if (!rev && ft > tEnd) { rev = true; burst(ox + .54 * dw, oy + .4 * dh, 40, 1.2); setTimeout(() => say(0), 1200); }
  fw = (.62 + .38 * Math.sin(ft * .37) * Math.sin(ft * .19 + 1.3)) * sm(2.2, 6, ft);   // gusts roll in after the bloom
  bt = beat(ft);
  render(); fxFrame(dt);
  requestAnimationFrame(frame);
}