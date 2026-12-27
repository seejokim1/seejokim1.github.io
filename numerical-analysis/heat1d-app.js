/* 1차원 정상 열전달 실험실: -u'' = f(x), u(0) = a, u(1) = b 를 FDM, FEM, FVM으로 푼다.
   사용법: <div id="heat1d-app"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 ---------- */

  // 열원 f(x)와, 양 끝에서 0인 이론해 부분 p(x) (-p'' = f)
  const SOURCES = {
    uniform: { name: "균일: f = s", f: (x, s) => s, p: (x, s) => s * x * (1 - x) / 2, total: s => s },
    sine: { name: "사인: f = s·π² sin(πx)", f: (x, s) => s * Math.PI ** 2 * Math.sin(Math.PI * x), p: (x, s) => s * Math.sin(Math.PI * x), total: s => 2 * Math.PI * s },
    linear: { name: "일차: f = 6s·x", f: (x, s) => 6 * s * x, p: (x, s) => s * (x - x ** 3), total: s => 3 * s },
    half: {
      name: "오른쪽 절반만: f = s (x > 1/2)",
      f: (x, s) => (Math.abs(x - 0.5) < 1e-12 ? s / 2 : x > 0.5 ? s : 0),
      p: (x, s) => s * (x / 8 - (x > 0.5 ? (x - 0.5) ** 2 / 2 : 0)), total: s => s / 2
    }
  };
  const exact = (q, x) => q.a + (q.b - q.a) * x + SOURCES[q.src].p(x, q.s);
  const source = (q, x) => SOURCES[q.src].f(x, q.s);

  // 토마스 알고리즘: 아래 lo, 대각 di, 위 up, 오른쪽 변 rhs
  function thomas(lo, di, up, rhs) {
    const n = di.length, d = di.slice(), r = rhs.slice(), u = new Array(n);
    for (let i = 1; i < n; i++) {
      const m = lo[i] / d[i - 1];
      d[i] -= m * up[i - 1];
      r[i] -= m * r[i - 1];
    }
    u[n - 1] = r[n - 1] / d[n - 1];
    for (let i = n - 2; i >= 0; i--) u[i] = (r[i] - up[i] * u[i + 1]) / d[i];
    return u;
  }

  // 대각 di, 옆 off인 대칭 3중 대각 문제를 풀고 행렬 정보도 함께 돌려준다
  function solve(di, off, rhs) {
    const n = di.length, side = new Array(n).fill(off);
    return { u: thomas(side, di, side, rhs), di, off, rhs };
  }

  function fdm(q, N) {
    const h = 1 / N, di = [], rhs = [];
    for (let i = 1; i < N; i++) { di.push(2); rhs.push(source(q, i * h) * h * h); }
    const heat = rhs.reduce((t, v) => t + v, 0) / h;   // 안쪽 절점이 맡은 열원의 합
    rhs[0] += q.a;
    rhs[N - 2] += q.b;
    const m = solve(di, -1, rhs), u = [q.a, ...m.u, q.b];
    // 벽의 기울기: 이웃한 두 점의 차이
    return { ...m, x: u.map((_, i) => i * h), u, heat, left: (u[1] - u[0]) / h, right: (u[N] - u[N - 1]) / h };
  }

  // 구간 [c, d]에서 g를 3점 가우스 구적법으로 적분한다. 열원이 끊기는 x = 1/2에서는 나누어 적분한다
  function gauss(g, c, d) {
    if (c < 0.5 - 1e-12 && d > 0.5 + 1e-12) return gauss(g, c, 0.5) + gauss(g, 0.5, d);
    const m = (c + d) / 2, r = (d - c) / 2, t = Math.sqrt(0.6);
    return r * (5 * g(m - r * t) + 8 * g(m) + 5 * g(m + r * t)) / 9;
  }

  function fem(q, N) {
    const h = 1 / N, F = new Array(N + 1).fill(0);
    for (let e = 0; e < N; e++) {
      const c = e * h, d = c + h;
      F[e] += gauss(x => source(q, x) * (d - x) / h, c, d);
      F[e + 1] += gauss(x => source(q, x) * (x - c) / h, c, d);
    }
    const heat = F.reduce((t, v) => t + v, 0);
    const di = new Array(N - 1).fill(2 / h), rhs = F.slice(1, N);
    rhs[0] += q.a / h;
    rhs[N - 2] += q.b / h;
    const m = solve(di, -1 / h, rhs), u = [q.a, ...m.u, q.b];
    // 벽의 기울기: 끝 절점의 식(약형)에서 되찾은 값
    return { ...m, x: u.map((_, i) => i * h), u, heat, left: (u[1] - u[0]) / h + F[0], right: (u[N] - u[N - 1]) / h - F[N] };
  }

  function fvm(q, N) {
    const dx = 1 / N, di = new Array(N).fill(2 / dx), x = [], rhs = [];
    for (let i = 0; i < N; i++) { x.push((i + 0.5) * dx); rhs.push(source(q, x[i]) * dx); }
    const heat = rhs.reduce((t, v) => t + v, 0);
    di[0] += 1 / dx;                 // 벽 옆 셀: 1/dx + 2/dx = 3/dx
    di[N - 1] += 1 / dx;
    rhs[0] += 2 * q.a / dx;
    rhs[N - 1] += 2 * q.b / dx;
    const m = solve(di, -1 / dx, rhs);
    return { ...m, x, heat, left: (m.u[0] - q.a) / (dx / 2), right: (q.b - m.u[N - 1]) / (dx / 2) };
  }

  const METHODS = { FDM: fdm, FEM: fem, FVM: fvm };
  const maxError = (q, r) => Math.max(...r.x.map((x, i) => Math.abs(r.u[i] - exact(q, x))));

  // FEM 꺾은선의 값
  function broken(r, x) {
    const N = r.u.length - 1, e = Math.min(N - 1, Math.floor(x * N)), t = x * N - e;
    return r.u[e] * (1 - t) + r.u[e + 1] * t;
  }
  function betweenError(q, r) {
    let m = 0;
    for (let i = 0; i <= 2000; i++) m = Math.max(m, Math.abs(broken(r, i / 2000) - exact(q, i / 2000)));
    return m;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { SOURCES, METHODS, exact, maxError, betweenError, thomas };
    return;
  }

  /* ---------- 화면 ---------- */

  const COLOR = { FDM: "#c2410c", FEM: "#15803d", FVM: "#1865F2", exact: "#444" };
  const DEFAULT = { src: "uniform", s: 1, a: 1, b: Math.E, N: 4 };
  const TABS = { temp: "온도", error: "오차", matrix: "행렬", order: "수렴" };
  const ZERO = 1e-12;              // 이보다 작은 오차는 반올림 오차로 본다

  const CSS = `
#heat1d-app{font-size:15px;line-height:1.6;color:#333}
#heat1d-app *{box-sizing:border-box}
#heat1d-app .row{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:10px 0}
#heat1d-app label{display:flex;align-items:center;gap:8px}
#heat1d-app .wide{flex:1 1 260px}
#heat1d-app input[type=range]{flex:1;min-width:100px;accent-color:#1865F2}
#heat1d-app input[type=number]{width:84px}
#heat1d-app select,#heat1d-app input[type=number]{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#heat1d-app output{font-weight:bold;min-width:2.6em}
#heat1d-app button{font:inherit;padding:7px 14px;border:1px solid #1865F2;border-radius:6px;background:#fff;color:#1865F2;cursor:pointer}
#heat1d-app button[aria-selected=true]{background:#1865F2;color:#fff;font-weight:bold}
#heat1d-app :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#heat1d-app svg{display:block;width:100%;height:auto}
#heat1d-app .scroll{overflow-x:auto}
#heat1d-app table{border-collapse:collapse;width:100%;margin:12px 0;font-size:14px}
#heat1d-app th,#heat1d-app td{border:1px solid #d5d9e2;padding:5px 7px;text-align:right;font-variant-numeric:tabular-nums}
#heat1d-app th{background:#eef2fb;text-align:center}
#heat1d-app .zero{color:#aab}
#heat1d-app .note{margin:8px 0;color:#555;font-size:14px}
@media (max-width:480px){#heat1d-app table{font-size:12.5px}#heat1d-app th,#heat1d-app td{padding:4px}}
@media print{#heat1d-app .row{display:none}}`;

  const num = v => (Math.abs(v) < ZERO ? "0" : v.toFixed(4)).replace("-", "−");
  const err = v => (Math.abs(v) < ZERO ? "0" : v.toExponential(2).replace("e", "×10^").replace(/\^([+-]?)(\d+)/, (_, g, d) =>
    (g === "-" ? "⁻" : "") + [...d].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join("")));

  function table(head, rows) {
    return `<div class="scroll"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>` +
      rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`).join("") + "</tbody></table></div>";
  }

  function ticks(lo, hi, count) {
    const raw = (hi - lo) / count, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw);
    const out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return { out, digits: Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) };
  }

  // 표식: FDM 동그라미, FEM 세모, FVM 네모
  function mark(k, x, y) {
    const c = `fill="#fff" stroke="${COLOR[k]}" stroke-width="2"`;
    if (k === "FDM") return `<circle cx="${x}" cy="${y}" r="6.5" ${c}/>`;
    if (k === "FEM") return `<path d="M${x} ${y - 5}l5 8.5h-10z" ${c}/>`;
    return `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" ${c}/>`;
  }

  let plotWidth = 560;             // 화면 너비에 맞춰 바뀐다
  // lines: [{color, pts, dash}], marks: [{k, pts}]
  function plot(title, yName, lines, marks, zeroLine) {
    const W = plotWidth, H = W < 440 ? 270 : 330, L = 62, R = 14, T = 34, B = 40;
    const ys = [...lines, ...marks].flatMap(g => g.pts.map(p => p[1]));
    if (zeroLine) ys.push(0);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    if (hi - lo < 1e-9) { lo -= 0.5; hi += 0.5; }
    const pad = (hi - lo) * 0.07; lo -= pad; hi += pad;
    const X = x => +(L + x * (W - L - R)).toFixed(1), Y = y => +(H - B - (y - lo) / (hi - lo) * (H - T - B)).toFixed(1);
    const t = ticks(lo, hi, 6);
    let g = "";
    for (const v of t.out) g += `<path d="M${L} ${Y(v)}H${W - R}" stroke="${zeroLine && v === 0 ? "#777" : "#e3e7ef"}"/><text x="${L - 11}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(t.digits).replace("-", "−")}</text>`;
    for (let i = 0; i <= 4; i++) g += `<text x="${X(i / 4)}" y="${H - B + 18}" text-anchor="middle">${i / 4}</text>`;
    for (const l of lines) g += `<polyline fill="none" stroke="${l.color}" stroke-width="2" ${l.dash ? `stroke-dasharray="${l.dash}"` : ""} points="${l.pts.map(p => X(p[0]) + "," + Y(p[1])).join(" ")}"/>`;
    for (const m of marks) g += m.pts.map(p => mark(m.k, X(p[0]), Y(p[1]))).join("");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}" font-size="13" fill="#444"><path d="M${L} ${T}V${H - B}H${W - R}" fill="none" stroke="#99a"/>${g}<text x="${L}" y="18">${yName}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">위치 x</text></svg>`;
  }

  function start(root) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    const q = { ...DEFAULT };
    let tab = "temp", matrixOf = "FDM";
    root.innerHTML = `
<div class="row"><button type="button" data-set="uniform">영상 예제 ① 균일한 열원</button><button type="button" data-set="sine">영상 예제 ② 사인 열원</button></div>
<div class="row"><label class="wide">열원 <select data-k="src">${Object.entries(SOURCES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select></label>
<label class="wide">세기 s <input type="range" data-k="s" min="-5" max="5" step="0.5"><output data-o="s"></output></label></div>
<div class="row"><label class="wide">칸의 수 N <input type="range" data-k="N" min="2" max="40" step="1"><output data-o="N"></output></label>
<label>왼쪽 온도 <input type="number" data-k="a" step="0.1"></label><label>오른쪽 온도 <input type="number" data-k="b" step="0.1"></label></div>
<div class="row">${["FDM", "FEM", "FVM"].map(k => `<label style="color:${COLOR[k]};font-weight:bold"><input type="checkbox" data-m="${k}" checked><svg viewBox="0 0 16 16" style="width:16px" aria-hidden="true">${mark(k, 8, 8)}</svg>${k}</label>`).join("")}<span>━ 이론해</span></div>
<div class="row" role="tablist" aria-label="결과 보기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div>
<div data-out role="tabpanel"></div>`;
    const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
    const out = $("[data-out]");

    function fillInputs() {
      $$("[data-k]").forEach(e => { e.value = e.dataset.k === "b" || e.dataset.k === "a" ? +q[e.dataset.k].toFixed(4) : q[e.dataset.k]; });
    }

    const views = {
      temp(r, on) {
        const line = Array.from({ length: 201 }, (_, i) => [i / 200, exact(q, i / 200)]);
        const lines = [{ color: COLOR.exact, pts: line }];
        if (on.includes("FEM")) lines.push({ color: COLOR.FEM, pts: r.FEM.x.map((x, i) => [x, r.FEM.u[i]]), dash: "5 4" });
        let html = plot("온도 분포 그래프", "온도 u", lines, on.map(k => ({ k, pts: r[k].x.map((x, i) => [x, r[k].u[i]]) })));
        html += table(["방법", "최대 오차", "왼쪽 벽 u′(0)", "오른쪽 벽 u′(1)", "빠져나간 열", "계산에 넣은 열"], [
          ["이론", "–", num(q.b - q.a + slope(0)), num(q.b - q.a + slope(1)), num(SOURCES[q.src].total(q.s)), num(SOURCES[q.src].total(q.s))],
          ...on.map(k => [k, err(maxError(q, r[k])), num(r[k].left), num(r[k].right), num(r[k].left - r[k].right), num(r[k].heat)])]);
        html += `<p class="note">최대 오차는 FDM과 FEM은 절점에서, FVM은 셀 중심에서 잽니다. 벽의 기울기는 FDM은 이웃한 두 점의 차이, FEM은 끝 절점의 식, FVM은 반 칸 거리로 구합니다.</p>
<p class="note">빠져나간 열 u′(0) − u′(1)은 계산에 넣은 열과 늘 같습니다. 넣은 열이 이론과 다른 까닭은 FDM은 벽 옆 반 칸의 열원이 빠졌고, FVM은 셀의 열원을 셀 중심값 × Δx로 어림했기 때문입니다. N을 늘리면 이론에 가까워집니다.</p>`;
        return html;
      },
      error(r, on) {
        const lines = [];
        if (on.includes("FEM")) lines.push({ color: COLOR.FEM, dash: "5 4", pts: Array.from({ length: 801 }, (_, i) => [i / 800, broken(r.FEM, i / 800) - exact(q, i / 800)]) });
        const clean = v => (Math.abs(v) < ZERO ? 0 : v);
        let html = plot("오차 그래프", "오차 (계산값 − 이론해)", lines, on.map(k => ({ k, pts: r[k].x.map((x, i) => [x, clean(r[k].u[i] - exact(q, x))]) })), true);
        html += table(["방법", "점에서 최대 오차", "점 사이 최대 오차"], on.map(k => [k, err(maxError(q, r[k])), k === "FEM" ? err(betweenError(q, r.FEM)) : "–"]));
        html += `<p class="note">초록 점선은 FEM 꺾은선의 오차입니다. 절점에서는 0에 가깝고 절점 사이에서 커집니다.</p>`;
        return html;
      },
      matrix(r) {
        const m = r[matrixOf], n = m.di.length;
        let html = `<div class="row" role="group" aria-label="행렬을 볼 방법">${Object.keys(METHODS).map(k => `<button type="button" data-x="${k}" aria-selected="${k === matrixOf}">${k}</button>`).join("")}</div>`;
        if (n > 8) return html + `<p class="note">행렬이 ${n} × ${n}이라 다 보여 주지 않습니다. 칸의 수를 8 이하로 줄여 보세요.</p>`;
        const c = v => +v.toFixed(4) + "";
        const head = ["행", ...m.x.slice(matrixOf === "FVM" ? 0 : 1, matrixOf === "FVM" ? n : n + 1).map(x => `x = ${+x.toFixed(4)}`), "오른쪽 변", "답 u"];
        const ans = matrixOf === "FVM" ? m.u : m.u.slice(1, n + 1);
        html += table(head, m.di.map((d, i) => [i + 1, ...m.di.map((_, j) => j === i ? `<b>${c(d)}</b>` : Math.abs(i - j) === 1 ? c(m.off).replace("-", "−") : `<span class="zero">0</span>`), num(m.rhs[i]), num(ans[i])]));
        html += `<p class="note">${matrixOf === "FVM" ? "미지수는 셀 중심의 온도입니다. 벽 옆 셀의 대각선은 1/Δx의 2배가 아니라 3배입니다." : "양 끝의 아는 온도는 오른쪽 변으로 옮겼습니다. 미지수는 안쪽 절점의 온도입니다."} 토마스 알고리즘으로 풉니다.</p>`;
        return html;
      },
      order(r, on) {
        const Ns = [4, 8, 16, 32], data = {};
        for (const k of on) {
          data[k] = Ns.map(N => maxError(q, METHODS[k](q, N)));
          if (k === "FEM") data["FEM 절점 사이"] = Ns.map(N => betweenError(q, fem(q, N)));
        }
        const ratio = (v, i) => (i && v[i] > 1e-10 && v[i - 1] > 1e-10 ? ` (÷${(v[i - 1] / v[i]).toFixed(1)})` : "");
        return table(["칸의 수 N", ...Object.keys(data)], Ns.map((N, i) => [N, ...Object.values(data).map(v => err(v[i]) + ratio(v, i))])) +
          `<p class="note">괄호는 칸을 두 배로 늘렸을 때 최대 오차가 몇 분의 1이 됐는지입니다. ÷4에 가까우면 2차 정확도입니다. 0은 반올림 오차만 남았다는 뜻입니다. FEM 절점 오차가 0이 아니면 열원을 3점 가우스 구적법으로 적분한 오차입니다.</p>`;
      }
    };
    // 이론해 부분 p의 기울기
    function slope(x) {
      const s = q.s;
      return { uniform: s * (0.5 - x), sine: s * Math.PI * Math.cos(Math.PI * x), linear: s * (1 - 3 * x * x), half: s * (1 / 8 - Math.max(0, x - 0.5)) }[q.src];
    }

    function draw() {
      plotWidth = Math.max(300, Math.min(640, out.clientWidth || 560));
      $("[data-o=s]").textContent = String(q.s).replace("-", "−");
      $("[data-o=N]").textContent = q.N;
      $$("[data-t]").forEach(e => e.setAttribute("aria-selected", e.dataset.t === tab));
      const on = $$("[data-m]").filter(e => e.checked).map(e => e.dataset.m), r = {};
      for (const k in METHODS) r[k] = METHODS[k](q, q.N);
      out.innerHTML = on.length || tab === "matrix" ? views[tab](r, on) : `<p class="note">방법을 하나 이상 고르세요.</p>`;
    }

    root.addEventListener("input", e => {
      const k = e.target.dataset.k;
      if (k === "src") q.src = e.target.value;
      else if (k) {
        const v = parseFloat(e.target.value);
        if (!Number.isFinite(v) || Math.abs(v) > 1000) return;
        q[k] = v;
      }
      draw();
    });
    root.addEventListener("click", e => {
      const d = e.target.closest("button")?.dataset;
      if (!d) return;
      if (d.set) { Object.assign(q, DEFAULT, { src: d.set }); fillInputs(); }
      if (d.t) tab = d.t;
      if (d.x) matrixOf = d.x;
      draw();
      if (d.x) $(`[data-x=${d.x}]`).focus();
    });
    fillInputs();
    draw();
    let width = root.clientWidth;
    addEventListener("resize", () => { if (root.clientWidth !== width) { width = root.clientWidth; draw(); } });
  }

  const root = document.getElementById("heat1d-app");
  if (root) start(root);
  else document.addEventListener("DOMContentLoaded", () => { const r = document.getElementById("heat1d-app"); if (r) start(r); });
})();
