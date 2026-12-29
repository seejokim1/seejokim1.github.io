/* 겉면으로 부피 재기 실험실: 경계의 정보만으로 넓이와 부피를 구하고, 발산 정리와 유한체적법을 눈으로 확인한다.
   사용법: <div id="volume-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 ---------- */

  const cross2 = (p, q) => p[0] * q[1] - q[0] * p[1];
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // 신발끈 공식: 기준점 o와 변이 만드는 부호 있는 삼각형 넓이들
  const triangles = (P, o = [0, 0]) => P.map((p, i) => cross2(sub(p, o), sub(P[(i + 1) % P.length], o)) / 2);
  const perimeter = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
  const sum = a => a.reduce((s, v) => s + v, 0);
  function crossing(P) { // 변끼리 엇갈리는지
    const side = (a, b, c) => Math.sign(cross2(sub(b, a), sub(c, a))), n = P.length;
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [a, b, c, d] = [P[i], P[i + 1], P[j], P[(j + 1) % n]];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
    return false;
  }
  // 타원체 겉면의 삼각형 그물망. 경도 2m칸, 위도 m칸, 삼각형 4m²개. 꼭짓점은 바깥에서 볼 때 시계 반대 방향
  function ellipsoid(R, m) {
    const T = [], p = (i, j) => { const f = Math.PI * i / m, t = Math.PI * j / m; return [R[0] * Math.sin(t) * Math.cos(f), R[1] * Math.sin(t) * Math.sin(f), R[2] * Math.cos(t)]; };
    for (let i = 0; i < 2 * m; i++) for (let j = 0; j < m; j++) {
      const a = p(i, j), b = p(i, j + 1), c = p(i + 1, j + 1), d = p(i + 1, j);
      T.push([a, b, c], [a, c, d]);
    }
    return T;
  }
  const tetra = (t, o = [0, 0, 0]) => dot(sub(t[0], o), cross(sub(t[1], o), sub(t[2], o))) / 6;
  const meshVolume = (T, o) => T.reduce((s, t) => s + tetra(t, o), 0);
  const exact = R => 4 / 3 * Math.PI * R[0] * R[1] * R[2];
  // 발산 정리: 상자 [lo, hi]
  const FIELDS = {
    r: { name: "(x, y, z)", F: (x, y, z) => [x, y, z], div: () => 3, note: "발산이 어디서나 3이라, 플럭스는 부피의 3배입니다." },
    v: { name: "(x, y, z)/3", F: (x, y, z) => [x / 3, y / 3, z / 3], div: () => 1, note: "발산이 어디서나 1이라, 플럭스가 바로 부피입니다. 소의 부피를 잰 방법입니다." },
    c: { name: "(1, 0, 0)", F: () => [1, 0, 0], div: () => 0, note: "들어온 만큼 그대로 나갑니다. 샘이 없습니다." },
    t: { name: "(y, z, x)", F: (x, y, z) => [y, z, x], div: () => 0, note: "발산이 0이라, 상자를 어디에 놓아도 합이 0입니다." },
    q: { name: "(x², 0, 0)", F: x => [x * x, 0, 0], div: x => 2 * x, note: "발산이 자리마다 다릅니다(2x). 오른쪽으로 옮기면 샘이 세집니다." }
  };
  const G = [0.5 - Math.sqrt(3) / 6, 0.5 + Math.sqrt(3) / 6]; // 두 점 가우스 적분: 3차식까지 정확
  function box(field, lo, L) {
    const at = (i, g) => lo[i] + L[i] * g, V = L[0] * L[1] * L[2], faces = [];
    let vol = 0;
    for (const a of G) for (const b of G) for (const c of G) vol += field.div(at(0, a), at(1, b), at(2, c)) * V / 8;
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
      const j = (i + 1) % 3, k = (i + 2) % 3;
      let f = 0;
      for (const a of G) for (const b of G) { const p = []; p[i] = lo[i] + (s > 0 ? L[i] : 0); p[j] = at(j, a); p[k] = at(k, b); f += s * field.F(...p)[i] * L[j] * L[k] / 4; }
      faces.push({ axis: i, s, f });
    }
    return { vol, faces, flux: sum(faces.map(q => q.f)) };
  }
  // 유한체적법: 칸 사이의 면을 지나는 열만 계산한다. k = α dt/dx²
  function heatStep(T, nx, ny, k, open) {
    const N = T.slice();
    let out = 0;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      if (x + 1 < nx) { const q = k * (T[i] - T[i + 1]); N[i] -= q; N[i + 1] += q; }
      if (y + 1 < ny) { const q = k * (T[i] - T[i + nx]); N[i] -= q; N[i + nx] += q; }
      if (open && x === nx - 1) { const q = 2 * k * T[i]; N[i] -= q; out += q; } // 오른쪽 벽의 온도는 0
    }
    return { T: N, out };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { triangles, perimeter, sum, crossing, ellipsoid, tetra, meshVolume, exact, FIELDS, box, heatStep };
    return;
  }

  /* ---------- 화면 공통 ---------- */

  const RED = "#dc2626", BLUE = "#1865F2", GREEN = "#15803d", INK = "#444", ID = "#volume-lab";
  const CSS = `
${ID}{font-size:15px;line-height:1.6;color:#333}
${ID} *{box-sizing:border-box}
${ID} .row{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:10px 0}
${ID} button{font:inherit;padding:6px 12px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
${ID} button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
${ID} :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
${ID} select,${ID} input[type=number]{font:inherit;padding:5px 6px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
${ID} input[type=number]{width:78px;text-align:right}
${ID} label{display:flex;align-items:center;gap:8px}
${ID} label.s{flex:1 1 200px}
${ID} input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
${ID} output{min-width:48px;text-align:right;font-variant-numeric:tabular-nums}
${ID} svg,${ID} canvas{display:block;width:100%;height:auto;background:#fff;border:1px solid #d5d9e2;border-radius:8px;user-select:none}
${ID} .two{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;align-items:start}
${ID} .box{border:1px solid #d5d9e2;border-radius:8px;padding:10px 12px}
${ID} .scroll{overflow-x:auto}
${ID} table{border-collapse:collapse;width:100%;margin:10px 0;font-size:14px}
${ID} th,${ID} td{border:1px solid #d5d9e2;padding:4px 7px;text-align:center;font-variant-numeric:tabular-nums}
${ID} th{background:#eef2fb}
${ID} p{margin:8px 0}
${ID} .note{color:#555;font-size:14px}
${ID} .big{font-size:18px;font-weight:bold}
${ID} .warn{color:${RED};font-weight:bold}
@media print{${ID} .row{display:none}}`;
  const num = (v, d = 2) => { const z = Math.abs(v) < 0.5 * 10 ** -d ? 0 : v; return String(+z.toFixed(d)).replace("-", "−"); };
  const fix = (v, d) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
  const slider = (k, label, min, max, st, v, d = 2) => `<label class="s">${label} <input type="range" data-k="${k}" data-d="${d}" min="${min}" max="${max}" step="${st}" value="${v}"><output>${num(v, d)}</output></label>`;
  const table = (head, rows) => `<div class="scroll"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  function arrow(p, q, color, w = 2.5) {
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
    if (L < 2) return "";
    const ux = dx / L, uy = dy / L, h = Math.min(4 * w, L), bx = q[0] - ux * h, by = q[1] - uy * h, f = v => v.toFixed(1);
    return `<path d="M${f(p[0])} ${f(p[1])}L${f(bx)} ${f(by)}" stroke="${color}" stroke-width="${w}" fill="none"/><path d="M${f(q[0])} ${f(q[1])}L${f(bx - uy * h * .5)} ${f(by + ux * h * .5)}L${f(bx + uy * h * .5)} ${f(by - ux * h * .5)}z" fill="${color}"/>`;
  }
  // 끌기: down(위치)이 참을 돌려주면 move(위치, 이동량)를 부른다. 위치는 그림 안의 0~1
  function drag(el, down, move) {
    let last = null;
    const at = e => { const b = el.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
    el.style.touchAction = "none"; el.style.cursor = "grab";
    el.addEventListener("pointerdown", e => { const p = at(e); if (down(p)) { last = p; try { el.setPointerCapture(e.pointerId); } catch (_) { /* 없어도 된다 */ } } });
    el.addEventListener("pointermove", e => { if (last) { const p = at(e); move(p, sub(p, last)); last = p; } });
    for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, () => { last = null; });
  }

  /* ---------- ① 땅 넓이 ---------- */

  function land(root) {
    const PRE = { "영상의 오각형 땅": [[0, 0], [6, 0], [7, 4], [3, 6], [0, 4]], "정사각형 (둘레 12)": [[2, 1], [5, 1], [5, 4], [2, 4]], "직사각형 (둘레 12)": [[1, 2], [6, 2], [6, 3], [1, 3]], "오목한 땅": [[0, 0], [7, 0], [7, 6], [4, 2], [0, 5]] };
    const st = { P: PRE["영상의 오각형 땅"].map(p => p.slice()), o: [0, 0], pick: 0 }, W = 460, H = 400, k = 44, X = x => 64 + x * k, Y = y => 340 - y * k;
    root.innerHTML = `<div class="row"><label>모양 <select>${Object.keys(PRE).map(n => `<option>${n}</option>`).join("")}</select></label></div><div class="two"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="꼭짓점을 끌 수 있는 땅 모양"></svg><div data-out></div></div>
<p class="note">꼭짓점(파란 점)과 기준점(주황 점 O)을 끌어 보세요. 0.5칸 단위로 움직입니다. 초록 삼각형은 더하고 빨간 삼각형은 뺍니다.</p>`;
    const svg = root.querySelector("svg"), out = root.querySelector("[data-out]");
    function draw() {
      const { P, o } = st, T = triangles(P, o), A = sum(T), L = perimeter(P), xy = p => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`;
      let g = "";
      for (let i = -1; i <= 9; i++) g += `<path d="M${X(i)} 0V${H}" stroke="#e8ecf5"/>`;
      for (let i = -1; i <= 7; i++) g += `<path d="M0 ${Y(i)}H${W}" stroke="#e8ecf5"/>`;
      g += `<path d="M${X(0)} 0V${H}M0 ${Y(0)}H${W}" stroke="#99a"/>`;
      T.forEach((t, i) => { if (Math.abs(t) > 1e-9) g += `<path d="M${xy(o)}L${xy(P[i])}L${xy(P[(i + 1) % P.length])}z" fill="${t > 0 ? GREEN : RED}" fill-opacity=".2" stroke="${t > 0 ? GREEN : RED}" stroke-opacity=".6" stroke-dasharray="4 3"/>`; });
      g += `<path d="M${P.map(xy).join("L")}z" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
      P.forEach((p, i) => { g += `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="8" fill="${BLUE}"/><text x="${X(p[0]) + 10}" y="${Y(p[1]) - 10}" font-size="14" fill="${INK}" stroke="#fff" stroke-width="3" paint-order="stroke">${i + 1} (${num(p[0])}, ${num(p[1])})</text>`; });
      g += `<circle cx="${X(o[0])}" cy="${Y(o[1])}" r="7" fill="#f59e0b" stroke="#fff" stroke-width="2"/><text x="${X(o[0]) - 20}" y="${Y(o[1]) + 20}" font-size="15" font-weight="bold" fill="#b45309">O</text>`;
      svg.innerHTML = g;
      out.innerHTML = table(["변", "부호 있는 삼각형 넓이"], T.map((t, i) => [`${i + 1} → ${(i + 1) % P.length + 1}`, `<span style="color:${t < -1e-9 ? RED : GREEN}">${num(t, 3)}</span>`])) +
        (crossing(P) ? `<p class="warn">변끼리 엇갈렸습니다. 이런 모양에서는 합이 넓이가 아닙니다.</p>` : `<p>넓이 (합) <span class="big">${num(Math.abs(A), 3)}</span>${A < 0 ? "<br>합이 음수입니다. 시계 방향으로 돌고 있기 때문입니다." : ""}</p><p>둘레 <b>${num(L)}</b><br>이 둘레로 만들 수 있는 가장 큰 넓이 L²/(4π) = <b>${num(L * L / 4 / Math.PI)}</b> (원일 때)</p>`);
    }
    const inv = p => [(p[0] * W - 64) / k, (340 - p[1] * H) / k], clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v * 2) / 2));
    drag(svg, p => {
      const q = inv(p), all = [...st.P, st.o].map((r, i) => [Math.hypot(r[0] - q[0], r[1] - q[1]), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      // O와 꼭짓점이 겹치면 왼쪽 아래를 잡을 때 O를 고른다
      st.pick = all[0][1];
      if (all[0][0] < 0.8 && Math.hypot(st.o[0] - q[0], st.o[1] - q[1]) < 0.9 && q[0] < st.o[0] && q[1] < st.o[1]) st.pick = st.P.length;
      return all[0][0] < 0.9;
    }, p => { const q = inv(p), r = [clamp(q[0], -1, 8.5), clamp(q[1], -1, 7)]; if (st.pick === st.P.length) st.o = r; else st.P[st.pick] = r; draw(); });
    root.querySelector("select").addEventListener("change", e => { st.P = PRE[e.target.value].map(p => p.slice()); st.o = [0, 0]; draw(); });
    draw();
  }

  /* ---------- ② 라이다 소 ---------- */

  function cow(root) {
    const st = { a: 1, b: 0.38, c: 0.45, m: 8, o: 0, rho: 1000, hole: false, flip: false, yaw: -0.5, tilt: 0.3 }, W = 640, H = 400;
    const LEVEL = [4, 8, 16, 32, 64];
    root.innerHTML = `<div class="row"><label>삼각형 수 <select data-m>${LEVEL.map(m => `<option value="${m}"${m === st.m ? " selected" : ""}>${(4 * m * m).toLocaleString("en-US")}개</option>`).join("")}</select></label><label><input type="checkbox" data-c="hole"> 배 아래에 구멍 내기</label><label><input type="checkbox" data-c="flip"> 일부 법선 뒤집기</label></div>
<canvas width="${W}" height="${H}" role="img" aria-label="타원체로 단순화한 소 몸통의 삼각형 그물망. 끌면 돌려 볼 수 있다"></canvas>
<div class="row">${slider("a", "길이 반지름 (m)", 0.5, 1.3, 0.01, 1)}${slider("b", "폭 반지름 (m)", 0.2, 0.6, 0.01, 0.38)}${slider("c", "높이 반지름 (m)", 0.2, 0.7, 0.01, 0.45)}${slider("o", "원점 O를 위로 (m)", 0, 1.5, 0.05, 0)}${slider("rho", "밀도 (kg/m³)", 900, 1100, 10, 1000, 0)}</div><div data-out></div>
<p class="note">그림을 끌면 돌아갑니다. 회색 머리와 다리는 그림일 뿐이고 계산에 넣지 않습니다. 주황색은 원점 O와 삼각형 하나가 만드는 사면체입니다.</p>`;
    const cv = root.querySelector("canvas"), g = cv.getContext("2d"), out = root.querySelector("[data-out]");
    const mid = t => [0, 1, 2].map(i => (t[0][i] + t[1][i] + t[2][i]) / 3);
    function mesh() {
      const R = [st.a, st.b, st.c], low = t => mid(t)[2] / st.c < -0.78, side = t => mid(t)[0] / st.a > 0.6;
      let T = ellipsoid(R, st.m);
      if (st.hole) T = T.filter(t => !low(t));
      return T.map(t => { const f = st.flip && side(t); return { t: f ? [t[0], t[2], t[1]] : t, f }; });
    }
    function draw() {
      const M = mesh(), O = [0, 0, st.o], T = M.map(q => q.t), V = meshVolume(T, O), E = exact([st.a, st.b, st.c]);
      const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), ct = Math.cos(st.tilt), sn = Math.sin(st.tilt), S = 215 - Math.max(0, st.o - 0.6) * 95, Y0 = 205 + 45 * st.o;
      const P = p => { const x = p[0] * cy - p[1] * sy, y = p[0] * sy + p[1] * cy; return [W / 2 + S * x, Y0 - S * (p[2] * ct - y * sn), y * ct + p[2] * sn]; };
      const line = (pts, c, w) => { g.beginPath(); pts.map(P).forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
      g.clearRect(0, 0, W, H);
      for (const x of [-0.6, 0.6]) for (const y of [-0.5, 0.5]) line([[x * st.a, y * st.b, -st.c * 0.6], [x * st.a, y * st.b, -st.c - 0.35]], "#c3c8d4", 7);
      for (let i = 0; i < 6; i++) line(Array.from({ length: 25 }, (_, j) => { const t = j / 24 * 2 * Math.PI, f = i / 6 * Math.PI; return [st.a + 0.12 + 0.2 * Math.cos(t), 0.12 * Math.sin(t) * Math.cos(f), st.c * 0.7 + 0.13 * Math.sin(t) * Math.sin(f)]; }), "#b6bcca", 1);
      const D = M.map(q => { const s = q.t.map(P), n = cross2(sub(s[1], s[0]), sub(s[2], s[0])) * (q.f ? -1 : 1); return { s, z: s[0][2] + s[1][2] + s[2][2], front: n < 0, f: q.f }; }).sort((a, b) => b.z - a.z);
      const fine = st.m >= 32;
      for (const d of D) {
        g.beginPath(); d.s.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath();
        g.fillStyle = d.f ? (d.front ? "rgba(220,38,38,.55)" : "rgba(220,38,38,.15)") : d.front ? "rgba(147,186,255,.62)" : "rgba(90,105,140,.28)"; g.fill();
        if (d.front || !fine) { g.strokeStyle = d.front ? "rgba(24,101,242,.75)" : "rgba(100,110,140,.25)"; g.lineWidth = fine ? 0.35 : 1; g.stroke(); }
      }
      const pick = T.reduce((b, t) => { const c = mid(t), d = Math.hypot(c[0] / st.a - 0.3, c[1] / st.b + 0.6, c[2] / st.c - 0.7); return d < b[0] ? [d, t] : b; }, [9, T[0]])[1];
      const o = P(O), q = pick.map(P);
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(q[i][0], q[i][1]); g.lineTo(q[(i + 1) % 3][0], q[(i + 1) % 3][1]); g.closePath(); g.fillStyle = "rgba(245,158,11,.35)"; g.fill(); g.strokeStyle = "#b45309"; g.lineWidth = 1.6; g.stroke(); }
      g.beginPath(); g.arc(o[0], o[1], 6, 0, 7); g.fillStyle = "#f59e0b"; g.fill(); g.strokeStyle = "#fff"; g.stroke();
      g.fillStyle = "#b45309"; g.font = "bold 17px sans-serif"; g.fillText("O", o[0] + 9, o[1] + 6);
      const bad = st.hole || st.flip, plus = T.reduce((s, t) => s + Math.max(0, tetra(t, O)), 0), minus = V - plus;
      out.innerHTML = `<div class="two"><div class="box">삼각형 ${T.length.toLocaleString("en-US")}개로 구한 부피<br><span class="big">${fix(V, 4)} m³</span><br>더한 부분 +${fix(plus, 4)}<br>뺀 부분 ${fix(minus, 4)}</div><div class="box">정확한 부피 (4/3)πabc<br><span class="big">${fix(E, 4)} m³</span><br>차이 ${fix((V - E) / E * 100, 1)}%<br>몸통 무게 어림 <b>${bad ? "믿을 수 없음" : `약 ${Math.round(V * st.rho)} kg`}</b></div></div>` +
        (st.hole ? `<p class="warn">겉면이 닫혀 있지 않습니다. 원점 O를 옮기면 값이 달라집니다.</p>` : st.flip ? `<p class="warn">빨간 삼각형의 법선이 안쪽을 향합니다. 더할 것을 빼서 값이 틀립니다.</p>` : `<p>겉면이 닫혀 있고 법선이 모두 바깥쪽이라, 원점 O를 옮겨도 합이 같습니다.</p>`);
    }
    drag(cv, () => true, (_, d) => { st.yaw += d[0] * 4; st.tilt = Math.max(-1.2, Math.min(1.2, st.tilt + d[1] * 2)); draw(); });
    root.addEventListener("input", e => {
      const t = e.target;
      if (t.dataset.k) { st[t.dataset.k] = +t.value; t.nextElementSibling.textContent = num(+t.value, +t.dataset.d); } else if (t.dataset.c) st[t.dataset.c] = t.checked; else st.m = +t.value;
      draw();
    });
    draw();
  }

  /* ---------- ③ 상자의 플럭스 ---------- */

  function flux(root) {
    const st = { f: "r", x: 0, y: 0, z: 0, L: 1, M: 1, N: 1 };
    root.innerHTML = `<div class="row"><label>벡터장 F <select>${Object.entries(FIELDS).map(([k, f]) => `<option value="${k}">${f.name}</option>`).join("")}</select></label></div>
<div class="two"><svg viewBox="0 0 420 340" role="img" aria-label="상자와 각 면을 지나는 플럭스"></svg><div data-out></div></div>
<div class="row">${slider("x", "위치 x", -1, 1, 0.5, 0, 1)}${slider("y", "위치 y", -1, 1, 0.5, 0, 1)}${slider("z", "위치 z", -1, 1, 0.5, 0, 1)}${slider("L", "크기 x", 0.5, 2, 0.5, 1, 1)}${slider("M", "크기 y", 0.5, 2, 0.5, 1, 1)}${slider("N", "크기 z", 0.5, 2, 0.5, 1, 1)}</div>
<p class="note">위치는 상자에서 x, y, z가 가장 작은 모서리의 좌표입니다. 빨간 화살표는 나가는 면, 파란 화살표는 들어오는 면입니다. 화살표가 없는 면은 0입니다.</p>`;
    const svg = root.querySelector("svg"), out = root.querySelector("[data-out]"), C = "xyz";
    const P = p => [205 + 58 * (p[0] * 0.91 + p[1] * 0.42), 200 - 58 * (p[2] * 0.92 + p[1] * 0.36 - p[0] * 0.17)];
    function draw() {
      const F = FIELDS[st.f], lo = [st.x, st.y, st.z], S = [st.L, st.M, st.N], r = box(F, lo, S);
      const v = (a, b, c) => [lo[0] + a * S[0], lo[1] + b * S[1], lo[2] + c * S[2]], path = q => "M" + q.map(p => P(p).map(t => t.toFixed(1)).join(" ")).join("L");
      let g = C.split("").map((c, i) => { const a = [0, 0, 0], b = [0, 0, 0]; a[i] = -1.2; b[i] = 3.1; const e = P(b); return arrow(P(a), e, "#aab", 1.4) + `<text x="${e[0] + 5}" y="${e[1] + 4}" font-size="14" fill="#667">${c}</text>`; }).join("");
      const corner = [[0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1]];
      g += `<path d="${path([v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)])}z${path([v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)])}z${path(corner.map(c => v(...c)))}z" fill="#fde68a" fill-opacity=".45" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="${path([v(0, 1, 0), v(0, 0, 0)])}${path([v(0, 1, 0), v(1, 1, 0)])}${path([v(0, 1, 0), v(0, 1, 1)])}" fill="none" stroke="${INK}" stroke-opacity=".5" stroke-dasharray="4 4"/>`;
      for (const q of r.faces) {
        if (Math.abs(q.f) < 1e-9) continue;
        const m = [0.5, 0.5, 0.5]; m[q.axis] = q.s > 0 ? 1 : 0;
        const a = v(...m), b = a.slice(); b[q.axis] += q.s * 0.75;
        const e = P(b); g += q.f > 0 ? arrow(P(a), e, RED, 3) : arrow(e, P(a), BLUE, 3);
        g += `<text x="${e[0] + (q.axis === 0 ? q.s * 16 : q.axis === 1 ? q.s * 14 : 0)}" y="${e[1] + (q.axis === 2 ? -q.s * 12 + 4 : q.axis === 1 ? -q.s * 10 + 4 : 5)}" text-anchor="middle" font-size="14" font-weight="bold" fill="${q.f > 0 ? RED : BLUE}" stroke="#fff" stroke-width="3.5" paint-order="stroke">${num(q.f)}</text>`;
      }
      const o = P([0, 0, 0]); svg.innerHTML = g + `<circle cx="${o[0]}" cy="${o[1]}" r="4" fill="${INK}"/>`;
      out.innerHTML = table(["면", "나가는 양 F·n × 넓이"], r.faces.map(q => [`${C[q.axis]} = ${num(lo[q.axis] + (q.s > 0 ? S[q.axis] : 0))}`, `<span style="color:${q.f < -1e-9 ? BLUE : q.f > 1e-9 ? RED : INK}">${num(q.f, 3)}</span>`])) +
        `<p>겉면 플럭스의 합 <span class="big">${num(r.flux, 3)}</span><br>안쪽 발산의 부피 적분 <span class="big">${num(r.vol, 3)}</span></p><p>상자의 부피 ${num(S[0] * S[1] * S[2], 3)}. ${F.note}</p>`;
    }
    root.querySelector("select").addEventListener("change", e => { st.f = e.target.value; draw(); });
    root.addEventListener("input", e => { const t = e.target; if (t.dataset.k) { st[t.dataset.k] = +t.value; t.nextElementSibling.textContent = num(+t.value, 1); draw(); } });
    draw();
  }

  /* ---------- ④ 유한체적법 ---------- */

  function fvm(root, visible) {
    const NX = 24, NY = 14, C = 25, st = { T: [], out: 0, put: 0, open: false, run: false, t: 0 };
    root.innerHTML = `<div class="row"><label>오른쪽 벽 <select><option value="0">단열 (열이 못 나간다)</option><option value="1">차가운 벽 (0 °C)</option></select></label></div>
<canvas width="${NX * C}" height="${NY * C}" role="img" aria-label="칸으로 나눈 방의 온도. 누르면 그 자리에 열을 넣는다"></canvas>
<div class="row"><button type="button" data-play>▶ 시작</button><button type="button" data-reset>처음으로</button><span data-t></span></div><div data-out></div>
<p class="note">그림을 누르거나 문지르면 그 칸이 뜨거워집니다. 칸마다 이웃과 맞닿은 면을 지나는 열만 계산합니다. 한 칸에서 나간 양은 옆 칸으로 그대로 들어갑니다. 바깥과 닿은 다른 세 벽은 늘 단열입니다.</p>`;
    const cv = root.querySelector("canvas"), g = cv.getContext("2d"), $ = s => root.querySelector(s);
    function color(v) { const t = Math.max(0, Math.min(1, v / 100)), a = [[238, 242, 251], [253, 224, 71], [249, 115, 22], [185, 28, 28]], x = t * 3, i = Math.min(2, Math.floor(x)); return `rgb(${a[i].map((c, k) => Math.round(c + (a[i + 1][k] - c) * (x - i))).join(",")})`; }
    function draw() {
      st.T.forEach((v, i) => { const x = i % NX, y = Math.floor(i / NX); g.fillStyle = color(v); g.fillRect(x * C, y * C, C, C); g.strokeStyle = "rgba(90,105,140,.18)"; g.lineWidth = 1; g.strokeRect(x * C + .5, y * C + .5, C - 1, C - 1); });
      g.fillStyle = "#6b7280"; g.fillRect(0, 0, NX * C, 5); g.fillRect(0, NY * C - 5, NX * C, 5); g.fillRect(0, 0, 5, NY * C); g.fillStyle = st.open ? BLUE : "#6b7280"; g.fillRect(NX * C - 5, 0, 5, NY * C);
      const now = sum(st.T);
      $("[data-t]").textContent = `${st.t}번 계산`;
      $("[data-out]").innerHTML = table(["넣은 열", "방 안에 남은 열", "벽으로 나간 열", "남은 열 + 나간 열"], [[num(st.put, 1), num(now, 1), num(st.out, 1), `<b>${num(now + st.out, 1)}</b>`]]) + `<p>${st.open ? "안에서 줄어든 만큼이 정확히 벽으로 나갔습니다." : "드나드는 열이 없어 방 안의 합이 변하지 않습니다."} 첫째 칸과 마지막 칸의 값이 늘 같습니다.</p>`;
    }
    function heat(p, r) { const cx = p[0] * NX, cy = p[1] * NY; st.T = st.T.map((v, i) => { const x = i % NX + .5, y = Math.floor(i / NX) + .5; if (Math.hypot(x - cx, y - cy) > r || v >= 100) return v; st.put += 100 - v; return 100; }); draw(); }
    function reset() { st.run = false; $("[data-play]").textContent = "▶ 시작"; Object.assign(st, { T: Array(NX * NY).fill(0), out: 0, put: 0, t: 0 }); heat([0.3, 0.5], 2.6); }
    function tick() {
      if (!st.run) return;
      if (visible()) { const r = heatStep(st.T, NX, NY, 0.2, st.open); st.T = r.T; st.out += r.out; st.t++; draw(); }
      requestAnimationFrame(tick);
    }
    $("[data-play]").addEventListener("click", () => { st.run = !st.run; $("[data-play]").textContent = st.run ? "❚❚ 멈추기" : "▶ 이어서"; if (st.run) requestAnimationFrame(tick); });
    $("[data-reset]").addEventListener("click", reset);
    $("select").addEventListener("change", e => { st.open = e.target.value === "1"; reset(); });
    drag(cv, p => { heat(p, 1.3); return true; }, p => heat(p, 1.3));
    reset();
  }

  /* ---------- 시작 ---------- */

  function start(root) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    const TABS = [["① 땅 넓이", land], ["② 라이다 소", cow], ["③ 상자의 플럭스", flux], ["④ 유한체적법", fvm]];
    root.innerHTML = `<div class="row" role="tablist" aria-label="실험 고르기">${TABS.map((t, i) => `<button type="button" role="tab" data-tab="${i}">${t[0]}</button>`).join("")}</div>${TABS.map(() => `<div role="tabpanel" hidden></div>`).join("")}`;
    const tabs = [...root.querySelectorAll("[data-tab]")], panels = [...root.querySelectorAll("[role=tabpanel]")], made = [];
    function open(i) {
      tabs.forEach((b, j) => b.setAttribute("aria-selected", i === j));
      panels.forEach((p, j) => { p.hidden = i !== j; });
      if (!made[i]) { made[i] = true; TABS[i][1](panels[i], () => !panels[i].hidden); }
    }
    tabs.forEach((b, i) => b.addEventListener("click", () => open(i)));
    open(0);
  }

  const root = document.getElementById("volume-lab");
  if (root) start(root);
  else document.addEventListener("DOMContentLoaded", () => { const r = document.getElementById("volume-lab"); if (r) start(r); });
})();
