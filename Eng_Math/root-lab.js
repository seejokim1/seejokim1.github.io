/* 허근 찾기 실험실: a x² + b x + c = 0 의 근을 포물선, 복소평면, 3차원 곡면, 뉴턴법으로 본다.
   사용법: <div id="root-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 (복소수는 [실수부, 허수부]) ---------- */

  const add = (u, v) => [u[0] + v[0], u[1] + v[1]], sub = (u, v) => [u[0] - v[0], u[1] - v[1]];
  const mul = (u, v) => [u[0] * v[0] - u[1] * v[1], u[0] * v[1] + u[1] * v[0]], abs = u => Math.hypot(u[0], u[1]);
  const div = (u, v) => { const d = v[0] * v[0] + v[1] * v[1]; return [(u[0] * v[0] + u[1] * v[1]) / d, (u[1] * v[0] - u[0] * v[1]) / d]; };

  // 판별식과 두 근. 뺄셈으로 자릿수를 잃지 않도록 큰 근을 먼저 구하고 c/a를 나눈다
  function solve(a, b, c) {
    let D = b * b - 4 * a * c;
    if (Math.abs(D) < 1e-9 * Math.max(1, b * b, Math.abs(4 * a * c))) D = 0;
    const p = -b / (2 * a);
    if (D < 0) { const w = Math.sqrt(-D) / Math.abs(2 * a); return { D, p, z: [[p, w], [p, -w]] }; }
    if (D === 0) return { D, p, z: [[p, 0], [p, 0]] };
    const t = -(b + (b < 0 ? -1 : 1) * Math.sqrt(D)) / 2, r = [t / a, c / t].sort((x, y) => y - x);
    return { D, p, z: [[r[0], 0], [r[1], 0]] };
  }
  const poly = {
    quad: { f: (z, q) => add(mul(add(mul([q.a, 0], z), [q.b, 0]), z), [q.c, 0]), d: (z, q) => add(mul([2 * q.a, 0], z), [q.b, 0]), roots: q => solve(q.a, q.b, q.c).z },
    cube: { f: z => sub(mul(mul(z, z), z), [1, 0]), d: z => mul([3, 0], mul(z, z)), roots: () => [[1, 0], [-0.5, Math.sqrt(3) / 2], [-0.5, -Math.sqrt(3) / 2]] }
  };
  // 뉴턴법: z - f(z)/f'(z). 기울기가 0이면 멈춘다
  function newton(kind, q, z, n) {
    const P = poly[kind], out = [z];
    for (let i = 0; i < n; i++) {
      const d = P.d(z, q);
      if (abs(d) < 1e-12) break;
      z = sub(z, div(P.f(z, q), d));
      out.push(z);
      if (abs(P.f(z, q)) < 1e-12) break;
    }
    return out;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { solve, newton, poly, mul, div, abs };
    return;
  }

  /* ---------- 화면 ---------- */

  const BLUE = "#1865F2", RED = "#c2410c", GREEN = "#15803d", GOLD = "#eab308", INK = "#444", GRAY = "#9aa3b5";
  const TABS = { plane: "포물선과 복소평면", solid: "3차원 곡면", steps: "완전제곱 풀이", newton: "뉴턴법" };
  const PRESETS = { real: ["두 실근 x² − 1", 1, 0, -1], dbl: ["중근 x²", 1, 0, 0], imag: ["허근 x² + 1", 1, 0, 1], gen: ["허근 x² + 2x + 5", 1, 2, 5], over: ["두 실근 x² + 3x + 2", 1, 3, 2] };
  const CSS = `
#root-lab{font-size:15px;line-height:1.6;color:#333}
#root-lab *{box-sizing:border-box}
#root-lab .row{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:10px 0}
#root-lab label{display:flex;align-items:center;gap:8px}
#root-lab .wide{flex:1 1 240px}
#root-lab input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
#root-lab input[type=number]{width:84px}
#root-lab select,#root-lab input[type=number]{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#root-lab output{font-weight:bold;min-width:2.6em}
#root-lab button{font:inherit;padding:7px 14px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#root-lab button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
#root-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#root-lab svg{display:block;width:100%;height:auto}
#root-lab .scroll{overflow-x:auto}
#root-lab table{border-collapse:collapse;width:100%;margin:12px 0;font-size:14px}
#root-lab th,#root-lab td{border:1px solid #d5d9e2;padding:5px 7px;text-align:right;font-variant-numeric:tabular-nums}
#root-lab th{background:#eef2fb;text-align:center}
#root-lab .note{margin:8px 0;color:#555;font-size:14px}
#root-lab .eq{margin:8px 0;font-size:16px;font-weight:bold}
#root-lab ol{padding-left:1.4em;margin:10px 0}
#root-lab ol li{margin:10px 0}
#root-lab .f{display:block;margin:4px 0;padding:6px 10px;background:#f4f6f9;border-radius:6px;overflow-wrap:anywhere}
#root-lab .pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}
#root-lab canvas{display:block;width:100%;touch-action:pan-y;cursor:grab;border:1px solid #d5d9e2;border-radius:8px}
#root-lab canvas.pick{cursor:crosshair}
@media (max-width:480px){#root-lab table{font-size:12.5px}#root-lab th,#root-lab td{padding:4px}}
@media print{#root-lab .row{display:none}}`;

  const n = (v, d = 4) => { const r = +v.toFixed(d); return (Object.is(r, -0) ? 0 : r).toString().replace("-", "−"); };
  const fix = (v, d) => v.toFixed(d).replace(/^-(0\.?0*)$/, "$1").replace("-", "−");
  const cx = z => (Math.abs(z[1]) < 5e-5 ? n(z[0]) : `${Math.abs(z[0]) < 5e-5 ? "" : n(z[0]) + (z[1] < 0 ? " − " : " + ")}${Math.abs(z[0]) < 5e-5 && z[1] < 0 ? "−" : ""}${Math.abs(Math.abs(z[1]) - 1) < 5e-5 ? "" : n(Math.abs(z[1]))}i`);
  const sci = v => (v === 0 ? "0" : v >= 0.01 && v < 1000 ? fix(v, 4) : v.toExponential(2).replace(/e([+-])(\d+)/, (_, g, d) => " × 10" + (g === "-" ? "⁻" : "") + [...d].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join("")));
  function sum(list) {
    const parts = list.filter(([c]) => Math.abs(c) >= 5e-5);
    return parts.map(([c, name], i) => { const a = n(Math.abs(c)); return (i ? (c < 0 ? " − " : " + ") : c < 0 ? "−" : "") + (name && a === "1" ? name : a + name); }).join("") || "0";
  }

  function table(head, rows) {
    return `<div class="scroll"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>` +
      rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`).join("") + "</tbody></table></div>";
  }
  function ticks(lo, hi, count) {
    const raw = (hi - lo) / count, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw * (1 - 1e-9)), out = [];
    for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
    return { out, digits: Math.max(0, -Math.floor(Math.log10(st) + 1e-9)) };
  }
  let W = 560;
  // o: {title, xName, yName, x: [lo, hi], y: [lo, hi], fill: pts, lines: [{color, pts, dash, w}], dots: [{x, y, color, r}], extra(X, Y)}
  function plot(o) {
    const H = o.H || (W < 440 ? 260 : 310), L = 50, R = 16, T = 34, B = 40, [xa, xb] = o.x, [lo, hi] = o.y;
    const X = x => +(L + (x - xa) / (xb - xa) * (W - L - R)).toFixed(1), Y = y => +(H - B - (Math.max(-1e4, Math.min(1e4, y)) - lo) / (hi - lo) * (H - T - B)).toFixed(1);
    const ty = ticks(lo, hi, 6), tx = ticks(xa, xb, W < 440 ? 4 : 8), path = p => p.map(a => X(a[0]) + "," + Y(a[1])).join(" ");
    let g = "", c = "";
    for (const v of ty.out) g += `<path d="M${L} ${Y(v)}H${W - R}" stroke="${v === 0 ? "#8a93a5" : "#e3e7ef"}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${fix(v, ty.digits)}</text>`;
    for (const v of tx.out) g += `${o.gridX ? `<path d="M${X(v)} ${T}V${H - B}" stroke="${v === 0 ? "#8a93a5" : "#e3e7ef"}"/>` : ""}<text x="${X(v)}" y="${H - B + 18}" text-anchor="middle">${fix(v, tx.digits)}</text>`;
    if (o.fill) c += `<polygon points="${X(o.fill[0][0])},${Y(0)} ${path(o.fill)} ${X(o.fill[o.fill.length - 1][0])},${Y(0)}" fill="${BLUE}" fill-opacity="0.18"/>`;
    for (const l of o.lines || []) c += `<polyline fill="none" stroke="${l.color}" stroke-width="${l.w || 2}" ${l.dash ? `stroke-dasharray="${l.dash}"` : ""} points="${path(l.pts)}"/>`;
    for (const d of o.dots || []) c += `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="${d.r || 4}" fill="${d.fill || "#fff"}" stroke="${d.color}" stroke-width="2"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.title}" font-size="13" fill="${INK}"><clipPath id="rl-clip${o.id || ""}"><rect x="${L - 6}" y="${T - 6}" width="${W - L - R + 12}" height="${H - T - B + 12}"/></clipPath>${g}<path d="M${L} ${T}V${H - B}H${W - R}" fill="none" stroke="#99a"/><g clip-path="url(#rl-clip${o.id || ""})">${c}${o.extra ? o.extra(X, Y) : ""}</g><text x="${L}" y="18">${o.yName}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">${o.xName}</text></svg>`;
  }

  function start(root) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    const q = { a: 1, b: 0, c: 1 };
    let tab = "plane", timer = 0, mirror = true, yaw = 35, pitch = 28, show = { re: true, im: true }, kind = "quad", z0 = [1, 0.5];
    root.innerHTML = `
<div class="row">${Object.entries(PRESETS).map(([k, v]) => `<button type="button" data-set="${k}">${v[0]}</button>`).join("")}</div>
<div class="row">${[["a", -3, 3, 0.5], ["b", -6, 6, 0.1], ["c", -9, 9, 0.1]].map(([k, lo, hi, st]) => `<label class="wide">${k} <input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${st}"><output data-o="${k}"></output></label>`).join("")}<button type="button" data-play></button></div>
<p class="eq" data-eq></p>
<div class="row" role="tablist" aria-label="보기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div>
<div class="row" data-for="plane"><label><input type="checkbox" data-mirror checked>꼭짓점에서 뒤집은 포물선 보기(허근일 때)</label></div>
<div class="row" data-for="solid"><label style="color:${BLUE}"><input type="checkbox" data-show="re" checked>실수부 곡면</label><label style="color:${RED}"><input type="checkbox" data-show="im" checked>허수부 곡면</label>
<label class="wide">돌리기 <input type="range" data-view="yaw" min="-180" max="180"></label><label class="wide">높이 <input type="range" data-view="pitch" min="5" max="90"></label><button type="button" data-top>위에서 보기</button></div>
<div class="row" data-for="newton"><label>방정식 <select data-kind><option value="quad">위의 이차방정식</option><option value="cube">z³ − 1 = 0</option></select></label>
<label class="wide">출발 실수부 <input type="range" data-z="0" min="-3" max="3" step="0.05"><output data-o="z0"></output></label><label class="wide">허수부 <input type="range" data-z="1" min="-3" max="3" step="0.05"><output data-o="z1"></output></label></div>
<div data-out role="tabpanel"></div>`;
    const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)], out = $("[data-out]");
    const kindOf = D => (D > 0 ? "서로 다른 두 실근" : D === 0 ? "중근" : "켤레 허근");
    const span = r => Math.max(1.5, 1.4 * Math.max(...r.z.map(z => abs(sub(z, [r.p, 0])))));

    // 그림판을 화면 해상도에 맞춘다
    function board(cv, H) {
      const k = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || W;
      cv.width = Math.round(w * k); cv.height = Math.round(H * k); cv.style.height = H + "px";
      const g = cv.getContext("2d"); g.scale(k, k); g.font = "13px Arial, sans-serif";
      return [g, w];
    }

    // 3차원: w = z - p 로 놓으면 f = a w² + f(p). 높이는 |a|H²으로 나누어 그린다
    function paint3d() {
      const cv = $("canvas");
      if (!cv) return;
      const HH = W < 440 ? 330 : 430, [g, w] = board(cv, HH), r = solve(q.a, q.b, q.c), S = span(r), s = Math.sign(q.a), h0 = -r.D / (4 * q.a * Math.abs(q.a) * S * S);
      const A = yaw * Math.PI / 180, B = pitch * Math.PI / 180, ca = Math.cos(A), sa = Math.sin(A), cb = Math.cos(B), sb = Math.sin(B), u = Math.min(w / 3, HH / 3.4);
      const P = (x, y, z) => { const e = x * ca - y * sa, d = x * sa + y * ca; return [w / 2 + u * e, HH / 2 - u * (d * sb + 0.5 * z * cb), d * cb - z * sb]; };
      const re = (x, y) => s * (x * x - y * y) + h0, im = (x, y) => 2 * s * x * y, N = 26, quads = [];
      const surf = (f, rgb, alpha) => {
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
          const x = -1 + 2 * i / N, y = -1 + 2 * j / N, t = 2 / N, c = [[x, y], [x + t, y], [x + t, y + t], [x, y + t]].map(([m, o]) => P(m, o, f(m, o)));
          quads.push([(c[0][2] + c[2][2]) / 2, c, rgb, alpha, (i + j) % 2]);
        }
      };
      if (show.re) surf(re, [24, 101, 242], 0.62);
      if (show.im) surf(im, [234, 122, 45], 0.62);
      surf(() => 0, [120, 130, 150], 0.1);
      quads.sort((m, o) => o[0] - m[0]);
      for (const [, c, [R, G, Bl], al, k] of quads) {
        g.beginPath(); c.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
        const f = k ? 1 : 0.88; g.fillStyle = `rgba(${R * f | 0},${G * f | 0},${Bl * f | 0},${al})`; g.fill();
      }
      const line = (pts, color, width) => { g.beginPath(); pts.forEach((p, i) => { const c = P(p[0], p[1], 0); if (i) g.lineTo(c[0], c[1]); else g.moveTo(c[0], c[1]); }); g.strokeStyle = color; g.lineWidth = width; g.stroke(); };
      line([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]], "#8a93a5", 1);
      if (show.im) { line([[-1, 0], [1, 0]], "#9a3412", 3); line([[0, -1], [0, 1]], "#9a3412", 3); }
      // 실수부 = 0: x² - y² = -h0 s. 한 변수로 풀어 두 갈래를 그린다
      if (show.re) {
        const k = -h0 * s;
        for (const sign of [1, -1]) {
          const pts = [];
          for (let i = 0; i <= 160; i++) { const t = -1 + i / 80, v = Math.sqrt(t * t + Math.abs(k)); if (v <= 1.0001) pts.push(k >= 0 ? [sign * v, t] : [t, sign * v]); }
          if (Math.abs(k) < 1e-12) line([[-1, -sign], [1, sign]], "#1e3a8a", 3); else line(pts, "#1e3a8a", 3);
        }
      }
      for (const z of r.z) { const c = P((z[0] - r.p) / S, z[1] / S, 0); g.beginPath(); g.arc(c[0], c[1], 7, 0, 7); g.fillStyle = GOLD; g.fill(); g.strokeStyle = "#333"; g.lineWidth = 2; g.stroke(); g.fillStyle = "#111"; g.font = "bold 14px Arial, sans-serif"; g.fillText(cx(z), c[0] + 11, c[1] - 8); }
      g.font = "13px Arial, sans-serif"; g.fillStyle = INK;
      const lx = P(1.12, 0, 0), ly = P(0, 1.12, 0); g.textAlign = "center"; g.fillText("실수부 x", lx[0], lx[1]); g.fillText("허수부 y", ly[0], ly[1]); g.textAlign = "left";
    }

    // 뉴턴법: 출발점마다 어느 근으로 가는지 색으로 칠한다
    const TINT = [[191, 214, 254], [254, 215, 190], [187, 230, 200]];
    let field = null;
    const frame = () => { const r = solve(q.a, q.b, q.c); return kind === "cube" ? { p: 0, S: 2 } : { p: r.p, S: Math.max(2, 1.3 * span(r)) }; };
    function paintNewton() {
      const cv = $("canvas");
      if (!cv) return;
      const side = Math.min(cv.clientWidth || W, 460), [g, w] = board(cv, side), { p, S } = frame(), Pz = poly[kind], roots = Pz.roots(q), M = 150, key = [kind, q.a, q.b, q.c].join();
      if (!field || field.key !== key) {
        const c = document.createElement("canvas"); c.width = c.height = M;
        const x = c.getContext("2d"), im = x.createImageData(M, M);
        for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
          let z = [p + S * (2 * (i + 0.5) / M - 1), S * (1 - 2 * (j + 0.5) / M)], k = -1, m = 0;
          for (; m < 40 && k < 0; m++) { const d = Pz.d(z, q); if (abs(d) < 1e-12) break; z = sub(z, div(Pz.f(z, q), d)); k = roots.findIndex(r => abs(sub(z, r)) < 1e-3); }
          const f = k < 0 ? 0.5 : 1 - Math.min(0.35, m * 0.022), col = k < 0 ? [120, 120, 120] : TINT[k];
          im.data.set([col[0] * f, col[1] * f, col[2] * f, 255], 4 * (j * M + i));
        }
        x.putImageData(im, 0, 0); field = { key, c };
      }
      const L = (w - side) / 2, X = x => L + (x - p + S) / (2 * S) * side, Y = y => (S - y) / (2 * S) * side;
      g.clearRect(0, 0, w, side); g.drawImage(field.c, L, 0, side, side);
      g.strokeStyle = "#667"; g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(L + side, Y(0)); if (Math.abs(p) < S) { g.moveTo(X(0), 0); g.lineTo(X(0), side); } g.stroke();
      const path = newton(kind, q, z0, 30);
      g.save(); g.beginPath(); g.rect(L, 0, side, side); g.clip(); g.strokeStyle = "#111"; g.lineWidth = 1.5; g.beginPath(); path.forEach((z, i) => (i ? g.lineTo(X(z[0]), Y(z[1])) : g.moveTo(X(z[0]), Y(z[1])))); g.stroke();
      path.forEach((z, i) => { g.beginPath(); g.arc(X(z[0]), Y(z[1]), i ? 3 : 6, 0, 7); g.fillStyle = i ? "#111" : "#fff"; g.fill(); g.stroke(); });
      for (const z of roots) { g.beginPath(); g.arc(X(z[0]), Y(z[1]), 7, 0, 7); g.fillStyle = GOLD; g.fill(); g.lineWidth = 2; g.stroke(); }
      g.restore();
      cv.dataset.map = [L, side, p, S].join();
    }

    const views = {
      plane() {
        const r = solve(q.a, q.b, q.c), full = W, S = span(r), p = r.p, vy = -r.D / (4 * q.a), im = r.D < 0;
        W = full >= 580 ? (full - 12) / 2 : full;
        const H = W < 330 ? 280 : 300, xs = Array.from({ length: 161 }, (_, i) => p - S + S * i / 80), f = x => (q.a * x + q.b) * x + q.c, reach = Math.abs(q.a) * S * S;
        const lo = Math.min(0, vy, vy + Math.sign(q.a) * reach * 0.8) - 0.1 * reach, hi = Math.max(0, vy, vy + Math.sign(q.a) * reach * 0.8) + 0.1 * reach;
        const lines = [{ color: BLUE, w: 2.5, pts: xs.map(x => [x, f(x)]) }], dots = im ? [] : r.z.map(z => ({ x: z[0], y: 0, color: INK, fill: GOLD, r: 6 }));
        let y = [lo, hi];
        if (im && mirror) { lines.push({ color: GRAY, dash: "5 4", pts: xs.map(x => [x, 2 * vy - f(x)]) }); const w = r.z[0][1]; dots.push({ x: p - w, y: 0, color: GRAY }, { x: p + w, y: 0, color: GRAY }); y = [Math.min(lo, -0.35 * reach), Math.max(hi, 0.35 * reach)]; }
        dots.push({ x: p, y: vy, color: BLUE, r: 4 });
        const left = plot({ id: "a", H, title: "포물선", xName: "x", yName: "y = ax² + bx + c", x: [p - S, p + S], y, lines, dots });
        // 복소평면은 가로와 세로의 눈금 간격을 같게 한다
        const pw = W - 66, ph = H - 74, R = Math.max(S, Math.abs(p) + 0.4), hx = Math.max(R, R * pw / ph), hy = hx * ph / pw;
        const extra = (X, Y) => (im && mirror ? `<path d="M${X(p + r.z[0][1])} ${Y(0)}A${X(r.z[0][1]) - X(0)} ${X(r.z[0][1]) - X(0)} 0 0 0 ${X(p)} ${Y(r.z[0][1])}M${X(p - r.z[0][1])} ${Y(0)}A${X(r.z[0][1]) - X(0)} ${X(r.z[0][1]) - X(0)} 0 0 0 ${X(p)} ${Y(-r.z[0][1])}" fill="none" stroke="${GRAY}" stroke-width="2" stroke-dasharray="4 4"/>` : "") + r.z.map((z, i) => (i && r.D === 0 ? "" : `<text x="${X(z[0]) + (r.D > 0 ? (i ? -4 : 4) : 11)}" y="${Y(z[1]) + (z[1] < 0 ? 18 : -11)}" text-anchor="${r.D > 0 ? "middle" : "start"}" font-weight="bold" fill="#111">${cx(z)}</text>`)).join("");
        const cp = [...r.z.map(z => ({ x: z[0], y: z[1], color: INK, fill: GOLD, r: 7 })), ...(im && mirror ? [{ x: p - r.z[0][1], y: 0, color: GRAY }, { x: p + r.z[0][1], y: 0, color: GRAY }] : [])];
        const right = plot({ id: "b", H, title: "복소평면", xName: "실수부", yName: "허수부", x: [-hx, hx], y: [-hy, hy], gridX: true, dots: cp, extra });
        W = full;
        return `<div class="pair"><div>${left}</div><div>${right}</div></div>` +
          `<p>${r.D > 0 ? "포물선이 가로축과 두 점에서 만납니다. 두 근이 모두 복소평면의 실수축 위에 있습니다." : r.D === 0 ? "포물선이 가로축에 닿기만 합니다. 두 근이 한 점에 겹쳤습니다." : "포물선은 가로축과 만나지 않지만, 두 근은 복소평면에서 실수축의 위아래에 짝을 이루어 있습니다."}</p>` +
          (im && mirror ? `<p class="note">회색 점선은 꼭짓점에서 뒤집은 포물선입니다. 그 포물선이 가로축과 만나는 두 점(회색 동그라미)을 꼭짓점의 x좌표를 중심으로 시계 반대 방향으로 90° 돌리면 허근이 됩니다(보충 N1).</p>` : "") +
          table(["판별식 D", "근의 종류", "두 근", "합 = −b/a", "곱 = c/a"], [[n(r.D), kindOf(r.D), r.D === 0 ? cx(r.z[0]) : r.z.map(cx).join(", "), n(-q.b / q.a), n(q.c / q.a)]]);
      },
      solid() {
        const r = solve(q.a, q.b, q.c);
        return `<canvas role="img" aria-label="실수부와 허수부의 3차원 곡면"></canvas><p class="note">손가락이나 마우스로 좌우로 끌면 돌아갑니다. 진한 파란 선에서는 실수부가 0, 진한 주황 선에서는 허수부가 0입니다. 두 선이 만나는 <b>노란 점</b>이 근입니다.</p>` +
          table(["", "식 (z = x + iy)"], [["실수부 u", `${sum([[q.a, "(x² − y²)"], [q.b, "x"], [q.c, ""]])}`], ["허수부 v", `${sum([[2 * q.a, "xy"], [q.b, "y"]])}`], ["u = v = 0인 점", r.D === 0 ? cx(r.z[0]) + " (중근)" : r.z.map(cx).join(", ")]]) +
          `<p class="note">높이는 보기 좋게 줄여 그렸습니다. 근의 자리는 정확합니다.</p>`;
      },
      steps() {
        const { a, b, c } = q, r = solve(a, b, c), B = b / a, C = c / a, h = B / 2, k = r.D / (4 * a * a), sq = `(x${h ? (h < 0 ? " − " : " + ") + n(Math.abs(h)) : ""})²`, w = Math.sqrt(Math.abs(k));
        const li = (t, f) => `<li><b>${t}</b><span class="f">${f}</span></li>`;
        return `<ol>${li("x²의 계수로 나눈다.", `${sum([[1, "x²"], [B, "x"], [C, ""]])} = 0`)}${li("상수항을 오른쪽으로 옮긴다.", `${sum([[1, "x²"], [B, "x"]])} = ${n(-C)}`)}${li("x의 계수의 절반을 제곱해 양쪽에 더한다.", `${sum([[1, "x²"], [B, "x"]])} + ${n(h * h)} = ${n(-C)} + ${n(h * h)}`)}${li("왼쪽을 완전제곱으로 묶는다.", `${sq} = ${n(k)} &nbsp; (= D/4a²)`)}${li("제곱근을 취한다.", r.D < 0 ? `x${h ? (h < 0 ? " − " : " + ") + n(Math.abs(h)) : ""} = ±√(${n(k)}) = ±${n(w) === "1" ? "" : n(w)}i &nbsp; (i² = −1)` : `x${h ? (h < 0 ? " − " : " + ") + n(Math.abs(h)) : ""} = ${r.D === 0 ? "0" : "±" + n(w)}`)}${li("x만 남긴다.", r.D === 0 ? `x = ${cx(r.z[0])} (중근)` : r.z.map(z => "x = " + cx(z)).join(", &nbsp; "))}</ol>` +
          `<p>판별식 D = b² − 4ac = ${n(b * b)} − (${n(4 * a * c)}) = <b>${n(r.D)}</b> → ${kindOf(r.D)}</p><p class="note">D가 음수여도 풀이의 순서는 똑같습니다. 다섯째 줄에서 i가 한 번 나올 뿐입니다. 수는 소수 넷째 자리에서 반올림했습니다.</p>`;
      },
      newton() {
        const P = poly[kind], path = newton(kind, q, z0, 30), last = path[path.length - 1], ok = abs(P.f(last, q)) < 1e-9, real = Math.abs(z0[1]) < 1e-12, roots = P.roots(q), hit = roots.find(r => abs(sub(r, last)) < 1e-3);
        const rows = path.slice(0, 9).map((z, i) => [i, fix(z[0], 6), fix(z[1], 6), sci(abs(P.f(z, q)))]);
        const say = ok && hit ? `${path.length - 1}걸음 만에 근 <b>${cx(hit)}</b>에 도착했습니다.` : real && roots.every(r => Math.abs(r[1]) > 1e-9) ? `<b>실수에서 출발하면 실수축을 떠나지 못합니다.</b> ${path.length <= 30 ? `${path.length - 1}걸음 뒤 기울기가 0인 곳에 닿아 멈췄습니다.` : "근이 실수축 위에 없으므로 30걸음을 걸어도 헤맵니다."} 허수부를 조금만 주어 보세요.` : "30걸음 안에 도착하지 못했습니다. 출발점을 조금 옮겨 보세요.";
        return `<canvas class="pick" role="img" aria-label="뉴턴법의 출발점과 도착하는 근"></canvas><p class="note">그림을 누르면 그 점에서 출발합니다. 흰 동그라미가 출발점, 검은 점이 지나간 자리, 노란 점이 근입니다. 바탕색은 그 자리에서 출발하면 도착하는 근을 나타내고, 진할수록 오래 걸립니다.</p><p>${say}</p>` +
          table(["걸음", "실수부", "허수부", "|f(z)|"], rows);
      }
    };

    function draw() {
      W = Math.max(300, Math.min(660, out.clientWidth || 560));
      for (const k of ["a", "b", "c"]) $(`[data-o=${k}]`).textContent = n(q[k], 2);
      for (const i of [0, 1]) { $(`[data-o=z${i}]`).textContent = n(z0[i], 2); $(`[data-z="${i}"]`).value = z0[i]; }
      $("[data-view=yaw]").value = yaw; $("[data-view=pitch]").value = pitch;
      $("[data-play]").textContent = timer ? "❚❚ 멈춤" : "▶ c를 움직이기";
      $("[data-eq]").innerHTML = `${sum([[q.a, "x²"], [q.b, "x"], [+q.c.toFixed(2), ""]])} = 0`;
      $$("[data-t]").forEach(e => e.setAttribute("aria-selected", e.dataset.t === tab));
      $$("[data-for]").forEach(e => { e.style.display = e.dataset.for === tab ? "" : "none"; });
      out.innerHTML = views[tab]();
      if (tab === "solid") paint3d();
      if (tab === "newton") paintNewton();
    }
    const fill = () => { for (const k of ["a", "b", "c"]) $(`[data-k=${k}]`).value = q[k]; };
    const stop = () => { clearInterval(timer); timer = 0; };
    root.addEventListener("input", e => {
      const d = e.target.dataset, v = +e.target.value;
      if (d.k) { stop(); q[d.k] = d.k === "a" && v === 0 ? 0.5 : v; }
      else if (d.view) { if (d.view === "yaw") yaw = v; else pitch = v; paint3d(); return; }
      else if (d.show) show[d.show] = e.target.checked;
      else if (d.z) z0[+d.z] = v;
      else if ("kind" in d) kind = e.target.value;
      else if ("mirror" in d) mirror = e.target.checked;
      draw();
    });
    root.addEventListener("click", e => {
      const cv = e.target.closest("canvas.pick");
      if (cv) {
        const b = cv.getBoundingClientRect(), [L, side, p, S] = cv.dataset.map.split(",").map(Number), x = e.clientX - b.left - L, y = e.clientY - b.top;
        if (x >= 0 && x <= side) { z0 = [+(p + S * (2 * x / side - 1)).toFixed(2), +(S * (1 - 2 * y / side)).toFixed(2)]; draw(); }
        return;
      }
      const d = e.target.closest("button")?.dataset;
      if (!d) return;
      if (d.set) { stop(); [, q.a, q.b, q.c] = PRESETS[d.set]; fill(); }
      else if (d.t) { tab = d.t; if (tab === "newton") stop(); }
      else if ("top" in d) { yaw = 0; pitch = 90; }
      else if ("play" in d) {
        if (timer) stop();
        else {
          // 중근이 되는 c를 가운데 두고 D가 양수인 쪽에서 음수인 쪽으로 간다
          const m = q.b * q.b / (4 * q.a); let s = -1.2; if (tab === "newton") tab = "plane";
          timer = setInterval(() => { s = Math.min(1.2, s + 0.02); q.c = m + s * q.a; if (Math.abs(s) < 1e-9) q.c = m; fill(); if (s >= 1.2) stop(); draw(); }, 60);
        }
      }
      draw();
    });
    // 끌어서 돌리기
    let grab = null;
    root.addEventListener("pointerdown", e => { if (tab === "solid" && e.target.tagName === "CANVAS") { grab = [e.clientX, e.clientY, yaw, pitch]; e.target.setPointerCapture(e.pointerId); } });
    root.addEventListener("pointermove", e => {
      if (!grab) return;
      yaw = ((grab[2] + (e.clientX - grab[0]) * 0.5 + 540) % 360) - 180;
      pitch = Math.max(5, Math.min(90, grab[3] + (e.clientY - grab[1]) * 0.4));
      $("[data-view=yaw]").value = yaw; $("[data-view=pitch]").value = pitch; paint3d();
    });
    for (const k of ["pointerup", "pointercancel"]) root.addEventListener(k, () => { grab = null; });
    fill(); draw();
    let width = root.clientWidth;
    addEventListener("resize", () => { if (root.clientWidth !== width) { width = root.clientWidth; draw(); } });
  }

  const root = document.getElementById("root-lab");
  if (root) start(root);
  else document.addEventListener("DOMContentLoaded", () => { const r = document.getElementById("root-lab"); if (r) start(r); });
})();
