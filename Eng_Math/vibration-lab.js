/* 기계진동과 전기회로 쌍둥이 실험실: m x'' + c x' + k x = F cos wt 와 L q'' + R q' + q/C = E cos wt 를 한 번에 푼다.
   사용법: <div id="vibration-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 ---------- */

  // 특성근: 종류와 값. over: 서로 다른 두 실근, crit: 중근, under: 켤레복소근 sg ± i be
  function roots(q) {
    const sg = -q.c / (2 * q.m), d = sg * sg - q.k / q.m;
    if (Math.abs(d) < 1e-9) return { type: "crit", sg };
    if (d > 0) return { type: "over", sg, p1: sg + Math.sqrt(d), p2: sg - Math.sqrt(d) };
    return { type: "under", sg, be: Math.sqrt(-d) };
  }
  // 외력이 없을 때 처음 위치 a, 처음 속도 b에서 출발한 운동의 계수
  function freeCoef(r, a, b) {
    if (r.type === "over") return { A: (b - r.p2 * a) / (r.p1 - r.p2), B: (r.p1 * a - b) / (r.p1 - r.p2) };
    if (r.type === "crit") return { A: a, B: b - r.sg * a };
    return { A: a, B: (b - r.sg * a) / r.be };
  }
  function freeAt(r, a, b, t) {
    const { A, B } = freeCoef(r, a, b);
    if (r.type === "over") return A * Math.exp(r.p1 * t) + B * Math.exp(r.p2 * t);
    if (r.type === "crit") return (A + B * t) * Math.exp(r.sg * t);
    return Math.exp(r.sg * t) * (A * Math.cos(r.be * t) + B * Math.sin(r.be * t));
  }
  // 복소 진폭 Z = F / (k - m w² + i c w). 정상 상태 P cos wt + Q sin wt 이면 P = Re Z, Q = -Im Z. 공진(감쇠 0)이면 null
  function steady(q, w = q.w) {
    const a = q.k - q.m * w * w, b = q.c * w, d = a * a + b * b;
    return d < 1e-9 ? null : { P: q.F * a / d, Q: q.F * b / d, amp: Math.abs(q.F) / Math.sqrt(d), lag: Math.atan2(b, a) };
  }
  // 위치 x와 속도 v. h: 제차해(과도), p: 특수해(정상)
  function solve(q, t, x0 = q.x0, v0 = q.v0) {
    const r = roots(q), s = steady(q), w = q.w, c = Math.cos(w * t), n = Math.sin(w * t);
    let a = x0, b = v0, p, pv;
    if (s) { p = s.P * c + s.Q * n; pv = w * (s.Q * c - s.P * n); a -= s.P; b -= w * s.Q; }
    else { const g = q.F / (2 * q.m * w); p = g * t * n; pv = g * (n + w * t * c); }
    // 제차해의 속도도 같은 방정식의 해다. 처음 값만 (속도, 가속도)로 바꾼다
    const h = freeAt(r, a, b, t), hv = freeAt(r, b, -(q.c * b + q.k * a) / q.m, t);
    return { x: h + p, v: hv + pv, h, p };
  }
  // RK4로 직접 계산한 [t, x, v, 외력이 넣은 에너지, 감쇠가 없앤 에너지]
  function rk4(q, T, n) {
    const h = T / n, f = (t, [x, v]) => { const F = q.F * Math.cos(q.w * t); return [v, (F - q.c * v - q.k * x) / q.m, F * v, q.c * v * v]; };
    const add = (y, k, s) => y.map((v, i) => v + s * k[i]), out = [[0, q.x0, q.v0, 0, 0]];
    let y = [q.x0, q.v0, 0, 0];
    for (let i = 0; i < n; i++) {
      const t = i * h, a = f(t, y), b = f(t + h / 2, add(y, a, h / 2)), c = f(t + h / 2, add(y, b, h / 2)), d = f(t + h, add(y, c, h));
      y = y.map((v, j) => v + h / 6 * (a[j] + 2 * b[j] + 2 * c[j] + d[j]));
      out.push([t + h, ...y]);
    }
    return out;
  }
  const energy = (q, x, v) => ({ kin: q.m * v * v / 2, pot: q.k * x * x / 2 });

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { roots, freeAt, steady, solve, rk4, energy };
    return;
  }

  /* ---------- 화면 ---------- */

  const BLUE = "#1865F2", RED = "#c2410c", GREEN = "#15803d", INK = "#444", GRAY = "#9aa3b5";
  const TABS = { twin: "쌍둥이 운동", energy: "에너지", curve: "공진 곡선", init: "처음 조건" };
  const BASE = { m: 1, c: 2, k: 5, x0: 1, v0: 0, F: 0, w: 1, T: 10 };
  const PRESETS = {
    a1: ["예제 A ① 과감쇠", { c: 3, k: 2 }, "twin"],
    a2: ["예제 A ② 임계감쇠", { c: 2, k: 1 }, "twin"],
    a3: ["예제 A ③ 부족감쇠", {}, "twin"],
    b1: ["예제 B 강제진동", { x0: 0, F: 10, T: 20 }, "twin"],
    b2: ["예제 B 공진", { c: 0, k: 4, x0: 0, F: 1, w: 2, T: 20 }, "twin"],
    en: ["보충: 에너지 주고받기", { c: 0.2, k: 4, T: 20 }, "energy"],
    q: ["보충: 뾰족한 공진", { c: 0.2, k: 4, x0: 0, F: 1, w: 2, T: 40 }, "curve"]
  };
  const CSS = `
#vibration-lab{font-size:15px;line-height:1.6;color:#333}
#vibration-lab *{box-sizing:border-box}
#vibration-lab .row{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:10px 0}
#vibration-lab label{display:flex;align-items:center;gap:8px}
#vibration-lab .wide{flex:1 1 240px}
#vibration-lab input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
#vibration-lab input[type=number]{width:84px}
#vibration-lab select,#vibration-lab input[type=number]{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#vibration-lab output{font-weight:bold;min-width:2.6em}
#vibration-lab button{font:inherit;padding:7px 14px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#vibration-lab button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
#vibration-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#vibration-lab svg{display:block;width:100%;height:auto}
#vibration-lab .scroll{overflow-x:auto}
#vibration-lab table{border-collapse:collapse;width:100%;margin:12px 0;font-size:14px}
#vibration-lab th,#vibration-lab td{border:1px solid #d5d9e2;padding:5px 7px;text-align:right;font-variant-numeric:tabular-nums}
#vibration-lab th{background:#eef2fb;text-align:center}
#vibration-lab .note{margin:8px 0;color:#555;font-size:14px}
#vibration-lab .eq{margin:8px 0;font-size:16px;font-weight:bold}
#vibration-lab .pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px}
#vibration-lab .pair>div{border:1px solid #d5d9e2;border-radius:8px;padding:8px}
#vibration-lab .pair b{display:block;text-align:center}
@media (max-width:480px){#vibration-lab table{font-size:12.5px}#vibration-lab th,#vibration-lab td{padding:4px}}
@media print{#vibration-lab .row{display:none}}`;

  const n = v => { const r = +v.toFixed(4); return (Object.is(r, -0) ? 0 : r).toString().replace("-", "−"); };
  const fix = (v, d) => v.toFixed(d).replace(/^-(0\.?0*)$/, "$1").replace("-", "−");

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
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.title}" font-size="13" fill="${INK}"><clipPath id="vib-clip"><rect x="${L - 6}" y="${T - 6}" width="${W - L - R + 12}" height="${H - T - B + 12}"/></clipPath>${g}<path d="M${L} ${T}V${H - B}H${W - R}" fill="none" stroke="#99a"/><g clip-path="url(#vib-clip)">${c}${o.extra ? o.extra(X, Y) : ""}</g><text x="${L}" y="18">${o.yName}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">${o.xName}</text></svg>`;
  }

  function start(root) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    let q = { ...BASE }, tab = "twin", t = 0, timer = 0, path = [], box = {};
    const slider = (k, name, min, max, step) => `<label class="wide" data-box="${k}">${name} <input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}"><output data-o="${k}"></output></label>`;
    root.innerHTML = `
<div class="row">${Object.entries(PRESETS).map(([k, v]) => `<button type="button" data-set="${k}">${v[0]}</button>`).join("")}</div>
<div class="row">${slider("m", "질량 m = 인덕턴스 L", 0.5, 4, 0.5)}${slider("c", "감쇠 c = 저항 R", 0, 6, 0.1)}${slider("k", "강성 k = 1/C", 0.5, 10, 0.5)}</div>
<div class="row">${slider("x0", "처음 위치 = 처음 전하", -2, 2, 0.1)}${slider("v0", "처음 속도 = 처음 전류", -4, 4, 0.1)}</div>
<div class="row">${slider("F", "외력 F = 전압 E", 0, 10, 0.5)}${slider("w", "외력의 각진동수 ω", 0.1, 5, 0.1)}</div>
<p class="eq" data-eq></p>
<div class="row" role="tablist" aria-label="보기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div>
<div class="row" data-time><button type="button" data-play>▶ 재생</button><label class="wide">시각 t <input type="range" data-time-k min="0" step="0.02"><output data-o="t"></output></label>
<label>시간 범위 <select data-k="T"><option>10</option><option>20</option><option>40</option></select></label></div>
<div data-out role="tabpanel"></div>`;
    const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)], out = $("[data-out]");
    const grid = (N = 800) => Array.from({ length: N + 1 }, (_, i) => i / N * q.T);
    const span = v => { let lo = Math.min(0, ...v), hi = Math.max(0, ...v); if (hi - lo < 1e-6) { lo = -1; hi = 1; } return [lo - 0.1 * (hi - lo), hi + 0.1 * (hi - lo)]; };

    function compute() {
      path = rk4(q, q.T, 4000);
      t = Math.min(t, q.T);
      box = { x: span(path.map(p => p[1])), X: Math.max(1e-6, ...path.map(p => Math.abs(p[1]))), V: Math.max(1e-6, ...path.map(p => Math.abs(p[2]))) };
    }
    const arrow = (x, y, len, color) => (Math.abs(len) < 2 ? "" : `<path d="M${x} ${y}h${len.toFixed(1)}m${len > 0 ? -7 : 7} -5l${len > 0 ? 7 : -7} 5l${len > 0 ? -7 : 7} 5" fill="none" stroke="${color}" stroke-width="3"/>`);
    // 자동차 바퀴 위의 차체처럼 용수철과 감쇠기에 매단 물체
    function mech(x, v) {
      const bx = 175 + 55 * x / box.X, L = 20, N = 10, e = bx - 25;
      let p = `M${L} 38H${L + 8}`;
      for (let i = 0; i < N; i++) p += `L${(L + 8 + (e - L - 16) * (i + 0.5) / N).toFixed(1)} ${i % 2 ? 46 : 30}`;
      const mid = (L + e) / 2;
      return `<svg viewBox="0 0 300 130" role="img" aria-label="용수철과 감쇠기에 매단 물체" font-size="13" fill="${INK}"><path d="M${L} 12V98H290" fill="none" stroke="#8a93a5" stroke-width="2"/><path d="M175 6V104" stroke="#aab" stroke-dasharray="3 3"/><path d="${p}L${e.toFixed(1)} 38H${(e + 4).toFixed(1)}" fill="none" stroke="${GREEN}" stroke-width="2"/><path d="M${L} 78H${mid.toFixed(1)}M${(mid + 16).toFixed(1)} 68H${(mid - 8).toFixed(1)}V88H${(mid + 16).toFixed(1)}M${mid.toFixed(1)} 71V85M${(mid + 16).toFixed(1)} 78H${e.toFixed(1)}" fill="none" stroke="${RED}" stroke-width="2"/><path d="M${mid.toFixed(1)} 78H${(mid + 16).toFixed(1)}" stroke="none"/><rect x="${e.toFixed(1)}" y="22" width="50" height="74" rx="5" fill="${BLUE}"/><text x="${bx.toFixed(1)}" y="64" text-anchor="middle" fill="#fff" font-weight="bold">m</text>${arrow(bx, 112, 45 * v / box.V, INK)}<text x="8" y="126">화살표: 속도 v</text></svg>`;
    }
    // RLC 직렬 회로. 축전기 판의 색과 굵기는 전하, 화살표는 전류
    function circuit(x, i) {
      const s = Math.abs(x) / box.X, up = x >= 0, plate = (y, plus) => `<path d="M236 ${y}H284" stroke="${s < 0.01 ? "#777" : plus ? RED : BLUE}" stroke-width="${(3 + 5 * s).toFixed(1)}"/>`;
      return `<svg viewBox="0 0 300 130" role="img" aria-label="RLC 직렬 회로" font-size="13" fill="${INK}"><path d="M40 48V22H70M126 22H160M212 22H260V56M260 72V104H40V80" fill="none" stroke="#777" stroke-width="2"/><circle cx="40" cy="64" r="16" fill="#fff" stroke="${INK}" stroke-width="2"/><text x="40" y="69" text-anchor="middle">E</text><path d="M70 22q7 -16 14 0q7 -16 14 0q7 -16 14 0q7 -16 14 0" fill="none" stroke="${BLUE}" stroke-width="2.5"/><text x="98" y="42" text-anchor="middle">L</text><path d="M160 22l4 -8l8 16l8 -16l8 16l8 -16l8 16l4 -8h4" fill="none" stroke="${RED}" stroke-width="2.5"/><text x="186" y="48" text-anchor="middle">R</text>${plate(58, up)}${plate(70, !up)}<text x="228" y="69" text-anchor="end">C</text>${s < 0.01 ? "" : `<text x="292" y="58" text-anchor="middle" font-weight="bold">${up ? "+" : "−"}</text><text x="292" y="82" text-anchor="middle" font-weight="bold">${up ? "−" : "+"}</text>`}${arrow(150, 104, 45 * -i / box.V, INK)}<text x="8" y="126">화살표: 전류 i, 판의 굵기: 전하 q</text></svg>`;
    }
    const kindOf = () => { const z = q.c / (2 * Math.sqrt(q.k * q.m)); return q.c === 0 ? "감쇠 없음" : Math.abs(z - 1) < 1e-6 ? "임계감쇠" : z > 1 ? "과감쇠" : "부족감쇠"; };

    const views = {
      twin() {
        const s = solve(q, t), ts = grid(), all = ts.map(v => solve(q, v)), lines = [];
        let y = box.x;
        if (q.F) { const v = all.flatMap(a => [a.h, a.p, a.x]); y = span(v); lines.push({ color: GREEN, dash: "6 4", pts: ts.map((v, i) => [v, all[i].p]) }, { color: RED, dash: "2 4", pts: ts.map((v, i) => [v, all[i].h]) }); }
        lines.push({ color: BLUE, w: 2.5, pts: ts.map((v, i) => [v, all[i].x]) });
        const dots = path.filter((_, i) => i % 200 === 0).map(p => ({ x: p[0], y: p[1], color: INK, r: 3 }));
        dots.push({ x: t, y: s.x, color: BLUE, fill: BLUE, r: 6 });
        const r = roots(q), root2 = r.type === "over" ? `${n(r.p1)}, ${n(r.p2)}` : r.type === "crit" ? `${n(r.sg)} (중근)` : `${r.sg ? n(r.sg) + " " : ""}± ${n(r.be)}i`;
        return `<div class="pair"><div><b>기계</b>${mech(s.x, s.v)}</div><div><b>전기</b>${circuit(s.x, s.v)}</div></div>` +
          plot({ title: "위치와 전하의 그래프", xName: "시간 t", yName: "위치 x(t) = 전하 q(t)", x: [0, q.T], y, lines, dots }) +
          `<p class="note"><b style="color:${BLUE}">━</b> 전체 해 &nbsp; ○ 수치 계산(RK4)${q.F ? ` &nbsp; <b style="color:${GREEN}">╌</b> 특수해 x<sub>p</sub> &nbsp; <b style="color:${RED}">┈</b> 제차해 x<sub>h</sub>` : ""}</p>` +
          table([`t = ${n(t)}`, "위치 x = 전하 q", "속도 v = 전류 i"], [["값", fix(s.x, 4), fix(s.v, 4)]]) +
          table(["특성근", "고유 각진동수 ω₀", "감쇠비 ζ", "종류"], [[root2, n(Math.sqrt(q.k / q.m)), n(q.c / (2 * Math.sqrt(q.k * q.m))), kindOf()]]);
      },
      energy() {
        const s = solve(q, t), e = energy(q, s.x, s.v), ts = path.filter((_, i) => i % 8 === 0), E = ts.map(p => energy(q, p[1], p[2])), now = path[Math.min(path.length - 1, Math.round(t / q.T * 4000))];
        const tot = E.map(a => a.kin + a.pot), lines = [{ color: BLUE, dash: "6 4", pts: ts.map((p, i) => [p[0], E[i].kin]) }, { color: GREEN, dash: "2 4", pts: ts.map((p, i) => [p[0], E[i].pot]) }, { color: INK, w: 2.5, pts: ts.map((p, i) => [p[0], tot[i]]) }];
        const e0 = energy(q, q.x0, q.v0), hi = Math.max(1e-6, ...tot), a = e0.kin + e0.pot;
        return plot({ title: "에너지 그래프", xName: "시간 t", yName: "에너지", x: [0, q.T], y: [-0.03 * hi, 1.1 * hi], lines, dots: [{ x: t, y: e.kin + e.pot, color: INK, fill: INK, r: 5 }] }) +
          `<p class="note"><b style="color:${BLUE}">╌</b> ½mv² = ½Li² (움직임, 자기장) &nbsp; <b style="color:${GREEN}">┈</b> ½kx² = q²/2C (용수철, 전기장) &nbsp; <b>━</b> 둘의 합</p>` +
          table([`t = ${n(t)}`, "값"], [["움직임의 에너지", fix(e.kin, 4)], ["저장된 에너지", fix(e.pot, 4)], ["합", fix(e.kin + e.pot, 4)], ["처음 에너지", fix(a, 4)], ["외력이 넣은 에너지", fix(now[3], 4)], ["감쇠가 없앤 에너지", fix(now[4], 4)], ["처음 + 넣은 − 없앤", fix(a + now[3] - now[4], 4)]]) +
          `<p class="note">"합"과 "처음 + 넣은 − 없앤"이 늘 같습니다. 에너지는 사라지지 않고 자리만 옮기거나 열이 됩니다(보충 M3).</p>`;
      },
      curve() {
        const F = q.F || 1, p = { ...q, F }, w0 = Math.sqrt(q.k / q.m), end = Math.max(3, Math.ceil(2 * w0 * 2) / 2), ws = Array.from({ length: 801 }, (_, i) => 0.005 + i / 800 * (end - 0.005));
        const S = ws.map(w => steady(p, w)), st = F / q.k, cap = Math.min(12, Math.max(2, 1.2 * Math.max(...S.map(s => (s ? s.amp / st : 0))))), now = steady(p), deg = 180 / Math.PI;
        const half = S.map((s, i) => [ws[i], s ? s.lag * deg : 90]);
        const z = q.c / (2 * Math.sqrt(q.k * q.m)), peak = z < Math.SQRT1_2 ? w0 * Math.sqrt(1 - 2 * z * z) : 0;
        const wt = q.w * t, len = 52, dial = now ? `<svg viewBox="0 0 300 130" style="max-width:420px;margin:0 auto" role="img" aria-label="회전하는 화살표" font-size="13" fill="${INK}"><circle cx="75" cy="65" r="${len}" fill="none" stroke="#d5d9e2"/><path d="M75 65l${(len * Math.cos(wt)).toFixed(1)} ${(-len * Math.sin(wt)).toFixed(1)}" stroke="${RED}" stroke-width="3"/><path d="M75 65l${(len * Math.cos(wt - now.lag)).toFixed(1)} ${(-len * Math.sin(wt - now.lag)).toFixed(1)}" stroke="${BLUE}" stroke-width="3"/><circle cx="75" cy="65" r="3" fill="${INK}"/><text x="150" y="46" fill="${RED}">외력 F e^(iωt)</text><text x="150" y="68" fill="${BLUE}">응답 Z e^(iωt)</text><text x="150" y="90">늦음 φ = ${fix(now.lag * deg, 1)}°</text></svg>` : "";
        return plot({ title: "진폭의 공진 곡선", xName: "외력의 각진동수 ω", yName: "진폭 ÷ (F/k)", x: [0, end], y: [0, cap], lines: [{ color: GRAY, dash: "3 4", w: 1.5, pts: [[w0, 0], [w0, cap]] }, { color: BLUE, w: 2.5, pts: S.map((s, i) => [ws[i], s ? s.amp / st : 1e4]) }], dots: now ? [{ x: q.w, y: Math.min(cap, now.amp / st), color: BLUE, fill: BLUE, r: 6 }] : [] }) +
          plot({ title: "늦음 곡선", H: 200, xName: "외력의 각진동수 ω", yName: "늦음 φ (도)", x: [0, end], y: [0, 185], lines: [{ color: GRAY, dash: "3 4", w: 1.5, pts: [[w0, 0], [w0, 185]] }, { color: RED, w: 2.5, pts: half }], dots: now ? [{ x: q.w, y: now.lag * deg, color: RED, fill: RED, r: 6 }] : [] }) + dial +
          table(["", "값"], [["고유 각진동수 ω₀ (회색 점선)", n(w0)], ["진폭이 가장 큰 ω", peak ? n(peak) : "봉우리 없음"], ["감쇠비 ζ", n(z)], ["Q = 1/(2ζ)", z ? n(1 / (2 * z)) : "무한대"], [`ω = ${n(q.w)}의 진폭`, now ? n(now.amp) : "끝없이 커짐"], [`ω = ${n(q.w)}의 늦음 φ`, now ? fix(now.lag * deg, 2) + "°" : "–"]]) +
          `<p class="note">${q.F ? "" : "외력이 0이라 F = 1로 계산해 보여 줍니다. "}첫 그래프의 세로축은 외력을 아주 천천히 줄 때의 변위 F/k의 몇 배인지입니다. ω = ω₀에서 이 값은 Q와 같고 늦음은 늘 90°입니다(보충 M5, M6). 도는 화살표는 방향만 비교하도록 같은 길이로 그렸습니다.</p>`;
      },
      init() {
        const cases = [[q.x0, q.v0, BLUE, ""], [q.x0 + 2, q.v0, RED, "6 4"], [q.x0 - 1, q.v0 + 3, GREEN, "2 4"]], ts = grid(500);
        const lines = cases.map(([a, b, color, dash]) => ({ color, dash, w: 2.2, pts: ts.map(v => [v, solve(q, v, a, b).x]) }));
        const y = span(lines.flatMap(l => l.pts.map(p => p[1]))), v = cases.map(([a, b]) => solve(q, t, a, b).x), gap = Math.max(...v) - Math.min(...v);
        return plot({ title: "처음 조건 비교", xName: "시간 t", yName: "위치 x(t)", x: [0, q.T], y, lines, dots: cases.map(([, , color], i) => ({ x: t, y: v[i], color, fill: color, r: 5 })) }) +
          table(["출발", "처음 위치", "처음 속도", `t = ${n(t)}의 위치`], cases.map(([a, b], i) => [["━ 파랑", "╌ 빨강", "┈ 초록"][i], n(a), n(b), fix(v[i], 4)])) +
          `<p class="note">세 값의 가장 큰 차이는 ${fix(gap, 4)}입니다. ${q.c ? "감쇠가 있으면 차이가 사라지고 모두 같은 정상 상태로 모입니다. 처음 조건은 제차해(과도 응답)만 바꿉니다." : "감쇠가 없으면 제차해가 사라지지 않아 끝까지 모이지 않습니다."}</p>`;
      }
    };

    function draw() {
      W = Math.max(300, Math.min(640, out.clientWidth || 560));
      for (const k of ["m", "c", "k", "x0", "v0", "F", "w"]) $(`[data-o=${k}]`).textContent = n(q[k]);
      $("[data-time-k]").max = q.T; $("[data-time-k]").value = t; $("[data-o=t]").textContent = fix(t, 2);
      $("[data-play]").textContent = timer ? "❚❚ 멈춤" : "▶ 재생";
      const co = v => (v === 1 ? "" : n(v) + " "), side = (a, b, d) => `${co(q.m)}${a} ${q.c ? `+ ${co(q.c)}${b} ` : ""}+ ${co(q.k)}${d} = ${q.F ? `${co(q.F)}cos ${q.w === 1 ? "" : n(q.w)}t` : "0"}`;
      $("[data-eq]").innerHTML = `${side("x″", "x′", "x")} &nbsp;⇔&nbsp; ${side("q″", "q′", "q")}`;
      $$("[data-t]").forEach(e => e.setAttribute("aria-selected", e.dataset.t === tab));
      out.innerHTML = views[tab]();
    }
    const fill = () => $$("[data-k]").forEach(e => { e.value = q[e.dataset.k]; });
    const stop = () => { clearInterval(timer); timer = 0; };
    root.addEventListener("input", e => {
      const d = e.target.dataset;
      if ("timeK" in d) { stop(); t = +e.target.value; }
      else if (d.k) { q[d.k] = +e.target.value; compute(); }
      draw();
    });
    root.addEventListener("click", e => {
      const d = e.target.closest("button")?.dataset;
      if (!d) return;
      if (d.set) { stop(); const [, v, go] = PRESETS[d.set]; q = { ...BASE, ...v }; tab = go; t = 0; fill(); compute(); }
      else if (d.t) tab = d.t;
      else if ("play" in d) {
        if (timer) stop();
        else { if (t >= q.T) t = 0; timer = setInterval(() => { t = Math.min(q.T, t + 0.05 * Math.max(1, q.T / 20)); if (t >= q.T) stop(); draw(); }, 50); }
      }
      draw();
    });
    fill(); compute(); draw();
    let width = root.clientWidth;
    addEventListener("resize", () => { if (root.clientWidth !== width) { width = root.clientWidth; draw(); } });
  }

  const root = document.getElementById("vibration-lab");
  if (root) start(root);
  else document.addEventListener("DOMContentLoaded", () => { const r = document.getElementById("vibration-lab"); if (r) start(r); });
})();
