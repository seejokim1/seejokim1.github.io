/* 1차원 비정상 열전달 실험실: du/dt = u'' + f 를 FDM, FEM, FVM과 세타 방법(양해법, 음해법, 크랭크-니콜슨)으로 푼다.
   사용법: <div id="heat1d-unsteady-app"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 문제 ---------- */

  const PI = Math.PI, E = Math.E;
  /* 문제 p: { f: 열원, L: 왼쪽 경계, R: 오른쪽 경계, ic: 처음 온도의 모양, T1, T2: 처음 온도 }
     경계 { t, v, Bi }  t = temp: 온도 v로 고정, zero: 단열, flux: 막대로 들어오는 열 v, conv: 온도 v인 바깥과 대류(비오 수 Bi)
     temp가 아니면 모두 "들어오는 열 = g - B u(벽)"으로 쓴다 */
  const isT = c => c.t === "temp";
  const robin = c => (c.t === "conv" ? { B: c.Bi, g: c.Bi * c.v } : { B: 0, g: c.t === "flux" ? c.v : 0 });
  const VIDEO = { f: 1, L: { t: "temp", v: 1, Bi: 1 }, R: { t: "temp", v: E, Bi: 1 }, ic: "line", T1: 1, T2: E };

  // 처음 온도를 [시작, 끝, 상수, 기울기] 조각으로 쓴다
  const ICS = {
    line: { name: "직선: T₁에서 T₂로", two: true, parts: (a, b) => [[0, 1, a, b - a]] },
    flat: { name: "균일: 모두 T₁", two: false, parts: a => [[0, 1, a, 0]] },
    mid: { name: "가운데만 T₁, 나머지 T₂", two: true, parts: (a, b) => [[0, 0.3, b, 0], [0.3, 0.7, a, 0], [0.7, 1, b, 0]] },
    half: { name: "왼쪽 절반 T₁, 오른쪽 절반 T₂", two: true, parts: (a, b) => [[0, 0.5, a, 0], [0.5, 1, b, 0]] }
  };
  const parts = p => ICS[p.ic].parts(p.T1, p.T2);
  function u0(p, x) {             // 끊어진 곳에서는 양쪽의 평균
    const v = parts(p).filter(s => x >= s[0] - 1e-9 && x <= s[1] + 1e-9).map(s => s[2] + s[3] * x);
    return v.reduce((a, b) => a + b, 0) / v.length;
  }

  // 이론해: 경계 조건을 맞추는 이차식 + 사라지는 모드의 합. 고유값 m은 부호가 바뀌는 곳을 찾아 이분법으로 구한다
  function theory(p) {
    const l = robin(p.L), r = robin(p.R), lt = isT(p.L), rt = isT(p.R), free = !lt && !rt && l.B + r.B === 0;
    let A = 0, C = 0, Q = -p.f, rate = 0;                                    // A + C x + Q x²/2 + rate t
    if (free) { C = -l.g; Q = l.g + r.g; rate = p.f + Q; }                   // 정상 상태가 없는 경우
    else {
      // 왼쪽: C = B A - g (또는 A = v). 오른쪽: C + Q = g - B (A + C + Q/2) (또는 A + C + Q/2 = v)
      const a1 = lt ? 1 : l.B, c1 = lt ? 0 : -1, b1 = lt ? p.L.v : l.g;
      const a2 = rt ? 1 : r.B, c2 = rt ? 1 : 1 + r.B, b2 = rt ? p.R.v - Q / 2 : r.g - Q - r.B * Q / 2;
      const D = a1 * c2 - a2 * c1;
      A = (b1 * c2 - b2 * c1) / D; C = (a1 * b2 - a2 * b1) / D;
    }
    const phi = (m, x) => (lt ? Math.sin(m * x) : Math.cos(m * x) + l.B / m * Math.sin(m * x));
    const dphi = (m, x) => (lt ? m * Math.cos(m * x) : -m * Math.sin(m * x) + l.B * Math.cos(m * x));
    const F = m => (rt ? phi(m, 1) : dphi(m, 1) + r.B * phi(m, 1));
    const modes = [];
    let x0 = 1e-4, f0 = F(x0);
    while (modes.length < 400) {
      const x1 = x0 + 0.05, f1 = F(x1);
      if (f0 * f1 < 0) {
        let a = x0, b = x1;
        for (let i = 0; i < 48; i++) { const c = (a + b) / 2; if (F(c) * f0 > 0) a = c; else b = c; }
        const m = (a + b) / 2, m2 = m * m;
        const sq = x => (x * (dphi(m, x) ** 2 / m2 + phi(m, x) ** 2) - phi(m, x) * dphi(m, x) / m2) / 2;
        // (처음 온도 - 이차식) × phi의 적분: 부분 적분을 되풀이한다
        const G = (x, c, k) => {
          const g = c + k * x - A - C * x - Q * x * x / 2, dg = k - C - Q * x;
          return -g * dphi(m, x) / m2 + dg * phi(m, x) / m2 - Q * dphi(m, x) / (m2 * m2);
        };
        modes.push([m, parts(p).reduce((s, [c, d, v, k]) => s + G(d, v, k) - G(c, v, k), 0) / (sq(1) - sq(0))]);
      }
      x0 = x1; f0 = f1;
    }
    const mean0 = free ? parts(p).reduce((s, [c, d, v, k]) => s + v * (d - c) + k * (d * d - c * c) / 2, 0) - C / 2 - Q / 6 : 0;
    const steady = x => A + C * x + Q * x * x / 2;
    return {
      steady: free ? null : steady, rate, slow: free ? PI : modes[0][0],
      at(x, t) {
        if (t === 0) return u0(p, x);
        let s = mean0 + steady(x) + rate * t;
        for (const [m, c] of modes) { const d = m * m * t; if (d > 45) break; s += c * phi(m, x) * Math.exp(-d); }
        return s;
      }
    };
  }

  /* ---------- 공간: M du/dt + K u = F ---------- */

  // M과 K는 대칭 3중 대각 행렬이다. md, kd: 대각, mo, ko: 옆. 온도를 정한 끝의 절점은 미지수에서 뺀다
  function nodes(p, N, mass, k, load, wall) {
    const h = 1 / N, i0 = isT(p.L) ? 1 : 0, i1 = isT(p.R) ? N - 1 : N, s = { x: [], md: [], kd: [], F: [], mo: mass[1], ko: -k };
    for (let i = i0; i <= i1; i++) {
      const half = i === 0 || i === N ? 0.5 : 1;                             // 끝 절점은 반 칸을 맡는다
      s.x.push(i * h); s.md.push(half * mass[0]); s.kd.push(half * 2 * k); s.F.push(half * load);
    }
    const end = (c, i) => {
      if (isT(c)) s.F[i] += k * c.v;
      else { const { B, g } = robin(c); s.kd[i] += B * wall; s.F[i] += g * wall; }
    };
    end(p.L, 0); end(p.R, s.x.length - 1);
    return s;
  }
  const fdm = (p, N) => nodes(p, N, [1, 0], N * N, p.f, N);
  const fem = (p, N, lumped) => nodes(p, N, lumped ? [1 / N, 0] : [4 / (6 * N), 1 / (6 * N)], N, p.f / N, 1);
  function fvm(p, N) {
    const d = 1 / N, s = { x: [], md: [], kd: [], F: [], mo: 0, ko: -1 / d };
    for (let i = 0; i < N; i++) { s.x.push((i + 0.5) * d); s.md.push(d); s.kd.push((i ? 1 / d : 0) + (i < N - 1 ? 1 / d : 0)); s.F.push(p.f * d); }
    const end = (c, i) => {                                                  // 벽까지 반 칸
      if (isT(c)) { s.kd[i] += 2 / d; s.F[i] += 2 / d * c.v; return; }
      const { B, g } = robin(c), w = 1 + B * d / 2;
      s.kd[i] += B / w; s.F[i] += g / w;
    };
    end(p.L, 0); end(p.R, N - 1);
    return s;
  }
  const METHODS = { FDM: fdm, FEM: fem, FVM: fvm };

  /* ---------- 시간: (M + th dt K) u_new = (M - (1 - th) dt K) u + dt F ---------- */

  // 옆 값이 모두 off인 3중 대각 행렬을 토마스 알고리즘으로 푼다
  function thomas(di, off, rhs) {
    const n = di.length, d = di.slice(), r = rhs.slice(), u = new Array(n);
    for (let i = 1; i < n; i++) {
      const m = off / d[i - 1];
      d[i] -= m * off;
      r[i] -= m * r[i - 1];
    }
    u[n - 1] = r[n - 1] / d[n - 1];
    for (let i = n - 2; i >= 0; i--) u[i] = (r[i] - off * u[i + 1]) / d[i];
    return u;
  }
  function step(s, u, dt, th) {
    const b = -(1 - th) * dt, bo = s.mo + b * s.ko;
    const rhs = u.map((v, i) => (s.md[i] + b * s.kd[i]) * v + bo * ((u[i - 1] || 0) + (u[i + 1] || 0)) + dt * s.F[i]);
    return thomas(s.md.map((m, i) => m + th * dt * s.kd[i]), s.mo + th * dt * s.ko, rhs);
  }
  // soft: 처음 두 걸음을 음해법 반걸음 네 번으로 바꾼다
  function march(p, s, dt, steps, th, soft) {
    const all = [s.x.map(x => u0(p, x))];
    for (let k = 0; k < steps; k++) {
      const u = all[k];
      if (u.some(v => Math.abs(v) > 1e30)) { all.push(u); continue; }      // 이미 폭발했으면 멈춘다
      all.push(soft && k < 2 ? step(s, step(s, u, dt / 2, 1), dt / 2, 1) : step(s, u, dt, th));
    }
    return all;
  }
  const maxError = (ex, s, u, t) => Math.max(...s.x.map((x, i) => Math.abs(u[i] - ex.at(x, t))));

  // 양해법의 실제 한계 r = 2 N² / (가장 큰 고윳값). K - m M의 음수 피벗이 모두 음수가 되는 m을 이분법으로 찾는다
  function limitR(s, N) {
    const above = m => {
      let d = 1;
      const o = s.ko - m * s.mo;
      for (let i = 0; i < s.kd.length; i++) { d = s.kd[i] - m * s.md[i] - (i ? o * o / d : 0); if (d >= 0) return false; }
      return true;
    };
    let a = 0, b = 1e6 * N * N;
    for (let i = 0; i < 80; i++) { const c = (a + b) / 2; if (above(c)) b = c; else a = c; }
    return 2 * N * N / b;
  }

  // 증폭률. w = kh. FDM과 FVM은 4 sin²(w/2), FEM은 질량 행렬로 한 번 더 나눈다
  function lambda(w, consistent) {
    const s2 = Math.sin(w / 2) ** 2;
    return 4 * s2 / (consistent ? 1 - 2 * s2 / 3 : 1);
  }
  const gain = (w, r, th, consistent) => (1 - (1 - th) * r * lambda(w, consistent)) / (1 + th * r * lambda(w, consistent));

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { VIDEO, ICS, theory, METHODS, march, maxError, limitR, gain };
    return;
  }

  /* ---------- 화면 ---------- */

  const COLOR = { FDM: "#c2410c", FEM: "#15803d", FVM: "#1865F2", exact: "#444" };
  const SCHEMES = [["0", "양해법 (θ = 0)"], ["1", "음해법 (θ = 1)"], ["0.5", "크랭크–니콜슨 (θ = 1/2)"]];
  const RS = [0.1, 1 / 6, 0.2, 0.3, 0.4, 0.5, 0.55, 0.6, 1, 2, 5, 10, 20, 50];
  const RNAME = RS.map(r => (Math.abs(r - 1 / 6) < 1e-9 ? "1/6" : String(r)));
  const TABS = { temp: "온도", time: "가운데 온도", gain: "증폭률", order: "정확도" };
  const temp = v => ({ t: "temp", v, Bi: 1 }), zero = { t: "zero", v: 0, Bi: 1 }, conv = (v, Bi) => ({ t: "conv", v, Bi });
  const HOT = { f: 0, L: temp(0), R: temp(0), ic: "mid", T1: 1, T2: 0 };
  const PRESETS = {
    good: ["① 영상 조건 (r = 0.4)", {}],
    boom: ["② 양해법 폭발 (r = 0.55)", { r: 6, on: ["FDM"], n: 60 }],
    fem: ["③ FEM만 폭발 (r = 0.2)", { r: 2, on: ["FDM", "FEM"], n: 38 }],
    ring: ["④ 크랭크–니콜슨의 진동", { p: HOT, th: 0.5, N: 40, r: 11, on: ["FDM"], n: 5 }],
    wall: ["⑤ 오른쪽 벽 단열", { p: { f: 1, L: temp(1), R: zero, ic: "flat", T1: 1, T2: 1 }, th: 1, n: 100 }],
    air: ["⑥ 오른쪽 벽 대류", { p: { f: 0, L: temp(1), R: conv(0, 2), ic: "flat", T1: 1, T2: 1 }, th: 1, n: 50 }],
    shock: ["⑦ 벽을 갑자기 데우기", { p: { f: 0, L: temp(1), R: temp(0), ic: "flat", T1: 0, T2: 0 }, th: 1, n: 5 }],
    box: ["⑧ 양쪽 단열", { p: { f: 0, L: zero, R: zero, ic: "half", T1: 1, T2: 0 }, th: 1, n: 25 }]
  };
  const BASE = { p: VIDEO, th: 0, N: 10, r: 4, on: ["FDM", "FVM"], n: 25, lumped: false, soft: false };
  const fresh = o => { const q = { ...BASE, ...o }; return { ...q, on: [...q.on], p: { ...q.p, L: { ...q.p.L }, R: { ...q.p.R } } }; };
  const BCS = { temp: ["온도 고정", "온도"], zero: ["단열", ""], flux: ["열 넣기", "들어오는 열"], conv: ["대류", "바깥 온도"] };

  const CSS = `
#heat1d-unsteady-app{font-size:15px;line-height:1.6;color:#333}
#heat1d-unsteady-app *{box-sizing:border-box}
#heat1d-unsteady-app .row{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:10px 0}
#heat1d-unsteady-app label{display:flex;align-items:center;gap:8px}
#heat1d-unsteady-app .wide{flex:1 1 260px}
#heat1d-unsteady-app input[type=range]{flex:1;min-width:100px;accent-color:#1865F2}
#heat1d-unsteady-app input[type=number]{width:84px}
#heat1d-unsteady-app select,#heat1d-unsteady-app input[type=number]{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#heat1d-unsteady-app output{font-weight:bold;min-width:2.6em}
#heat1d-unsteady-app button{font:inherit;padding:7px 14px;border:1px solid #1865F2;border-radius:6px;background:#fff;color:#1865F2;cursor:pointer}
#heat1d-unsteady-app button[aria-selected=true]{background:#1865F2;color:#fff;font-weight:bold}
#heat1d-unsteady-app :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#heat1d-unsteady-app svg{display:block;width:100%;height:auto}
#heat1d-unsteady-app .scroll{overflow-x:auto}
#heat1d-unsteady-app table{border-collapse:collapse;width:100%;margin:12px 0;font-size:14px}
#heat1d-unsteady-app th,#heat1d-unsteady-app td{border:1px solid #d5d9e2;padding:5px 7px;text-align:right;font-variant-numeric:tabular-nums}
#heat1d-unsteady-app th{background:#eef2fb;text-align:center}
#heat1d-unsteady-app .zero{color:#aab}
#heat1d-unsteady-app .note{margin:8px 0;color:#555;font-size:14px}
@media (max-width:480px){#heat1d-unsteady-app table{font-size:12.5px}#heat1d-unsteady-app th,#heat1d-unsteady-app td{padding:4px}}
#heat1d-unsteady-app fieldset{border:1px solid #d5d9e2;border-radius:8px;padding:2px 12px;margin:10px 0;min-width:0}
#heat1d-unsteady-app legend{font-weight:bold;padding:0 6px}
@media (prefers-reduced-motion:reduce){#heat1d-unsteady-app *{transition:none}}
@media print{#heat1d-unsteady-app .row{display:none}}`;

  const fix = (v, d) => v.toFixed(d).replace("-", "−");
  const err = v => (v > 1e29 ? "폭발" : v < 1e-12 ? "0" : v >= 1 && v < 10 ? v.toFixed(2) : v.toExponential(2).replace(/e([+-])(\d+)/, (_, g, d) =>
    " × 10" + (g === "-" ? "⁻" : "") + [...d].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join("")));

  function table(head, rows) {
    return `<div class="scroll"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>` +
      rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`).join("") + "</tbody></table></div>";
  }
  function ticks(lo, hi, count) {
    const raw = (hi - lo) / count, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw * (1 - 1e-9));
    const out = [];
    for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
    return { out, digits: Math.max(0, -Math.floor(Math.log10(st) + 1e-9)) };
  }
  // 표식: FDM 동그라미, FEM 세모, FVM 네모
  function mark(k, x, y) {
    const c = `fill="#fff" stroke="${COLOR[k]}" stroke-width="2"`;
    if (k === "FDM") return `<circle cx="${x}" cy="${y}" r="5" ${c}/>`;
    if (k === "FEM") return `<path d="M${x} ${y - 5}l5 8.5h-10z" ${c}/>`;
    return `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" ${c}/>`;
  }

  let plotWidth = 560;
  // o: {title, yName, xName, x: [0, 끝], y: [lo, hi], lines: [{color, pts, dash, w}], marks: [{k, pts}], h: 가로선}
  function plot(o) {
    const W = plotWidth, H = W < 440 ? 270 : 330, L = 52, R = 16, T = 34, B = 42, [lo, hi] = o.y, end = o.x[1];
    const X = x => +(L + x / end * (W - L - R)).toFixed(1);
    const Y = y => +(H - B - (Math.max(-1e4, Math.min(1e4, y)) - lo) / (hi - lo) * (H - T - B)).toFixed(1);
    const ty = ticks(lo, hi, 6), tx = ticks(0, end, W < 440 ? 4 : 5);
    let g = "";
    for (const v of ty.out) g += `<path d="M${L} ${Y(v)}H${W - R}" stroke="#e3e7ef"/><text x="${L - 9}" y="${Y(v) + 4}" text-anchor="end">${fix(v, ty.digits)}</text>`;
    for (const v of tx.out) g += `<text x="${X(v)}" y="${H - B + 18}" text-anchor="middle">${+v.toFixed(tx.digits)}</text>`;
    for (const v of o.h || []) g += `<path d="M${L} ${Y(v)}H${W - R}" stroke="#777" stroke-dasharray="2 3"/>`;
    let c = "";
    for (const l of o.lines) c += `<polyline fill="none" stroke="${l.color}" stroke-width="${l.w || 2}" ${l.dash ? `stroke-dasharray="${l.dash}"` : ""} points="${l.pts.map(p => X(p[0]) + "," + Y(p[1])).join(" ")}"/>`;
    for (const m of o.marks || []) c += m.pts.filter(p => p[1] >= lo && p[1] <= hi).map(p => mark(m.k, X(p[0]), Y(p[1]))).join("");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.title}" font-size="13" fill="#444"><clipPath id="hua-clip"><rect x="${L - 6}" y="${T - 6}" width="${W - L - R + 12}" height="${H - T - B + 12}"/></clipPath>
${g}<path d="M${L} ${T}V${H - B}H${W - R}" fill="none" stroke="#99a"/><g clip-path="url(#hua-clip)">${c}</g><text x="${L}" y="18">${o.yName}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${o.xName}</text></svg>`;
  }

  function start(root) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    let q = fresh({}), tab = "temp", run = null, timer = 0, orderCache = "";
    root.innerHTML = `
<div class="row">${Object.entries(PRESETS).map(([k, v]) => `<button type="button" data-set="${k}">${v[0]}</button>`).join("")}</div>
<fieldset><legend>경계 조건과 초기 조건</legend>
${[["L", "왼쪽 벽"], ["R", "오른쪽 벽"]].map(([s, name]) => `<div class="row"><label>${name} <select data-bc="${s}.t">${Object.entries(BCS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join("")}</select></label><label data-vbox="${s}"><span></span> <input type="number" step="0.1" data-bc="${s}.v"></label><label data-bbox="${s}">비오 수 Bi <input type="number" step="0.5" min="0" data-bc="${s}.Bi"></label></div>`).join("")}
<div class="row"><label>처음 온도 <select data-p="ic">${Object.entries(ICS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select></label><label>T₁ <input type="number" step="0.1" data-p="T1"></label><label data-t2>T₂ <input type="number" step="0.1" data-p="T2"></label></div>
<div class="row"><label>열원 ε <input type="number" step="0.5" data-p="f"></label></div></fieldset>
<div class="row"><label class="wide">시간 방법 <select data-k="th">${SCHEMES.map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label></div>
<div class="row"><label>칸의 수 N <select data-k="N"><option>10</option><option>20</option><option>40</option></select></label>
<label class="wide">r = Δt/h² <input type="range" data-k="r" min="0" max="${RS.length - 1}" step="1"><output data-o="r"></output></label></div>
<div class="row">${Object.keys(METHODS).map(k => `<label style="color:${COLOR[k]};font-weight:bold"><input type="checkbox" data-m="${k}"><svg viewBox="0 0 16 16" style="width:16px" aria-hidden="true">${mark(k, 8, 8)}</svg>${k}</label>`).join("")}<span>━ 이론해</span></div>
<div class="row"><label><input type="checkbox" data-k="lumped">FEM에 집중 질량 쓰기</label><label data-softbox><input type="checkbox" data-k="soft">처음 두 걸음을 음해법 반걸음 4번으로</label></div>
<div class="row"><button type="button" data-play>▶ 재생</button><button type="button" data-one>한 걸음</button><button type="button" data-zero>처음으로</button>
<label class="wide">걸음 <input type="range" data-k="n" min="0" step="1"><output data-o="n"></output></label></div>
<div class="row" role="tablist" aria-label="결과 보기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div>
<div data-out role="tabpanel"></div>`;
    const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
    const out = $("[data-out]");
    const consistent = k => k === "FEM" && !q.lumped;
    const stable = k => q.th !== 0 || RS[q.r] <= run.limit[k] + 1e-6;

    function compute() {
      const p = q.p, ex = theory(p), dt = RS[q.r] / q.N ** 2, end = Math.max(0.5, Math.min(3, 3 / ex.slow ** 2));
      const steps = Math.max(20, Math.min(2000, Math.ceil(end / dt - 1e-9)));
      run = { p, ex, dt, steps, sys: {}, u: {}, limit: {} };
      for (const k of q.on) {
        run.sys[k] = METHODS[k](p, q.N, q.lumped);
        run.limit[k] = limitR(run.sys[k], q.N);
        run.u[k] = march(p, run.sys[k], dt, steps, q.th, q.soft && q.th === 0.5);
      }
      q.n = Math.min(q.n, steps);
      // 그래프의 세로 범위: 이론해와 처음 온도가 지나는 범위에 여유를 둔다
      const v = [];
      for (let i = 0; i <= 20; i++) for (const t of [0, 0.01, 0.05, 0.2, 1]) v.push(ex.at(i / 20, t * steps * dt));
      let lo = Math.min(...v), hi = Math.max(...v);
      if (hi - lo < 1e-6) { lo -= 0.5; hi += 0.5; }
      run.y = [lo - 0.25 * (hi - lo), hi + 0.25 * (hi - lo)];
    }
    // 온도를 정한 끝은 미지수가 아니므로 그래프에서 이어 준다
    const ends = (k, u) => [...(isT(run.p.L) ? [[0, run.p.L.v]] : []), ...run.sys[k].x.map((x, i) => [x, u[i]]), ...(isT(run.p.R) ? [[1, run.p.R.v]] : [])];
    // 가운데 온도. FVM은 칸의 수가 짝수라 가운데 두 셀의 평균을 쓴다
    const middle = (k, u) => { const x = run.sys[k].x, i = x.findIndex(v => v > 0.5 - 1e-9); return Math.abs(x[i] - 0.5) < 1e-9 ? u[i] : (u[i - 1] + u[i]) / 2; };
    // 평균 온도. 절점 방법은 꺾은선의 넓이, FVM은 셀 값의 평균
    const mean = (k, u) => (k === "FVM" ? u.reduce((a, b) => a + b, 0) / u.length : ends(k, u).reduce((s, b, i, a) => (i ? s + (b[0] - a[i - 1][0]) * (b[1] + a[i - 1][1]) / 2 : 0), 0));
    const exactMean = t => { let s = 0; for (let i = 0; i < 400; i++) s += run.ex.at((i + 0.5) / 400, t); return s / 400; };

    const views = {
      temp() {
        const t = q.n * run.dt, grid = Array.from({ length: 201 }, (_, i) => i / 200);
        const lines = [{ color: COLOR.exact, pts: grid.map(x => [x, run.ex.at(x, t)]) }];
        if (run.ex.steady) lines.unshift({ color: "#9aa3b5", dash: "2 4", w: 1.5, pts: grid.map(x => [x, run.ex.steady(x)]) });
        if (q.n) lines.unshift({ color: "#c3c9d6", w: 1.5, pts: grid.map(x => [x, u0(run.p, x)]) });
        for (const k of q.on) lines.push({ color: COLOR[k], dash: "5 4", w: 1.5, pts: ends(k, run.u[k][q.n]) });
        const [lo, hi] = run.y, off = q.on.some(k => run.u[k][q.n].some(v => v < lo || v > hi));
        return plot({ title: "온도 분포", yName: `온도 u  (t = ${+t.toFixed(4)})`, xName: "위치 x", x: [0, 1], y: [lo, hi], lines, marks: q.on.map(k => ({ k, pts: run.sys[k].x.map((x, i) => [x, run.u[k][q.n][i]]) })) }) +
          table(["방법", "r의 한계", "판정", "최대 오차"], q.on.map(k => [k, q.th ? "없음" : run.limit[k].toFixed(3), stable(k) ? "안정" : "<b>불안정</b>", err(maxError(run.ex, run.sys[k], run.u[k][q.n], t))])) +
          (off ? `<p class="note"><b>그래프 밖으로 나간 값이 있습니다.</b> 크기는 표의 최대 오차로 확인하세요.</p>` : "") +
          `<p class="note">검은 선은 이론해, 회색 선은 처음 온도, 회색 점선은 정상 상태입니다. ${run.ex.steady ? "" : `양쪽 벽이 온도를 붙잡지 않아 정상 상태가 하나로 정해지지 않습니다. ${Math.abs(run.ex.rate) < 1e-9 ? "평균 온도는 변하지 않습니다." : `평균 온도는 시간 1마다 ${fix(run.ex.rate, 2)}만큼 변합니다.`} `}r의 한계는 이 격자와 경계 조건에서 행렬의 고윳값으로 구한 값입니다. 최대 오차는 FDM과 FEM은 절점에서, FVM은 셀 중심에서 잽니다.</p>`;
      },
      time() {
        const end = run.steps * run.dt, grid = Array.from({ length: 201 }, (_, i) => i / 200 * end);
        const skip = Math.ceil(run.steps / 400);
        const curve = grid.map(t => [t, run.ex.at(0.5, t)]), cs = curve.map(c => c[1]);
        let lo = Math.min(...cs), hi = Math.max(...cs);
        const pad = Math.max(0.3 * (hi - lo), 0.02); lo -= pad; hi += pad;
        const lines = [{ color: COLOR.exact, pts: curve }];
        for (const k of q.on) lines.push({ color: COLOR[k], dash: "5 4", pts: run.u[k].map((u, i) => [i * run.dt, middle(k, u)]).filter((_, i) => i % skip === 0) });
        // 폭발하면 그래프를 벗어난 곳에서 선을 끊는다
        for (const l of lines) { const i = l.pts.findIndex(p => p[1] < lo - 2 * (hi - lo) || p[1] > hi + 2 * (hi - lo)); if (i > 0) l.pts = l.pts.slice(0, i + 1); }
        const t = q.n * run.dt;
        return plot({ title: "가운데 온도의 시간 변화", yName: "가운데 온도 u(0.5, t)", xName: "시간 t", x: [0, end], y: [lo, hi], lines, marks: q.on.map(k => ({ k, pts: [[t, middle(k, run.u[k][q.n])]] })) }) +
          table([`t = ${+t.toFixed(4)}`, "가운데 온도", "평균 온도"], [["이론해", fix(run.ex.at(0.5, t), 4), fix(exactMean(t), 4)], ...q.on.map(k => [k, ...[middle, mean].map(f => { const v = f(k, run.u[k][q.n]); return Math.abs(v) > 1e4 ? "폭발" : fix(v, 4); })])]) +
          `<p class="note">표식은 지금 걸음의 값입니다. FVM은 가운데에 셀 중심이 없어 양옆 두 셀의 평균을 씁니다.</p>`;
      },
      gain() {
        const r = RS[q.r], grid = Array.from({ length: 201 }, (_, i) => i / 200), kinds = [["FDM", false], ...(q.lumped ? [] : [["FEM", true]])];
        const lines = [{ color: COLOR.exact, pts: grid.map(s => [s, Math.exp(-r * (s * PI) ** 2)]) }, ...kinds.map(([k, c]) => ({ color: COLOR[k], dash: "5 4", pts: grid.map(s => [s, gain(s * PI, r, q.th, c)]) }))];
        return plot({ title: "증폭률 그래프", yName: "한 걸음의 증폭률 G", xName: "파동의 촘촘함 kh/π (1 = 지그재그)", x: [0, 1], y: [-1.6, 1.2], h: [1, -1], lines }) +
          table(["방법", "지그재그(kh = π)의 G", "뜻"], kinds.map(([k, c]) => {
            const g = gain(PI, r, q.th, c);
            return [k === "FDM" ? (q.lumped ? "FDM · FVM · 집중 질량 FEM" : "FDM · FVM") : "FEM", fix(g, 3), g < -1 - 1e-9 ? "걸음마다 커진다: 폭발" : g < -0.5 ? "부호가 바뀌며 천천히 줄어든다: 진동" : g < 0 ? "부호가 바뀌지만 빨리 사라진다" : "출렁이지 않고 줄어든다"];
          })) +
          `<p class="note">점선이 −1 아래로 내려가면 그 파동은 걸음마다 커집니다. 검은 선은 이론해의 증폭률입니다. 벽의 영향은 뺀 값입니다.</p>`;
      },
      order() {
        if (orderCache) return orderCache;
        const p = VIDEO, ex = theory(p), div = (v, i) => err(v[i]) + (i ? ` (÷${(v[i - 1] / v[i]).toFixed(1)})` : "");
        // 시간: 같은 격자에서 Δt를 아주 작게 한 답과 비교한다
        const s = fdm(p, 80), last = (dt, th) => march(p, s, dt, Math.round(0.1 / dt), th).pop(), ref = last(2e-5, 0.5);
        const dts = [0.01, 0.005, 0.0025], te = th => dts.map(dt => Math.max(...last(dt, th).map((v, i) => Math.abs(v - ref[i]))));
        const be = te(1), cn = te(0.5);
        const Ns = [10, 20, 40], se = r => Ns.map(N => { const g = fdm(p, N); return maxError(ex, g, march(p, g, r / N ** 2, Math.round(0.1 * N * N / r), 0).pop(), 0.1); });
        const a = se(0.4), b = se(1 / 6);
        return orderCache = `<p><b>시간 간격만 반으로 줄이기</b> (FDM, N = 80, t = 0.1)</p>` +
          table(["Δt", "음해법", "크랭크–니콜슨"], dts.map((d, i) => [d, div(be, i), div(cn, i)])) +
          `<p><b>r을 그대로 두고 칸을 두 배로 늘리기</b> (FDM 양해법, t = 0.1)</p>` +
          table(["칸의 수 N", "r = 0.4", "r = 1/6"], Ns.map((N, i) => [N, div(a, i), div(b, i)])) +
          `<p class="note">괄호는 오차가 몇 분의 1이 됐는지입니다. ÷2이면 1차, ÷4이면 2차, ÷16이면 4차 정확도입니다. 이 화면은 위의 설정과 상관없이 늘 영상 문제로 계산합니다.</p>`;
      }
    };

    function draw() {
      plotWidth = Math.max(300, Math.min(640, out.clientWidth || 560));
      $("[data-o=r]").textContent = RNAME[q.r];
      $("[data-k=n]").max = run.steps; $("[data-k=n]").value = q.n;
      $("[data-o=n]").textContent = q.n;
      $("[data-play]").textContent = timer ? "❚❚ 멈춤" : "▶ 재생";
      $("[data-softbox]").hidden = q.th !== 0.5; $("[data-softbox]").style.display = q.th !== 0.5 ? "none" : "";
      $$("[data-t]").forEach(e => e.setAttribute("aria-selected", e.dataset.t === tab));
      out.innerHTML = q.on.length || tab === "gain" || tab === "order" ? views[tab]() : `<p class="note">방법을 하나 이상 고르세요.</p>`;
    }
    function fill() {
      for (const k of ["th", "N", "r"]) $(`[data-k=${k}]`).value = q[k];
      $("[data-k=lumped]").checked = q.lumped; $("[data-k=soft]").checked = q.soft;
      $$("[data-m]").forEach(e => { e.checked = q.on.includes(e.dataset.m); });
      $$("[data-bc]").forEach(e => { const [s, k] = e.dataset.bc.split("."); e.value = k === "t" ? q.p[s].t : +q.p[s][k].toFixed(4); });
      $$("[data-p]").forEach(e => { const v = q.p[e.dataset.p]; e.value = typeof v === "number" ? +v.toFixed(4) : v; });
      show();
    }
    // 고른 조건에 필요한 칸만 보인다
    function show() {
      const see = (e, on) => { e.style.display = on ? "" : "none"; };
      for (const s of ["L", "R"]) {
        const t = q.p[s].t, box = $(`[data-vbox=${s}]`);
        see(box, t !== "zero"); box.firstElementChild.textContent = BCS[t][1];
        see($(`[data-bbox=${s}]`), t === "conv");
      }
      see($("[data-t2]"), ICS[q.p.ic].two);
    }
    function stop() { clearInterval(timer); timer = 0; }
    function play() {
      if (timer) { stop(); return; }
      if (q.n >= run.steps) q.n = 0;
      if (tab === "gain" || tab === "order") tab = "temp";
      timer = setInterval(() => {
        q.n = Math.min(run.steps, q.n + Math.max(1, Math.round(run.steps / 120)));
        if (q.n >= run.steps) stop();
        draw();
      }, run.steps <= 40 ? 400 : 70);
    }

    root.addEventListener("input", e => {
      const d = e.target.dataset, k = d.k;
      if (k === "n") { stop(); q.n = +e.target.value; draw(); return; }
      stop();
      if (d.bc || d.p) {
        const v = e.target.tagName === "SELECT" ? e.target.value : parseFloat(e.target.value);
        const [s, name] = d.bc ? d.bc.split(".") : [];
        if (typeof v === "number" && (!Number.isFinite(v) || Math.abs(v) > 1000 || (name === "Bi" && v < 0))) return;
        if (d.bc) q.p[s][name] = v; else q.p[d.p] = v;
        q.n = 0; show();
      }
      else if (d.m) q.on = $$("[data-m]").filter(x => x.checked).map(x => x.dataset.m);
      else if (k === "lumped" || k === "soft") q[k] = e.target.checked;
      else if (k) { q[k] = +e.target.value; if (k !== "th") q.n = 0; }
      compute(); draw();
    });
    root.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      const d = b.dataset;
      if (d.set) { stop(); q = fresh(PRESETS[d.set][1]); tab = "temp"; compute(); fill(); }
      else if (d.t) { tab = d.t; if (tab === "gain" || tab === "order") stop(); }
      else if ("play" in d) play();
      else if ("one" in d) { stop(); q.n = Math.min(run.steps, q.n + 1); }
      else if ("zero" in d) { stop(); q.n = 0; }
      draw();
    });
    compute(); fill(); draw();
    let width = root.clientWidth;
    addEventListener("resize", () => { if (root.clientWidth !== width) { width = root.clientWidth; draw(); } });
  }

  const root = document.getElementById("heat1d-unsteady-app");
  if (root) start(root);
  else document.addEventListener("DOMContentLoaded", () => { const r = document.getElementById("heat1d-unsteady-app"); if (r) start(r); });
})();
