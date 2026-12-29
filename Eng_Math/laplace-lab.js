/* 라플라스 변환 실험실: m x'' + c x' + k x = f(t), x(0) = x0, x'(0) = v0 를 라플라스 변환의 결과식으로 풀고 RK4와 비교한다.
   사용법: <div id="laplace-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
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
  const impulse = (q, t) => (t < 0 ? 0 : freeAt(roots(q), 0, 1 / q.m, t));          // 충격 응답 g(t)
  const stepOf = (q, t) => (t < 0 ? 0 : (1 - freeAt(roots(q), 1, 0, t)) / q.k);      // 계단 응답 h(t)
  // 외력 F cos wt 의 정상 상태 P cos wt + Q sin wt. 공진이면 null
  function steady(q) {
    const a = q.k - q.m * q.w * q.w, b = q.c * q.w, d = a * a + b * b;
    return d < 1e-9 ? null : { P: q.F * a / d, Q: q.F * b / d };
  }
  // x(t)를 정상(또는 외력에 의한) 부분과 나머지로 나누어 돌려준다
  function solve(q, t) {
    const r = roots(q);
    if (q.f === "cos") {
      const s = steady(q);
      if (!s) { const force = q.F / (2 * q.m * q.w) * t * Math.sin(q.w * t), free = freeAt(r, q.x0, q.v0, t); return { x: force + free, main: force, rest: free }; }
      const main = s.P * Math.cos(q.w * t) + s.Q * Math.sin(q.w * t), rest = freeAt(r, q.x0 - s.P, q.v0 - q.w * s.Q, t);
      return { x: main + rest, main, rest };
    }
    const main = q.f === "step" ? q.F * stepOf(q, t - q.a) : q.f === "pulse" ? q.F * (stepOf(q, t - q.a) - stepOf(q, t - q.a - q.d)) : q.f === "hit" ? q.F * impulse(q, t - q.a) : 0;
    const rest = freeAt(r, q.x0, q.v0, t);
    return { x: main + rest, main, rest };
  }
  // 비교용: 미분방정식을 시간에 따라 직접 계산하는 RK4. 외력이 바뀌는 시각에서 끊어 계산한다
  function rk4(q, T, n) {
    const cuts = [0, ...(q.f === "step" || q.f === "hit" ? [q.a] : q.f === "pulse" ? [q.a, q.a + q.d] : []), T].filter((v, i, s) => v <= T && s.indexOf(v) === i).sort((a, b) => a - b);
    let x = q.x0, v = q.v0;
    const out = [[0, x]];
    for (let j = 0; j < cuts.length; j++) {
      const t0 = cuts[j], t1 = cuts[j + 1];
      if (q.f === "hit" && t0 === q.a) v += q.F / q.m;                                // 충격은 속도를 한순간에 바꾼다
      if (t1 === undefined) break;
      const on = q.f === "step" ? t0 >= q.a : q.f === "pulse" ? t0 >= q.a && t0 < q.a + q.d : false;
      const acc = (t, x, v) => ((q.f === "cos" ? q.F * Math.cos(q.w * t) : on ? q.F : 0) - q.c * v - q.k * x) / q.m;
      const steps = Math.max(1, Math.ceil((t1 - t0) / T * n)), h = (t1 - t0) / steps;
      for (let i = 0; i < steps; i++) {
        const t = t0 + i * h, a1 = acc(t, x, v), v2 = v + h / 2 * a1, a2 = acc(t + h / 2, x + h / 2 * v, v2), v3 = v + h / 2 * a2, a3 = acc(t + h / 2, x + h / 2 * v2, v3), v4 = v + h * a3, a4 = acc(t + h, x + h * v3, v4);
        x += h / 6 * (v + 2 * v2 + 2 * v3 + v4); v += h / 6 * (a1 + 2 * a2 + 2 * a3 + a4);
        out.push([t + h, x]);
      }
    }
    return out;
  }
  // 정의 화면: 함수, 변환, 수렴하는 s의 시작
  const FUNCS = {
    one: { name: "1", f: () => 1, F: s => 1 / s, from: () => 0, card: "①" },
    exp: { name: "e^(at)", f: (t, a) => Math.exp(a * t), F: (s, a) => 1 / (s - a), from: a => a, card: "②", a: true },
    cos: { name: "cos 2t", f: t => Math.cos(2 * t), F: s => s / (s * s + 4), from: () => 0, card: "③" },
    sin: { name: "sin 2t", f: t => Math.sin(2 * t), F: s => 2 / (s * s + 4), from: () => 0, card: "④" },
    ramp: { name: "t", f: t => t, F: s => 1 / (s * s), from: () => 0, card: "⑦ (a = 0)" }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { roots, freeAt, freeCoef, impulse, stepOf, steady, solve, rk4, FUNCS };
    return;
  }

  /* ---------- 화면 ---------- */

  const BLUE = "#1865F2", RED = "#c2410c", GREEN = "#15803d", INK = "#444";
  const FORCES = { none: "없음", cos: "F cos ωt", step: "계단: t = a부터 F", pulse: "펄스: t = a부터 b 동안 F", hit: "충격: t = a에 크기 F" };
  const TABS = { resp: "운동", pole: "극점 지도", steps: "풀이 5단계", area: "변환의 뜻(넓이)" };
  const BASE = { m: 1, c: 2, k: 5, x0: 1, v0: 0, f: "none", F: 1, w: 1, a: 2, d: 3, T: 10 };
  const PRESETS = {
    e1a: ["예제 1(a) 두 실근", { c: 3, k: 2 }],
    e1b: ["예제 1(b) 중근", { c: 2, k: 1 }],
    e1c: ["예제 1(c) 복소근", {}],
    e2: ["예제 2 강제진동", { x0: 0, f: "cos", F: 10, w: 1, T: 20 }],
    e3: ["예제 3 공진", { c: 0, k: 4, x0: 0, f: "cos", F: 1, w: 2, T: 20 }],
    step: ["보충: 계단 입력", { x0: 0, f: "step", F: 5, a: 2 }],
    hit: ["보충: 충격 입력", { x0: 0, f: "hit", F: 2, a: 2 }],
    beat: ["보충: 맥놀이", { c: 0, k: 4, x0: 0, f: "cos", F: 1, w: 1.8, T: 40 }]
  };
  const CSS = `
#laplace-lab{font-size:15px;line-height:1.6;color:#333}
#laplace-lab *{box-sizing:border-box}
#laplace-lab .row{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:10px 0}
#laplace-lab label{display:flex;align-items:center;gap:8px}
#laplace-lab .wide{flex:1 1 240px}
#laplace-lab input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
#laplace-lab input[type=number]{width:84px}
#laplace-lab select,#laplace-lab input[type=number]{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#laplace-lab output{font-weight:bold;min-width:2.6em}
#laplace-lab button{font:inherit;padding:7px 14px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#laplace-lab button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
#laplace-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#laplace-lab svg{display:block;width:100%;height:auto}
#laplace-lab .scroll{overflow-x:auto}
#laplace-lab table{border-collapse:collapse;width:100%;margin:12px 0;font-size:14px}
#laplace-lab th,#laplace-lab td{border:1px solid #d5d9e2;padding:5px 7px;text-align:right;font-variant-numeric:tabular-nums}
#laplace-lab th{background:#eef2fb;text-align:center}
#laplace-lab .note{margin:8px 0;color:#555;font-size:14px}
#laplace-lab .eq{margin:8px 0;font-size:16px;font-weight:bold}
#laplace-lab ol{padding-left:1.4em;margin:10px 0}
#laplace-lab ol li{margin:10px 0}
#laplace-lab .f{display:block;margin:4px 0;padding:6px 10px;background:#f4f6f9;border-radius:6px;overflow-wrap:anywhere}
@media (max-width:480px){#laplace-lab table{font-size:12.5px}#laplace-lab th,#laplace-lab td{padding:4px}}
@media print{#laplace-lab .row{display:none}}`;

  // 수를 짧게 쓴다. 소수 넷째 자리까지, 끝의 0은 지운다
  const n = v => { const r = +v.toFixed(4); return (Object.is(r, -0) ? 0 : r).toString().replace("-", "−"); };
  const fix = (v, d) => v.toFixed(d).replace(/^-(0\.?0*)$/, "$1").replace("-", "−");
  // [계수, 이름] 들을 더하기 식으로. 계수가 0인 항은 뺀다
  function sum(list) {
    const parts = list.filter(([c]) => Math.abs(c) >= 5e-5);
    if (!parts.length) return "0";
    return parts.map(([c, name], i) => {
      const a = n(Math.abs(c)), body = name ? (a === "1" ? name : a + " " + name) : a;
      return (i ? (c < 0 ? " − " : " + ") : c < 0 ? "−" : "") + body;
    }).join("");
  }
  const ex = (p, v = "t") => (Math.abs(p) < 5e-5 ? "" : `e<sup>${Math.abs(p + 1) < 5e-5 ? "−" : Math.abs(p - 1) < 5e-5 ? "" : n(p)}${v}</sup>`);
  const wt = (w, v = "t") => (Math.abs(w - 1) < 5e-5 ? "" : n(w)) + v;
  const shift = p => (Math.abs(p) < 5e-5 ? "s" : `(s ${p < 0 ? "+" : "−"} ${n(Math.abs(p))})`);
  const frac = (a, b) => `(${a}) ÷ (${b})`;
  const im = v => (Math.abs(v - 1) < 5e-5 ? "" : n(v)) + "i";
  // 0인 덩어리는 빼고, 음수로 시작하면 빼기로 잇는다
  const join = list => list.filter(v => v !== "0").reduce((a, b) => (a ? a + (b[0] === "−" ? " − " + b.slice(1) : " + " + b) : b), "") || "0";
  // 처음 위치 a, 처음 속도 b인 자유운동의 변환을 부분분수로 쓴다
  function partial(r, a, b) {
    const { A, B } = freeCoef(r, a, b), one = (c, d) => (Math.abs(c) < 5e-5 ? "0" : `${n(c)} ÷ ${d}`);
    if (r.type === "over") return join([one(A, shift(r.p1)), one(B, shift(r.p2))]);
    if (r.type === "crit") return join([one(A, shift(r.sg)), one(B, shift(r.sg) + "²")]);
    const top = sum([[A, shift(r.sg)], [B * r.be, ""]]);
    return top === "0" ? "0" : frac(top, square(r));
  }
  const square = r => `${shift(r.sg)}² + ${n(r.be * r.be)}`;
  function freeText(r, a, b, v = "t") {
    const { A, B } = freeCoef(r, a, b);
    if (Math.abs(A) < 5e-5 && Math.abs(B) < 5e-5) return "0";
    if (r.type === "over") return sum([[A, ex(r.p1, v)], [B, ex(r.p2, v)]]);
    const inner = r.type === "crit" ? sum([[A, ""], [B, v]]) : sum([[A, `cos ${wt(r.be, v)}`], [B, `sin ${wt(r.be, v)}`]]);
    const e = ex(r.sg, v);
    return e ? `${e} (${inner})` : inner;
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
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.title}" font-size="13" fill="${INK}"><clipPath id="lap-clip"><rect x="${L - 6}" y="${T - 6}" width="${W - L - R + 12}" height="${H - T - B + 12}"/></clipPath>${g}<path d="M${L} ${T}V${H - B}H${W - R}" fill="none" stroke="#99a"/><g clip-path="url(#lap-clip)">${c}${o.extra ? o.extra(X, Y) : ""}</g><text x="${L}" y="18">${o.yName}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">${o.xName}</text></svg>`;
  }

  function start(root) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    let q = { ...BASE }, tab = "resp", t = 0, timer = 0, check = [], split = true, range = [-1, 1];
    const g = { f: "one", a: -1, s: 1 };
    const slider = (k, name, min, max, step) => `<label class="wide" data-box="${k}">${name} <input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}"><output data-o="${k}"></output></label>`;
    root.innerHTML = `
<div class="row" data-main>${Object.entries(PRESETS).map(([k, v]) => `<button type="button" data-set="${k}">${v[0]}</button>`).join("")}</div>
<div data-main><div class="row">${slider("m", "질량 m", 0.5, 4, 0.5)}${slider("c", "감쇠 c", 0, 6, 0.1)}${slider("k", "강성 k", 0.5, 10, 0.5)}</div>
<div class="row">${slider("x0", "처음 위치 x(0)", -2, 2, 0.1)}${slider("v0", "처음 속도 x′(0)", -4, 4, 0.1)}</div>
<div class="row"><label>외력 f(t) <select data-k="f">${Object.entries(FORCES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label></div>
<div class="row">${slider("F", "크기 F", -10, 10, 0.5)}${slider("w", "외력의 각진동수 ω", 0.1, 5, 0.1)}${slider("a", "시작 시각 a", 0, 8, 0.5)}${slider("d", "길이 b", 0.5, 8, 0.5)}</div>
<p class="eq" data-eq></p></div>
<div class="row" role="tablist" aria-label="보기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div>
<div class="row" data-time><button type="button" data-play>▶ 재생</button><label class="wide">시각 t <input type="range" data-time-k min="0" step="0.02"><output data-o="t"></output></label>
<label>시간 범위 <select data-k="T"><option>10</option><option>20</option><option>40</option></select></label><label><input type="checkbox" data-split checked>두 부분으로 나누어 보기</label></div>
<div class="row" data-area><label>함수 f(t) <select data-g="f">${Object.entries(FUNCS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select></label>
<label class="wide" data-abox>a <input type="range" data-g="a" min="-2" max="1" step="0.1"><output data-o="ga"></output></label><label class="wide">s <input type="range" data-g="s" min="0.1" max="4" step="0.1"><output data-o="gs"></output></label></div>
<div data-out role="tabpanel"></div>`;
    const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)], out = $("[data-out]");
    const see = (e, on) => { e.style.display = on ? "" : "none"; };
    const names = () => (q.f === "cos" ? (steady(q) ? ["정상 상태", "과도 응답"] : ["커지는 부분(공진)", "처음 조건에 의한 부분"]) : ["외력에 의한 부분", "처음 조건에 의한 부분"]);

    function compute() {
      check = rk4(q, q.T, 4000);
      t = Math.min(t, q.T);
      const v = check.map(p => p[1]);
      let lo = Math.min(0, ...v), hi = Math.max(0, ...v);
      if (hi - lo < 1e-6) { lo = -1; hi = 1; }
      range = [lo - 0.12 * (hi - lo), hi + 0.12 * (hi - lo)];
    }
    // 용수철에 매단 물체. 오른쪽이 +x
    function toy(x) {
      const H = 74, big = Math.max(Math.abs(range[0]), Math.abs(range[1])), c = W * 0.55, u = W * 0.33 / big, bx = c + x * u, L = 24, N = 12, e = bx - 20;
      let p = `M${L} 40H${L + 8}`;
      for (let i = 0; i < N; i++) p += `L${(L + 8 + (e - L - 16) * (i + 0.5) / N).toFixed(1)} ${i % 2 ? 50 : 30}`;
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="용수철에 매단 물체"><path d="M${L} 14V62H${W - 14}" stroke="#8a93a5" stroke-width="2" fill="none"/><path d="M${c.toFixed(1)} 8V68" stroke="#aab" stroke-dasharray="3 3"/><path d="${p}L${e.toFixed(1)} 40H${bx.toFixed(1)}" fill="none" stroke="#777" stroke-width="2"/><rect x="${(bx - 20).toFixed(1)}" y="20" width="40" height="40" rx="5" fill="${BLUE}"/></svg>`;
    }

    const views = {
      resp() {
        const ts = Array.from({ length: 801 }, (_, i) => i / 800 * q.T), all = ts.map(v => solve(q, v)), now = solve(q, t);
        const pts = k => ts.map((v, i) => [v, all[i][k]]), lines = [], [n1, n2] = names(), show = split && q.f !== "none";
        let y = range;
        if (show) {
          const v = all.flatMap(a => [a.main, a.rest]), lo = Math.min(range[0], ...v), hi = Math.max(range[1], ...v);
          y = [lo, hi]; lines.push({ color: GREEN, dash: "6 4", pts: pts("main") }, { color: RED, dash: "2 4", pts: pts("rest") });
        }
        lines.push({ color: BLUE, w: 2.5, pts: pts("x") });
        const every = 200, dots = check.filter((_, i) => i % every === 0).map(([a, b]) => ({ x: a, y: b, color: INK, r: 3 }));
        const diff = Math.max(...check.filter((_, i) => i % 20 === 0).map(([a, b]) => Math.abs(solve(q, a).x - b)));
        dots.push({ x: t, y: now.x, color: BLUE, fill: BLUE, r: 6 });
        return toy(now.x) + plot({ title: "운동 그래프", xName: "시간 t", yName: "위치 x(t)", x: [0, q.T], y, lines, dots }) +
          `<p class="note"><b style="color:${BLUE}">━</b> 라플라스 변환으로 구한 답 &nbsp; ○ 미분방정식을 직접 계산한 값(RK4)${show ? ` &nbsp; <b style="color:${GREEN}">╌</b> ${n1} &nbsp; <b style="color:${RED}">┈</b> ${n2}` : ""}</p>` +
          table([`t = ${n(t)}`, "x(t)", ...(q.f === "none" ? [] : [n1, n2])], [["값", fix(now.x, 4), ...(q.f === "none" ? [] : [fix(now.main, 4), fix(now.rest, 4)])]]) +
          `<p class="note">두 계산의 최대 차이는 ${diff < 1e-6 ? "0.000001보다 작습니다" : "약 " + diff.toPrecision(2) + "입니다"}. 길은 달라도 답은 같습니다.</p>`;
      },
      pole() {
        const r = roots(q), P = r.type === "under" ? [[r.sg, r.be], [r.sg, -r.be]] : r.type === "over" ? [[r.p1, 0], [r.p2, 0]] : [[r.sg, 0]];
        const E = q.f === "cos" ? [[0, q.w], [0, -q.w]] : q.f === "step" ? [[0, 0]] : [];
        const xm = Math.max(3, ...P.map(p => -p[0] + 0.6)), ym = Math.max(3, ...[...P, ...E].map(p => Math.abs(p[1]) + 0.6));
        const extra = (X, Y) => `<rect x="${X(0)}" y="0" width="1000" height="1000" fill="${RED}" fill-opacity="0.07"/>` +
          E.map(([a, b]) => `<rect x="${X(a) - 8}" y="${Y(b) - 8}" width="16" height="16" fill="none" stroke="${GREEN}" stroke-width="2.5"/>`).join("") +
          P.map(([a, b]) => `<path d="M${X(a) - 6} ${Y(b) - 6}l12 12m0 -12l-12 12" stroke="${BLUE}" stroke-width="3.5"/>`).join("");
        const wn = Math.sqrt(q.k / q.m), ze = q.c / (2 * Math.sqrt(q.k * q.m));
        const say = q.c === 0 ? "극점이 세로축 위에 있습니다. 줄지 않고 계속 진동합니다." : r.type === "under" ? `왼쪽으로 ${n(-r.sg)}만큼 떨어져 있어 ${ex(r.sg)}로 줄고, 세로로 ${n(r.be)}만큼 떨어져 있어 각진동수 ${n(r.be)}로 진동합니다.` : r.type === "crit" ? "두 극점이 한곳에 겹쳤습니다. 진동하지 않는 가장 빠른 경계입니다. t가 곱해진 항이 나옵니다." : "두 극점이 모두 가로축 위에 있습니다. 진동하지 않고 줄어듭니다. 세로축에 가까운 극점이 느린 쪽입니다.";
        return plot({ title: "극점 지도", H: W < 440 ? 300 : 380, xName: "실수부 (줄어드는 빠르기)", yName: "허수부 (진동의 빠르기)", x: [-xm, 1.2], y: [-ym, ym], gridX: true, extra }) +
          `<p class="note"><b style="color:${BLUE}">✕</b> 시스템의 극점(특성근)${E.length ? ` &nbsp; <b style="color:${GREEN}">□</b> 외력의 극점` : ""} &nbsp; 붉은 쪽(오른쪽 절반)에 극점이 있으면 답이 끝없이 커집니다.</p><p>${say}${q.f === "cos" && !steady(q) ? " <b>외력의 극점과 겹쳐 이중 극점이 되었습니다. 이것이 공진입니다.</b>" : ""}</p>` +
          table(["극점", "고유 각진동수 ωₙ", "감쇠비 ζ"], [[r.type === "under" ? `${r.sg ? n(r.sg) + " " : ""}±${r.sg ? " " : ""}${im(r.be)}` : r.type === "over" ? `${n(r.p1)}, ${n(r.p2)}` : `${n(r.sg)} (중근)`, n(wn), n(ze)]]) +
          `<p class="note">감쇠 c를 0에서 6까지 천천히 움직여 보세요. 두 극점이 원을 그리며 가로축으로 다가가고, 만난 뒤에는 양쪽으로 갈라집니다.</p>`;
      },
      steps() {
        const r = roots(q), D = sum([[q.m, "s²"], [q.c, "s"], [q.k, ""]]), delayed = q.f === "step" || q.f === "pulse" || q.f === "hit";
        const esa = a => (a === 0 ? "" : `e<sup>−${n(a) === "1" ? "" : n(a)}s</sup> `);
        const FT = { none: "0", cos: frac(sum([[q.F, "s"]]), `s² + ${n(q.w * q.w)}`), step: `${n(q.F)} ${esa(q.a)}÷ s`, pulse: `${n(q.F)} (${esa(q.a) || "1 "}− ${esa(q.a + q.d)}) ÷ s`, hit: `${n(q.F)} ${esa(q.a)}` }[q.f];
        const sg = v => (v < 0 ? `(${n(v)})` : n(v)), ic = sum([[q.m * q.x0, "s"], [q.m * q.v0 + q.c * q.x0, ""]]), co = v => (v === 1 ? "" : n(v));
        const first = `${co(q.m)}(s²X − s·x(0) − x′(0))${q.c ? ` + ${co(q.c)}(sX − x(0))` : ""} + ${co(q.k)}X = F(s)`;
        const second = `${co(q.m)}(s²X − s·${sg(q.x0)} − ${sg(q.v0)})${q.c ? ` + ${co(q.c)}(sX − ${sg(q.x0)})` : ""} + ${co(q.k)}X = ${FT}`;
        const monic = q.m === 1 ? "" : co(q.m) + " · ";
        const fact = r.type === "over" ? `${D} = ${monic}${shift(r.p1)}${shift(r.p2)}` : r.type === "crit" ? `${D} = ${monic}${shift(r.sg)}²` : `${D} = ${monic ? monic + "(" + square(r) + ")" : square(r)}`;
        const kind = { over: "서로 다른 일차 인수 → 공식 ②", crit: "반복 인수 → 공식 ②와 ⑦", under: q.c ? "인수분해되지 않는 이차식 → 완전제곱 → 공식 ⑤와 ⑥" : "인수분해되지 않는 이차식 → 공식 ③과 ④" }[r.type] + (q.f === "cos" && !steady(q) ? ". 외력의 분모와 똑같아 제곱이 된다(이중 극점) → 공식 ⑧" : "");
        const s = q.f === "cos" ? steady(q) : null;
        let answer, extra = "", pf = "";
        if (q.f === "cos" && s) {
          const st = sum([[s.P, "s"], [s.Q * q.w, ""]]);
          pf = `X(s) = ${join([st === "0" ? "0" : frac(st, `s² + ${n(q.w * q.w)}`), partial(r, q.x0 - s.P, q.v0 - q.w * s.Q)])}`;
          answer = `x(t) = ${join([sum([[s.P, `cos ${wt(q.w)}`], [s.Q, `sin ${wt(q.w)}`]]), freeText(r, q.x0 - s.P, q.v0 - q.w * s.Q)])}`;
          extra = `<p class="note">cos ${wt(q.w)}와 sin ${wt(q.w)}가 있는 앞부분은 외력의 극점 ±${im(q.w)}에서 온 정상 상태이고, 나머지는 시스템의 극점에서 온 과도 응답입니다. F·G(iω) = ${n(s.P)}${Math.abs(s.Q) < 5e-5 ? "" : ` ${s.Q > 0 ? "−" : "+"} ${im(Math.abs(s.Q))}`}이고 진폭은 ${n(Math.hypot(s.P, s.Q))}입니다.</p>`;
        } else if (q.f === "cos") {
          pf = `X(s) = ${join([q.F ? frac(sum([[q.F / q.m, "s"]]), `(s² + ${n(q.w * q.w)})²`) : "0", partial(r, q.x0, q.v0)])}`;
          answer = `x(t) = ${join([sum([[q.F / (2 * q.m * q.w), `t sin ${wt(q.w)}`]]), freeText(r, q.x0, q.v0)])}`;
        }
        else if (!delayed) { pf = `X(s) = ${partial(r, q.x0, q.v0)}`; answer = `x(t) = ${freeText(r, q.x0, q.v0)}`; }
        else {
          const h = q.f === "hit" ? freeText(r, 0, 1 / q.m) : (() => { const z = freeText(r, -1 / q.k, 0); return join([n(1 / q.k), z]); })(), sym = q.f === "hit" ? "g" : "h";
          const late = (c, a) => (c ? `${n(c)} · ${sym}(t − ${n(a)}) u(t − ${n(a)})` : "0");
          answer = `x(t) = ${join([freeText(r, q.x0, q.v0), late(q.F, q.a), q.f === "pulse" ? late(-q.F, q.a + q.d) : "0"])}`;
          extra = `<span class="f">${sym}(t) = ${h}</span><p class="note">${sym}(t)는 ${q.f === "hit" ? "크기 1인 충격에 대한 응답(충격 응답)" : "크기 1인 계단에 대한 응답(계단 응답)"}입니다. e<sup>−as</sup>는 a만큼 늦게 시작한다는 뜻이고, u(t − a)는 t가 a보다 작으면 0, 크면 1입니다(보충 L1).</p>`;
        }
        const zero = solve(q, 0).x;
        return `<ol><li><b>양변을 변환한다.</b> 공식 (가)(나)(다)<span class="f">${first}</span></li>
<li><b>처음 위치와 속도를 넣는다.</b><span class="f">${second}</span></li>
<li><b>X로 묶는다.</b><span class="f">X(s) = { ${join([FT, ic])} } ÷ (${D})</span></li>
<li><b>분모를 인수분해한다.</b> ${kind}<span class="f">${fact}</span></li>
<li><b>부분분수로 쪼개고 공식을 거꾸로 읽는다.</b>${pf ? `<span class="f">${pf}</span>` : ""}<span class="f">${answer}</span>${extra}</li></ol>
<p class="note">검산: 위 식에 t = 0을 넣은 값은 ${n(zero)}, 처음 위치와 같습니다. 수는 소수 넷째 자리에서 반올림했습니다.</p>`;
      },
      area() {
        const F = FUNCS[g.f], a = g.a, T = 10, ts = Array.from({ length: 401 }, (_, i) => i / 400 * T), prod = ts.map(v => [v, F.f(v, a) * Math.exp(-g.s * v)]), ok = g.s > F.from(a) + 1e-9;
        const ys = [...prod.map(p => p[1]), 0, 1, ...(g.f === "cos" || g.f === "sin" ? [-1] : [])], lo = Math.max(-1.3, Math.min(...ys)), hi = Math.min(2, Math.max(...ys));
        // t = 0부터 T까지의 넓이(심프슨 공식)
        const N = 2000, h = T / N; let A = 0;
        for (let i = 0; i <= N; i++) A += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * F.f(i * h, a) * Math.exp(-g.s * i * h);
        A *= h / 3;
        return plot({ title: "가중치를 곱한 넓이", xName: "시간 t", yName: "f(t) e^(−st)", x: [0, T], y: [lo - 0.1, hi + 0.15], fill: prod, lines: [{ color: "#9aa3b5", dash: "5 4", pts: ts.map(v => [v, F.f(v, a)]) }, { color: RED, dash: "2 4", pts: ts.map(v => [v, Math.exp(-g.s * v)]) }, { color: BLUE, w: 2.5, pts: prod }] }) +
          `<p class="note"><b style="color:#7c8597">╌</b> 원래 함수 f(t) &nbsp; <b style="color:${RED}">┈</b> 가중치 e<sup>−st</sup> &nbsp; <b style="color:${BLUE}">━</b> 둘을 곱한 것. 파란 넓이(축 아래는 빼기)가 F(s)입니다.</p>` +
          table(["", "값"], [["t = 0부터 10까지의 넓이", fix(A, 4)], [`공식 ${F.card}의 F(${n(g.s)})`, ok ? fix(F.F(g.s, a), 4) : "없음(발산)"]]) +
          `<p class="note">${ok ? "s를 키우면 가중치가 빨리 줄어 넓이가 작아집니다. s가 작으면 10 뒤쪽의 넓이가 남아 두 값이 조금 다를 수 있습니다." : "가중치가 줄어드는 것보다 함수가 더 빨리(또는 같은 빠르기로) 커져서 넓이가 끝없이 늘어납니다. s가 a보다 커야 합니다(보충 L6)."}</p>`;
      }
    };

    function draw() {
      W = Math.max(300, Math.min(640, out.clientWidth || 560));
      for (const k of ["m", "c", "k", "x0", "v0", "F", "w", "a", "d"]) $(`[data-o=${k}]`).textContent = n(q[k]);
      $$("[data-main]").forEach(e => see(e, tab !== "area")); see($("[data-time]"), tab === "resp"); see($("[data-area]"), tab === "area");
      const late = q.f === "step" || q.f === "pulse" || q.f === "hit";
      see($("[data-box=F]"), q.f !== "none"); see($("[data-box=w]"), q.f === "cos"); see($("[data-box=a]"), late); see($("[data-box=d]"), q.f === "pulse");
      see($("[data-abox]"), !!FUNCS[g.f].a);
      $("[data-o=ga]").textContent = n(g.a); $("[data-o=gs]").textContent = n(g.s);
      $("[data-time-k]").max = q.T; $("[data-time-k]").value = t; $("[data-o=t]").textContent = fix(t, 2);
      $("[data-play]").textContent = timer ? "❚❚ 멈춤" : "▶ 재생";
      const rhs = { none: "0", cos: sum([[q.F, `cos ${wt(q.w)}`]]), step: `${n(q.F)} u(t − ${n(q.a)})`, pulse: `${n(q.F)} (t가 ${n(q.a)}부터 ${n(q.a + q.d)}까지)`, hit: `${n(q.F)} δ(t − ${n(q.a)})` }[q.f];
      $("[data-eq]").innerHTML = `${sum([[q.m, "x″"], [q.c, "x′"], [q.k, "x"]])} = ${rhs}, &nbsp; x(0) = ${n(q.x0)}, x′(0) = ${n(q.v0)}`;
      $$("[data-t]").forEach(e => e.setAttribute("aria-selected", e.dataset.t === tab));
      out.innerHTML = views[tab]();
    }
    const fill = () => { $$("[data-k]").forEach(e => { e.value = q[e.dataset.k]; }); $$("[data-g]").forEach(e => { e.value = g[e.dataset.g]; }); };
    const stop = () => { clearInterval(timer); timer = 0; };
    root.addEventListener("input", e => {
      const d = e.target.dataset, v = e.target.value;
      if ("timeK" in d) { stop(); t = +v; }
      else if ("split" in d) split = e.target.checked;
      else if (d.g) g[d.g] = d.g === "f" ? v : +v;
      else if (d.k) { q[d.k] = d.k === "f" ? v : +v; compute(); }
      draw();
    });
    root.addEventListener("click", e => {
      const d = e.target.closest("button")?.dataset;
      if (!d) return;
      if (d.set) { stop(); q = { ...BASE, ...PRESETS[d.set][1] }; t = 0; fill(); compute(); }
      else if (d.t) { tab = d.t; if (tab !== "resp") stop(); }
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

  const root = document.getElementById("laplace-lab");
  if (root) start(root);
  else document.addEventListener("DOMContentLoaded", () => { const r = document.getElementById("laplace-lab"); if (r) start(r); });
})();
