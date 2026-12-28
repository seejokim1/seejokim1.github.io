/* 지우개 행렬 실험실: 행렬을 바꾸면 지우개와 모눈이 어떻게 움직이는지 보여 준다.
   사용법: <div id="matrix-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 (행렬은 행의 배열: [[a, b], [c, d]]) ---------- */

  const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  const apply = (A, x) => A.map(r => r.reduce((s, v, k) => s + v * x[k], 0));
  const add = (x, t) => x.map((v, i) => v + t[i]);
  const minor = (A, i, j) => A.filter((_, r) => r !== i).map(r => r.filter((_, c) => c !== j));
  const det = A => (A.length === 1 ? A[0][0] : A[0].reduce((s, v, j) => s + (j % 2 ? -v : v) * det(minor(A, 0, j)), 0));
  const EPS = 1e-9;
  // 역행렬. 행렬식이 0이면 null
  function inverse(A) {
    const d = det(A);
    if (Math.abs(d) < EPS) return null;
    return A.map((r, i) => r.map((_, j) => ((i + j) % 2 ? -1 : 1) * det(minor(A, j, i)) / d));
  }
  const identity = n => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => +(i === j)));
  const rad = deg => deg * Math.PI / 180;
  const rot2 = deg => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [[c, -s], [s, c]]; };
  function rot3(axis, deg) {
    const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
    return { x: [[1, 0, 0], [0, c, -s], [0, s, c]], y: [[c, 0, s], [0, 1, 0], [-s, 0, c]], z: [[c, -s, 0], [s, c, 0], [0, 0, 1]] }[axis];
  }
  // 처음 상태에서 A까지의 중간 행렬. 돌리는 각도와 늘이는 부분을 나누어 이어 준다 (2차원, 행렬식이 양수일 때)
  function between(A, t) {
    const n = A.length, I = identity(n), mix = B => B.map((r, i) => r.map((v, j) => I[i][j] * (1 - t) + v * t));
    if (n !== 2 || det(A) <= EPS) return mix(A);
    const deg = Math.atan2(A[1][0] - A[0][1], A[0][0] + A[1][1]) * 180 / Math.PI;
    return mul(rot2(deg * t), mix(mul(rot2(-deg), A)));
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { mul, apply, det, inverse, identity, rot2, rot3, between };
    return;
  }

  /* ---------- 화면 공통 ---------- */

  const RED = "#dc2626", GREEN = "#15803d", BLUE = "#1865F2", PALE = "#f1efe6", INK = "#444";
  const CSS = `
#matrix-lab{font-size:15px;line-height:1.6;color:#333}
#matrix-lab *{box-sizing:border-box}
#matrix-lab .row{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;margin:10px 0}
#matrix-lab button{font:inherit;padding:6px 12px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#matrix-lab button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
#matrix-lab button:disabled{border-color:#bbb;color:#888;cursor:default}
#matrix-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#matrix-lab input[type=number],#matrix-lab select{font:inherit;padding:5px 6px;border:1px solid #aab;border-radius:6px;background:#fff}
#matrix-lab input[type=number]{width:64px;text-align:right}
#matrix-lab input[type=range]{flex:1;min-width:120px;accent-color:${BLUE}}
#matrix-lab label{display:flex;align-items:center;gap:8px}
#matrix-lab .wide{flex:1 1 260px}
#matrix-lab .m{display:inline-grid;gap:5px 10px;padding:5px 9px;border:2px solid ${INK};border-top:0;border-bottom:0;border-radius:6px;vertical-align:middle;text-align:right;font-variant-numeric:tabular-nums}
#matrix-lab .keep{white-space:nowrap;display:inline-block;margin:2px 14px 2px 0}
#matrix-lab .c0{color:${RED};font-weight:bold}#matrix-lab .c1{color:${GREEN};font-weight:bold}#matrix-lab .c2{color:${BLUE};font-weight:bold}
#matrix-lab svg{display:block;width:100%;height:auto;background:#fff;border:1px solid #d5d9e2;border-radius:8px;user-select:none}
#matrix-lab .two{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
#matrix-lab .scroll{overflow-x:auto}
#matrix-lab table{border-collapse:collapse;width:100%;margin:10px 0;font-size:14px}
#matrix-lab th,#matrix-lab td{border:1px solid #d5d9e2;padding:4px 7px;text-align:center;font-variant-numeric:tabular-nums}
#matrix-lab th{background:#eef2fb}
#matrix-lab p{margin:8px 0}
#matrix-lab .note{color:#555;font-size:14px}
@media print{#matrix-lab .row{display:none}}`;

  // 소수 둘째 자리까지. 필요 없는 0은 뺀다
  const num = v => String(+(Math.abs(v) < 5e-3 ? 0 : v).toFixed(2)).replace("-", "−");
  const point = p => `(${p.map(num).join(", ")})`;
  const matrixHtml = A => `<span class="m" style="grid-template-columns:repeat(${A[0].length},auto)">${A.map(r => r.map((v, j) => `<span${A[0].length > 1 ? ` class="c${j}"` : ""}>${num(v)}</span>`).join("")).join("")}</span>`;
  const inputs = (A, key, colored = true) => `<span class="m" style="grid-template-columns:repeat(${A[0].length},auto)">${A.map((r, i) => r.map((v, j) => `<input type="number" step="0.5" value="${+v.toFixed(2)}" data-k="${key}" data-i="${i}" data-j="${j}" aria-label="${key} ${i + 1}행 ${j + 1}열"${colored ? ` class="c${j}"` : ""}>`).join("")).join("")}</span>`;
  const table = (head, rows) => `<div class="scroll"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  function arrow(p, q, color, width = 3) {
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
    if (L < 1) return "";
    const ux = dx / L, uy = dy / L, h = Math.min(11, L), bx = q[0] - ux * h, by = q[1] - uy * h;
    const f = v => v.toFixed(1);
    return `<path d="M${f(p[0])} ${f(p[1])}L${f(bx)} ${f(by)}" stroke="${color}" stroke-width="${width}"/><path d="M${f(q[0])} ${f(q[1])}L${f(bx - uy * h * .45)} ${f(by + ux * h * .45)}L${f(bx + uy * h * .45)} ${f(by - ux * h * .45)}z" fill="${color}"/>`;
  }

  // 지우개: 가로 4, 세로 2. 오른쪽 1칸은 파란 띠
  const CORNERS = [[0, 0], [4, 0], [4, 2], [0, 2]], BODY = [[0, 0], [3, 0], [3, 2], [0, 2]], BAND = [[3, 0], [4, 0], [4, 2], [3, 2]];

  // 2차원 그림. f는 점을 옮기는 함수, A는 기준 화살표를 그릴 행렬
  function plane(f, title, extra = () => "", ghost = true, eraser = true, reach = 0) {
    let R = 5;
    for (const p of eraser ? CORNERS.map(f) : []) R = Math.max(R, Math.abs(p[0]) + 0.6, Math.abs(p[1]) + 0.6);
    R = Math.min(30, Math.ceil(Math.max(R, reach)));
    const S = 420, k = S / (2 * R), P = p => [S / 2 + p[0] * k, S / 2 - p[1] * k];
    const path = pts => "M" + pts.map(p => P(p).map(v => v.toFixed(1)).join(" ")).join("L") + "z";
    const line = (p, q, c, w) => { const a = P(p), b = P(q); return `<path d="M${a.map(v => v.toFixed(1)).join(" ")}L${b.map(v => v.toFixed(1)).join(" ")}" stroke="${c}" stroke-width="${w}"/>`; };
    const step = R > 12 ? 5 : R > 6 ? 2 : 1, G = 40;
    let g = "";
    for (let i = -Math.floor(R / step) * step; i <= R; i += step) g += line([i, -R], [i, R], "#eceff5", 1) + line([-R, i], [R, i], "#eceff5", 1);
    if (eraser && R <= 15) for (let i = -G; i <= G; i++) g += line(f([i, -G]), f([i, G]), "#c9d8fb", 1) + line(f([-G, i]), f([G, i]), "#c9d8fb", 1);
    g += line([-R, 0], [R, 0], "#889", 1.3) + line([0, -R], [0, R], "#889", 1.3);
    for (let i = step; i < R; i += step) for (const s of [i, -i]) {
      const a = P([s, 0]), b = P([0, s]);
      g += `<text x="${a[0]}" y="${a[1] + 14}" text-anchor="middle">${num(s)}</text><text x="${b[0] - 5}" y="${b[1] + 4}" text-anchor="end">${num(s)}</text>`;
    }
    if (eraser) {
      g += `<path d="${path(BODY.map(f))}" fill="${PALE}" fill-opacity=".9" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/><path d="${path(BAND.map(f))}" fill="#3b82f6" fill-opacity=".9" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
      if (ghost) g += `<path d="${path(CORNERS)}" fill="none" stroke="#777" stroke-width="1.5" stroke-dasharray="5 4"/>`;
      const o = P(f([0, 0]));
      g += arrow(o, P(f([1, 0])), RED) + arrow(o, P(f([0, 1])), GREEN);
    }
    return `<svg viewBox="0 0 ${S} ${S}" role="img" aria-label="${title}" font-size="11" fill="#667">${g}<g fill="none">${extra(P)}</g></svg>`;
  }

  /* ---------- ① 2차원, ② 3차원 ---------- */

  const PRESET2 = {
    "그대로": identity(2), "영상 첫 예": [[2, 1], [0, 1]], "90° 회전": rot2(90), "크기 (2, 0.5)": [[2, 0], [0, 0.5]], "2배 확대": [[2, 0], [0, 2]],
    "기울이기": [[1, 1], [0, 1]], "뒤집기": [[-1, 0], [0, 1]], "납작하게 (det 0)": [[1, 0], [0, 0]]
  };
  const PRESET3 = {
    "그대로": identity(3), "z축 90°": rot3("z", 90), "x축 90°": rot3("x", 90), "납작하게": [[1, 0, 0], [0, 1, 0], [0, 0, 0.5]], "기울이기": [[1, 0, 0.5], [0, 1, 0], [0, 0, 1]]
  };

  function detText(A, kind, base) {
    const d = det(A), z = Math.abs(d) < EPS;
    return `행렬식 det = <b>${num(d)}</b>. ${kind}: ${num(base)} → <b>${num(Math.abs(d) * base)}</b>. ` +
      (z ? "0이 되어 되돌릴 수 없습니다." : d < 0 ? "음수이므로 뒤집혔습니다." : "뒤집히지 않았습니다.");
  }

  // 2차원과 3차원이 함께 쓰는 화면
  function lab(root, n) {
    const names = ["빨간", "초록", "파란"].slice(0, n), presets = n === 2 ? PRESET2 : PRESET3;
    const st = { A: n === 2 ? [[2, 1], [0, 1]] : rot3("z", 30), t: Array(n).fill(0), shown: 1, back: false, yaw: -35, pitch: 25 };
    let frame = 0;
    root.innerHTML = `
<div class="row">${Object.keys(presets).map(k => `<button type="button" data-p="${k}">${k}</button>`).join("")}<button type="button" data-move>이동 ${n === 2 ? "(3, 1)" : "(3, 1, 1)"}</button></div>
<div class="row"><label class="wide">${n === 2 ? "회전 각도 θ" : `<select data-axis aria-label="회전축"><option value="z">z축 회전</option><option value="x">x축 회전</option><option value="y">y축 회전</option></select>`}<input type="range" data-deg min="-180" max="180" step="5" value="30" aria-label="회전 각도"><output data-degout>30°</output></label></div>
<div class="row"><span data-inputs></span></div>
<div class="row"><button type="button" data-play>처음부터 움직여 보기</button><button type="button" data-back></button></div>
<div data-fig></div><div data-info></div>`;
    const $ = s => root.querySelector(s);

    const now = () => ({ A: between(st.A, st.shown), t: st.t.map(v => v * st.shown) });
    const label = () => `<span class="keep">행렬 <b>[A]</b> ${inputs(st.A, "A")}</span><span class="keep">이동 <b>{t}</b> ${inputs(st.t.map(v => [v]), "t", false)}</span>`;

    function figure() {
      const { A, t } = now(), f = p => add(apply(A, p), t);
      $("[data-fig]").innerHTML = n === 2 ? plane(f, "변환한 지우개와 모눈") : solid(f, st);
    }
    function info() {
      const inv = inverse(st.A), f = p => add(apply(st.A, p), st.t);
      const cols = names.map((c, j) => `<span class="c${j}">${j + 1}열 = ${c} 화살표가 가는 곳 ${point(st.A.map(r => r[j]))}</span>`).join("<br>");
      const corners = n === 2 ? CORNERS : [[4, 0, 0], [4, 2, 0], [0, 2, 0], [4, 2, 1]];
      const b = $("[data-back]");
      b.disabled = !inv;
      b.textContent = !inv ? "되돌릴 수 없음 (det = 0)" : st.back ? "다시 변환하기" : "역행렬로 되돌리기";
      $("[data-info]").innerHTML = `<p>${cols}</p><p>${detText(st.A, n === 2 ? "넓이" : "부피", 8)}</p>` +
        table(["처음 꼭짓점", ...corners.map(point)], [["옮긴 꼭짓점", ...corners.map(p => point(f(p)))]]) +
        `<p>역행렬 [A]⁻¹ = ${inv ? matrixHtml(inv) : "없음"}</p>` +
        (st.t.some(v => v) ? `<p class="note">이동은 곱하기가 아니라 더하기라서 [A]에 들어가지 않습니다. 되돌릴 때는 먼저 이동을 빼고 [A]⁻¹을 곱합니다. ${n + 1} × ${n + 1} 동차좌표 행렬: ${matrixHtml([...st.A.map((r, i) => [...r, st.t[i]]), [...Array(n).fill(0), 1]])}</p>` : "");
    }
    function animate(to) {
      cancelAnimationFrame(frame);
      const from = st.shown, t0 = performance.now(), T = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 900;
      (function step(now) {
        const u = Math.min(1, Math.max(0, (now - t0) / T)), s = u * u * (3 - 2 * u);
        st.shown = from + (to - from) * s;
        figure();
        if (u < 1) frame = requestAnimationFrame(step);
      })(t0);
    }
    function set(A, t, play) {
      cancelAnimationFrame(frame);
      Object.assign(st, { A, t, back: false, shown: 1 });
      $("[data-inputs]").innerHTML = label();
      info();
      if (play) { st.shown = 0; animate(1); } else figure();
    }

    const still = () => Array(n).fill(0);
    root.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      const turn = /^([xz])?축? ?90°/.exec(b.dataset.p || "");
      if (turn) {      // 각도 막대도 90°에 맞춘다
        $("[data-deg]").value = 90;
        $("[data-degout]").textContent = "90°";
        if (turn[1]) $("[data-axis]").value = turn[1];
      }
      if (b.dataset.p) set(presets[b.dataset.p].map(r => r.map(v => +v.toFixed(12))), still(), true);
      else if ("move" in b.dataset) set(identity(n), n === 2 ? [3, 1] : [3, 1, 1], true);
      else if ("play" in b.dataset) { st.shown = 0; st.back = false; info(); animate(1); }
      else if ("back" in b.dataset) { st.back = !st.back; info(); animate(st.back ? 0 : 1); }
    });
    root.addEventListener("input", e => {
      const d = e.target.dataset;
      if (d.k) {
        const v = parseFloat(e.target.value);
        if (!Number.isFinite(v) || Math.abs(v) > 20) return;
        if (d.k === "A") st.A = st.A.map((r, i) => r.map((w, j) => (i === +d.i && j === +d.j ? v : w)));
        else st.t = st.t.map((w, i) => (i === +d.i ? v : w));
        cancelAnimationFrame(frame);
        st.shown = 1; st.back = false;
        figure(); info();
      } else {
        const deg = +$("[data-deg]").value;
        $("[data-degout]").textContent = num(deg) + "°";
        set((n === 2 ? rot2(deg) : rot3($("[data-axis]").value, deg)).map(r => r.map(v => +v.toFixed(12))), still(), false);
      }
    });
    if (n === 3) {     // 그림을 끌어서 보는 방향을 바꾼다
      const fig = $("[data-fig]");
      fig.style.touchAction = "pan-y";
      let last = null;
      fig.addEventListener("pointerdown", e => { last = [e.clientX, e.clientY]; fig.setPointerCapture(e.pointerId); });
      fig.addEventListener("pointermove", e => {
        if (!last) return;
        st.yaw += (e.clientX - last[0]) * 0.5;
        st.pitch = Math.max(-10, Math.min(85, st.pitch + (e.clientY - last[1]) * 0.4));
        last = [e.clientX, e.clientY];
        figure();
      });
      for (const k of ["pointerup", "pointercancel"]) fig.addEventListener(k, () => { last = null; });
    }
    set(st.A, st.t, false);
  }

  // 3차원 지우개: 가로 4, 세로 2, 두께 1. 먼 면부터 그린다
  function solid(f, st) {
    const W = 560, H = 400, cy = Math.cos(rad(st.yaw)), sy = Math.sin(rad(st.yaw)), cp = Math.cos(rad(st.pitch)), sp = Math.sin(rad(st.pitch));
    const view = p => { const x = p[0] * cy - p[1] * sy, y = p[0] * sy + p[1] * cy; return [x, p[2] * cp + y * sp, y * cp - p[2] * sp]; };   // 오른쪽, 위, 깊이
    const box = (x0, x1) => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? x1 : x0, i & 2 ? 2 : 0, i & 4 ? 1 : 0]);
    const FACES = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
    const all = box(0, 4).map(f).map(view);
    let R = 5;
    for (const v of all) R = Math.max(R, Math.abs(v[0]) + 0.5, (Math.abs(v[1]) + 0.5) * W / H);
    const k = W / 2 / R, P = p => { const v = view(p); return [W / 2 + v[0] * k, H * 0.58 - v[1] * k]; };
    const path = pts => "M" + pts.map(p => P(p).map(v => v.toFixed(1)).join(" ")).join("L");
    let g = "";
    for (let i = -5; i <= 5; i++) g += `<path d="${path([[i, -5, 0], [i, 5, 0]])}${path([[-5, i, 0], [5, i, 0]])}" stroke="#e6eaf2"/>`;
    const ghost = box(0, 4), EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const dashed = EDGES.map(([a, b]) => path([ghost[a], ghost[b]])).join("");
    const faces = [];
    for (const [x0, x1, color, skip] of [[0, 3, PALE, 5], [3, 4, "#3b82f6", 4]]) {
      const c = box(x0, x1).map(f);
      FACES.forEach((F, i) => { if (i !== skip) faces.push({ pts: F.map(j => c[j]), color, z: F.reduce((s, j) => s + view(c[j])[2], 0) }); });
    }
    faces.sort((a, b) => b.z - a.z);
    g += faces.map(F => `<path d="${path(F.pts)}z" fill="${F.color}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`).join("");
    g += `<path d="${dashed}" stroke="#888" stroke-dasharray="4 4"/>`;
    const o = P(f([0, 0, 0]));
    [[RED, [1.5, 0, 0]], [GREEN, [0, 1.5, 0]], [BLUE, [0, 0, 1.5]]].forEach(([c, p]) => { g += arrow(o, P(f(p)), c); });
    for (const [s, p] of [["x", [5.3, 0, 0]], ["y", [0, 5.3, 0]]]) { const q = P(p); g += `<text x="${q[0]}" y="${q[1]}" fill="#556" stroke="none">${s}</text>`; }
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="변환한 3차원 지우개. 끌어서 보는 방향을 바꿀 수 있다" font-size="14" fill="none" style="cursor:grab">${g}</svg><p class="note">그림을 끌면 보는 방향이 바뀝니다. 점선은 처음 지우개이고, 화살표는 보기 쉽게 1.5배 길이로 그렸습니다.</p>`;
  }

  /* ---------- ③ [A]{x} = {y} ---------- */

  function product(root) {
    const st = { A: [[2, 1], [1, 3]], x: [1, 2] };
    root.innerHTML = `<div class="row"><b>[A]</b> ${inputs(st.A, "A")} <b>{x}</b> ${inputs(st.x.map(v => [v]), "x", false)} <span data-y></span></div><div data-out></div>`;
    const paren = v => (v < 0 ? `(${num(v)})` : num(v));
    function draw() {
      const { A, x } = st, y = apply(A, x), c1 = A.map(r => r[0] * x[0]), inv = inverse(A), d = det(A);
      root.querySelector("[data-y]").innerHTML = `= <b>{y}</b> ${matrixHtml(y.map(v => [v]))}`;
      const reach = Math.max(...[c1, y, A.map(r => r[1] * x[1])].flat().map(Math.abs)) + 1;
      const fig = plane(p => p, "열 화살표를 이어 붙인 그림", P => arrow(P([0, 0]), P(c1), RED) + arrow(P(c1), P(y), GREEN) + arrow(P([0, 0]), P(y), INK, 2), false, false, reach);
      root.querySelector("[data-out]").innerHTML = `<div class="two"><div>${fig}</div><div>
<p><b>행으로 보기</b> (짝지어 곱해 더하기)<br>${A.map((r, i) => `${i + 1}행: ${paren(r[0])}×${paren(x[0])} + ${paren(r[1])}×${paren(x[1])} = <b>${num(y[i])}</b>`).join("<br>")}</p>
<p><b>열로 보기</b> (화살표 섞기)<br><span class="c0">1열</span>을 ${num(x[0])}번: ${point(c1)}<br><span class="c1">2열</span>을 ${num(x[1])}번: ${point(A.map(r => r[1] * x[1]))}<br>더하면 <b>${point(y)}</b></p>
<p><b>거꾸로 찾기</b><br>${inv ? `det = ${num(d)}, [A]⁻¹{y} = <b>${point(apply(inv, y))}</b><br>처음의 {x}로 돌아왔습니다.` : `det = 0이라 역행렬이 없습니다. {y}만 보고 {x}를 하나로 정할 수 없습니다.`}</p></div></div>
<p class="note">검은 화살표가 {y}입니다. 빨간 화살표 끝에 초록 화살표를 이으면 같은 점에 도착합니다.</p>`;
    }
    root.addEventListener("input", e => {
      const d = e.target.dataset, v = parseFloat(e.target.value);
      if (!d.k || !Number.isFinite(v) || Math.abs(v) > 20) return;
      if (d.k === "A") st.A[d.i][d.j] = v; else st.x[d.i] = v;
      draw();
    });
    draw();
  }

  /* ---------- ④ 곱하는 순서 ---------- */

  function order(root) {
    const list = { "90° 회전": rot2(90), "30° 회전": rot2(30), "크기 (2, 0.5)": [[2, 0], [0, 0.5]], "2배 확대": [[2, 0], [0, 2]], "기울이기": [[1, 1], [0, 1]], "뒤집기": [[-1, 0], [0, 1]] };
    const options = Object.keys(list).map(k => `<option>${k}</option>`).join("");
    root.innerHTML = `<div class="row"><label>변환 P <select data-s="P">${options}</select></label><label>변환 Q <select data-s="Q">${options}</select></label></div><div data-out></div>`;
    const P = root.querySelector("[data-s=P]"), Q = root.querySelector("[data-s=Q]");
    Q.value = "크기 (2, 0.5)";
    function draw() {
      const QP = mul(list[Q.value], list[P.value]), PQ = mul(list[P.value], list[Q.value]);
      const same = QP.every((r, i) => r.every((v, j) => Math.abs(v - PQ[i][j]) < EPS));
      root.querySelector("[data-out]").innerHTML = `<div class="two">${[["P 먼저, Q 나중", "[Q][P]", QP], ["Q 먼저, P 나중", "[P][Q]", PQ]].map(([t, s, M]) => `<div><p><b>${t}</b><br>${s} = ${matrixHtml(M)}</p>${plane(p => apply(M, p), t, undefined, true, true, 9)}</div>`).join("")}</div>
<p>${same ? "이번에는 두 결과가 <b>같습니다</b>. 순서를 바꿔도 되는 특별한 짝입니다." : "두 결과가 <b>다릅니다</b>. 행렬 곱셈은 순서를 바꾸면 안 됩니다."}</p><p class="note">먼저 하는 변환을 벡터에 가까운 오른쪽에 씁니다.</p>`;
    }
    root.addEventListener("input", draw);
    draw();
  }

  /* ---------- 시작 ---------- */

  function start(root) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    const TABS = [["① 2D 지우개", r => lab(r, 2)], ["② 3D 지우개", r => lab(r, 3)], ["③ [A]{x} = {y}", product], ["④ 곱하는 순서", order]];
    root.innerHTML = `<div class="row" role="tablist" aria-label="실험 고르기">${TABS.map((t, i) => `<button type="button" role="tab" data-tab="${i}">${t[0]}</button>`).join("")}</div>${TABS.map(() => `<div role="tabpanel" hidden></div>`).join("")}`;
    const tabs = [...root.querySelectorAll("[data-tab]")], panels = [...root.querySelectorAll("[role=tabpanel]")], made = [];
    function open(i) {
      tabs.forEach((b, j) => b.setAttribute("aria-selected", i === j));
      panels.forEach((p, j) => { p.hidden = i !== j; });
      if (!made[i]) { made[i] = true; TABS[i][1](panels[i]); }
    }
    tabs.forEach((b, i) => b.addEventListener("click", () => open(i)));
    open(0);
  }

  const root = document.getElementById("matrix-lab");
  if (root) start(root);
  else document.addEventListener("DOMContentLoaded", () => { const r = document.getElementById("matrix-lab"); if (r) start(r); });
})();
