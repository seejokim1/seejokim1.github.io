/* 나뭇잎 회전 실험실: 흐름 위의 나뭇잎이 도는지, 둘레의 순환과 안쪽 와도의 합이 같은지 보여 준다.
   사용법: <div id="leaf-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 ---------- */

  const TAU = 2 * Math.PI;
  const swirl = f => (x, y) => { const r = Math.hypot(x, y); if (r < 1e-9) return [0, 0]; const s = f(r) / r; return [-y * s, x * s]; };
  // 두 원이 겹친 넓이 (중심 거리 d, 반지름 a와 b)
  function overlap(d, a, b) {
    if (d >= a + b) return 0;
    if (d <= Math.abs(a - b)) return Math.PI * Math.min(a, b) ** 2;
    const p = Math.acos((d * d + a * a - b * b) / (2 * d * a)), q = Math.acos((d * d + b * b - a * a) / (2 * d * b));
    return a * a * (p - Math.sin(2 * p) / 2) + b * b * (q - Math.sin(2 * q) / 2);
  }
  /* vel: 속도, vort: 와도, shear: 변형률 [Sxx, Sxy], inside: 원 안의 와도의 합 (중심 x, y, 반지름 R) */
  const swirlStrain = g => (x, y) => { const r2 = x * x + y * y, s = g(Math.sqrt(r2)); return r2 < 1e-9 ? [0, 0] : [-2 * x * y / r2 * s, (x * x - y * y) / r2 * s]; };
  const FLOWS = {
    uniform: { name: "균일 흐름", eq: "u = 1, v = 0", vel: () => [1, 0], vort: () => 0, strain: () => [0, 0], inside: () => 0, leaves: [[-2.5, 1.2], [-2.5, 0], [-2.5, -1.2]] },
    shear: { name: "곧은 전단 흐름", eq: "u = y, v = 0", vel: (x, y) => [y, 0], vort: () => -1, strain: () => [0, 0.5], inside: (x, y, R) => -Math.PI * R * R, leaves: [[-2.5, 1.2], [0, 0], [2.5, -1.2]] },
    stream: { name: "곧은 개울", eq: "u = 1 − y²/4, v = 0 (폭 4 m, 가운데 1 m/s)", vel: (x, y) => [Math.max(0, 1 - y * y / 4), 0], vort: (x, y) => y / 2, strain: (x, y) => [0, -y / 4], inside: (x, y, R) => y / 2 * Math.PI * R * R, leaves: [[-2.5, 1.6], [-2.5, 0], [-2.5, -1.6]] },
    solid: { name: "강제 와류 (회전목마)", eq: "u<sub>θ</sub> = r", vel: swirl(r => r), vort: () => 2, strain: () => [0, 0], inside: (x, y, R) => TAU * R * R, turn: true, leaves: [[1.6, 0], [-0.9, 0], [0, 0.4]] },
    free: { name: "자유 와류 (관람차)", eq: "u<sub>θ</sub> = 1/r", vel: swirl(r => 1 / r), vort: () => 0, strain: swirlStrain(r => -1 / (r * r)), inside: (x, y, R) => (Math.hypot(x, y) < R ? TAU : 0), turn: true, core: true, leaves: [[1.7, 0], [-1.2, 0], [0, 0.8]] },
    rankine: { name: "태풍 (랭킨 와류)", eq: "u<sub>θ</sub> = r (r ≤ 1), 1/r (r > 1)", vel: swirl(r => (r <= 1 ? r : 1 / r)), vort: (x, y) => (x * x + y * y <= 1 ? 2 : 0), strain: swirlStrain(r => (r <= 1 ? 0 : -1 / (r * r))), inside: (x, y, R) => 2 * overlap(Math.hypot(x, y), 1, R), turn: true, eye: true, leaves: [[1.7, 0], [-1.3, 0], [0, 0.5]] }
  };
  // 선적분: 원을 시계 반대 방향으로 한 바퀴
  function circulation(flow, x, y, R, n = 7200) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n * TAU, c = Math.cos(t), d = Math.sin(t), [u, v] = flow.vel(x + R * c, y + R * d);
      s += (-u * d + v * c) * R * TAU / n;
    }
    return s;
  }
  // 잎이 도는 각속도. lam = 0이면 와도의 절반, 길쭉하면 제프리 식의 변형률 항이 더해진다
  function spin(flow, x, y, ang, lam = 0) {
    const [sxx, sxy] = flow.strain(x, y);
    return flow.vort(x, y) / 2 + lam * (sxy * Math.cos(2 * ang) - sxx * Math.sin(2 * ang));
  }
  const lambda = ratio => (ratio * ratio - 1) / (ratio * ratio + 1);
  // 잎 하나를 dt만큼 움직인다 (4차 룽게-쿠타)
  function step(flow, L, dt, lam = 0) {
    const f = s => { const [u, v] = flow.vel(s[0], s[1]); return [u, v, spin(flow, s[0], s[1], s[2], lam)]; };
    const at = (s, k, h) => s.map((q, i) => q + k[i] * h), s = [L.x, L.y, L.a];
    const a = f(s), b = f(at(s, a, dt / 2)), c = f(at(s, b, dt / 2)), d = f(at(s, c, dt));
    const n = s.map((q, i) => q + dt / 6 * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
    if (flow.turn && Math.hypot(L.x, L.y) > 1e-6) {
      L.o += Math.atan2(L.x * n[1] - L.y * n[0], L.x * n[0] + L.y * n[1]);
      const k = Math.hypot(L.x, L.y) / Math.hypot(n[0], n[1]); n[0] *= k; n[1] *= k;
    }
    [L.x, L.y, L.a] = n;
    return L;
  }
  // 3차원: 속도 = [A]{x, y, z}일 때 컬
  const curl3 = A => [A[2][1] - A[1][2], A[0][2] - A[2][0], A[1][0] - A[0][1]];
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const calc = {
    stream: (U, W, y) => { const b = W / 2, w = 2 * U * y / (b * b); return { u: U * (1 - y * y / (b * b)), w, half: w / 2, T: w ? TAU / Math.abs(w / 2) : Infinity }; },
    storm: (V, a, r) => { const O = V / (a * 1000); return { O, T: TAU / O / 60, v: r <= a ? V * r / a : V * a / r, w: r <= a ? 2 * O : 0, G: TAU * V * a * 1000 }; },
    coffee: (R, n) => { const O = TAU * n; return { O, w: 2 * O, h: (O * R / 100) ** 2 / (2 * 9.81) * 100 }; },
    karman: (D, U) => ({ f: 0.2 * U / (D / 1000) })
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { FLOWS, circulation, spin, step, lambda, curl3, dot, calc, overlap };
    return;
  }

  /* ---------- 화면 공통 ---------- */

  const RED = "#dc2626", BLUE = "#1865F2", GREEN = "#15803d", INK = "#444";
  const LEAF = [["A", "#15803d"], ["B", "#b45309"], ["C", "#7c3aed"]];
  const CSS = `
#leaf-lab{font-size:15px;line-height:1.6;color:#333}
#leaf-lab *{box-sizing:border-box}
#leaf-lab .row{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:10px 0}
#leaf-lab button{font:inherit;padding:6px 12px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#leaf-lab button[aria-selected=true],#leaf-lab button[aria-pressed=true]{background:${BLUE};color:#fff;font-weight:bold}
#leaf-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#leaf-lab select,#leaf-lab input[type=number]{font:inherit;padding:5px 6px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#leaf-lab input[type=number]{width:76px;text-align:right}
#leaf-lab .m input[type=number]{width:60px}
#leaf-lab label{display:flex;align-items:center;gap:8px}
#leaf-lab label.s{flex:1 1 200px}
#leaf-lab input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
#leaf-lab output{min-width:44px;text-align:right;font-variant-numeric:tabular-nums}
#leaf-lab svg{display:block;width:100%;height:auto;background:#fff;border:1px solid #d5d9e2;border-radius:8px;user-select:none}
#leaf-lab .two{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
#leaf-lab .box{border:1px solid #d5d9e2;border-radius:8px;padding:10px 12px}
#leaf-lab .m{display:inline-grid;grid-template-columns:auto repeat(3,auto);gap:5px 8px;align-items:center}
#leaf-lab .scroll{overflow-x:auto}
#leaf-lab table{border-collapse:collapse;width:100%;margin:10px 0;font-size:14px}
#leaf-lab th,#leaf-lab td{border:1px solid #d5d9e2;padding:4px 7px;text-align:center;font-variant-numeric:tabular-nums}
#leaf-lab th{background:#eef2fb}
#leaf-lab p{margin:8px 0}
#leaf-lab .note{color:#555;font-size:14px}
#leaf-lab .big{font-size:17px;font-weight:bold}
@media print{#leaf-lab .row{display:none}}`;
  const num = (v, d = 2) => { const z = Math.abs(v) < 0.5 * 10 ** -d ? 0 : v; return String(+z.toFixed(d)).replace("-", "−"); };
  const way = w => (Math.abs(w) < 1e-9 ? "안 돈다" : w > 0 ? "시계 반대 방향" : "시계 방향");
  const W = 600, H = 400, K = 100, X = x => W / 2 + x * K, Y = y => H / 2 - y * K;
  const options = Object.entries(FLOWS).map(([k, f]) => `<option value="${k}">${f.name}</option>`).join("");
  function arrow(x0, y0, x1, y1, color, w = 2) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    if (L < 2) return "";
    const ux = dx / L, uy = dy / L, h = Math.min(4 * w, L), bx = x1 - ux * h, by = y1 - uy * h, f = v => v.toFixed(1);
    return `<path d="M${f(x0)} ${f(y0)}L${f(bx)} ${f(by)}" stroke="${color}" stroke-width="${w}" fill="none"/><path d="M${f(x1)} ${f(y1)}L${f(bx - uy * h * .5)} ${f(by + ux * h * .5)}L${f(bx + uy * h * .5)} ${f(by - ux * h * .5)}z" fill="${color}"/>`;
  }
  // 배경: 와도가 있는 곳의 색, 둑, 속도 화살표
  function backdrop(flow) {
    let g = "";
    for (let j = 0; j < 20; j++) {
      const w = flow === FLOWS.stream ? flow.vort(0, 1.9 - j * 0.2) : 0;
      if (w) g += `<rect x="0" y="${j * 20}" width="${W}" height="20" fill="${w > 0 ? RED : BLUE}" opacity="${(Math.abs(w) * 0.16).toFixed(3)}"/>`;
    }
    if (flow === FLOWS.shear) g += `<rect width="${W}" height="${H}" fill="${BLUE}" opacity=".12"/>`;
    if (flow === FLOWS.solid) g += `<rect width="${W}" height="${H}" fill="${RED}" opacity=".12"/>`;
    if (flow.eye) g += `<circle cx="${X(0)}" cy="${Y(0)}" r="${K}" fill="${RED}" opacity=".14"/><circle cx="${X(0)}" cy="${Y(0)}" r="${K}" fill="none" stroke="${RED}" stroke-dasharray="5 4"/>`;
    if (flow === FLOWS.stream) g += `<path d="M0 2H${W}M0 ${H - 2}H${W}" stroke="#8a6a3a" stroke-width="5"/>`;
    const c = "#8fa6cf";
    if (flow.turn) for (const r of [0.5, 1, 1.5, 1.95]) for (let i = 0; i < 4 + r * 4; i++) {
      const t = (i + 0.5) / (4 + r * 4) * TAU, x = r * Math.cos(t), y = r * Math.sin(t), [u, v] = flow.vel(x, y), s = 0.2;
      g += arrow(X(x - u * s / 2), Y(y - v * s / 2), X(x + u * s / 2), Y(y + v * s / 2), c, 1.6);
    } else for (let x = -2.6; x < 2.9; x += 0.9) for (let y = -1.75; y < 1.8; y += 0.35) {
      const [u, v] = flow.vel(x, y), s = 0.32;
      g += arrow(X(x - u * s / 2), Y(y), X(x + u * s / 2), Y(y - v * s), c, 1.6);
    }
    if (flow.core) g += `<circle cx="${X(0)}" cy="${Y(0)}" r="5" fill="${RED}"/>`;
    return g;
  }
  // 그림 위에서 누르거나 끌면 fn(x, y)
  function pointer(svg, fn) {
    let on = false;
    const send = e => { const b = svg.getBoundingClientRect(); fn((e.clientX - b.left) / b.width * 6 - 3, 2 - (e.clientY - b.top) / b.height * 4, e.type === "pointerdown"); };
    svg.style.touchAction = "none"; svg.style.cursor = "crosshair";
    svg.addEventListener("pointerdown", e => { on = true; try { svg.setPointerCapture(e.pointerId); } catch (_) { /* 없어도 된다 */ } send(e); });
    svg.addEventListener("pointermove", e => { if (on) send(e); });
    for (const t of ["pointerup", "pointercancel"]) svg.addEventListener(t, () => { on = false; });
  }
  const slider = (k, label, min, max, st, v) => `<label class="s">${label} <input type="range" data-k="${k}" min="${min}" max="${max}" step="${st}" value="${v}"><output data-o="${k}">${num(v)}</output></label>`;

  /* ---------- ① 나뭇잎 띄우기 ---------- */

  function float(root, visible) {
    const st = { key: "stream", long: false, run: false, t: 0, leaves: [], sel: 0 };
    root.innerHTML = `<div class="row"><label>흐름 <select data-flow>${options}</select></label><label>잎 모양 <select data-shape><option value="0">둥근 잎</option><option value="1">길쭉한 잎 (보충)</option></select></label></div>
<p data-eq></p><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="위에서 내려다본 흐름과 나뭇잎 세 장. 누르면 가까운 잎이 그 자리로 옮겨진다"></svg>
<div class="row"><button type="button" data-play>▶ 흘려보내기</button><button type="button" data-reset>처음으로</button><span data-time></span></div><div data-table></div>
<p class="note">그림을 누르거나 끌면 가까운 잎이 그 자리로 옮겨집니다. 붉은 바탕은 와도가 양수, 푸른 바탕은 음수, 흰 바탕은 0인 곳입니다. 길이는 m, 시간은 초로 읽습니다.</p>`;
    const $ = s => root.querySelector(s), svg = $("svg");
    $("[data-flow]").value = st.key;
    const flow = () => FLOWS[st.key], lam = () => (st.long ? lambda(5) : 0);
    let dots = [], nodes = [], dotNodes = [];
    const put = (x, y) => ({ x, y, a: 0, o: 0 });
    function scene() {
      const ry = st.long ? 7 : 17;
      dots = Array.from({ length: 60 }, (_, i) => ({ x: ((i * 0.754878) % 1) * 6 - 3, y: ((i * 0.56984 + 0.13) % 1) * 3.8 - 1.9, a: 0, o: 0 }));
      svg.innerHTML = backdrop(flow()) + dots.map(() => `<circle r="2.2" fill="#5b7bb5" opacity=".55"/>`).join("") +
        LEAF.map(([n, c]) => `<g data-leaf><g data-rot><path d="M-35 0Q0 ${-2 * ry} 35 0Q0 ${2 * ry} -35 0z" fill="${c}" fill-opacity=".85" stroke="#fff" stroke-width="1.5"/><path d="M-46 0H26" stroke="#fff" stroke-width="2"/><path d="M-46 0H-35" stroke="${c}" stroke-width="3"/><circle cx="27" r="4" fill="#fde047" stroke="${INK}"/></g><text y="-24" text-anchor="middle" font-size="17" font-weight="bold" fill="${c}" stroke="#fff" stroke-width="4" paint-order="stroke">${n}</text></g>`).join("");
      dotNodes = [...svg.querySelectorAll("circle[opacity='.55']")]; nodes = [...svg.querySelectorAll("[data-leaf]")];
      $("[data-eq]").innerHTML = `<b>${flow().name}</b>: ${flow().eq}`;
    }
    function reset() { st.t = 0; st.leaves = flow().leaves.map(p => put(...p)); scene(); draw(); }
    function draw() {
      dots.forEach((d, i) => { dotNodes[i].setAttribute("cx", X(d.x).toFixed(1)); dotNodes[i].setAttribute("cy", Y(d.y).toFixed(1)); });
      st.leaves.forEach((L, i) => { nodes[i].setAttribute("transform", `translate(${X(L.x).toFixed(1)} ${Y(L.y).toFixed(1)})`); nodes[i].firstChild.setAttribute("transform", `rotate(${(-L.a * 180 / Math.PI).toFixed(1)})`); });
      $("[data-time]").textContent = `시간 ${st.t.toFixed(1)}초`;
      const turn = flow().turn;
      $("[data-table]").innerHTML = `<div class="scroll"><table><thead><tr><th scope="col">잎</th><th scope="col">그 자리 와도 ω</th><th scope="col">잎의 각속도${st.long ? "" : " ω/2"}</th><th scope="col">잎이 돈 각도</th>${turn ? `<th scope="col">중심 둘레를 돈 각도</th>` : `<th scope="col">흐르는 속도</th>`}</tr></thead><tbody>${st.leaves.map((L, i) => {
        const s = spin(flow(), L.x, L.y, L.a, lam()), deg = v => Math.round(v * 180 / Math.PI).toString().replace("-0", "0").replace("-", "−") + "°";
        return `<tr><th scope="row" style="color:${LEAF[i][1]}">${LEAF[i][0]}</th><td>${num(flow().vort(L.x, L.y))}</td><td>${num(s)}<br>${way(s)}</td><td>${deg(L.a)}</td><td>${turn ? deg(L.o) : num(flow().vel(L.x, L.y)[0])}</td></tr>`;
      }).join("")}</tbody></table></div>`;
    }
    const wrap = q => { if (!flow().turn) { if (q.x > 3.3) q.x -= 6.6; if (q.x < -3.3) q.x += 6.6; } };
    let last = 0;
    function tick(now) {
      if (!st.run) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (visible()) {
        for (const q of st.leaves) { step(flow(), q, dt, lam()); wrap(q); }
        for (const q of dots) if (!flow().core || Math.hypot(q.x, q.y) > 0.25) { step(flow(), q, dt); wrap(q); }
        st.t += dt; draw();
      }
      requestAnimationFrame(tick);
    }
    function play(on) {
      if (on && !st.run) { last = performance.now(); st.run = true; requestAnimationFrame(tick); } else if (!on) st.run = false;
      $("[data-play]").textContent = st.run ? "❚❚ 멈추기" : "▶ 흘려보내기";
    }
    $("[data-play]").addEventListener("click", () => play(!st.run));
    $("[data-reset]").addEventListener("click", () => { play(false); reset(); });
    $("[data-flow]").addEventListener("change", e => { play(false); st.key = e.target.value; reset(); });
    $("[data-shape]").addEventListener("change", e => { play(false); st.long = e.target.value === "1"; reset(); });
    pointer(svg, (x, y, down) => {
      x = Math.max(-2.8, Math.min(2.8, x)); y = Math.max(-1.9, Math.min(1.9, y));
      if (flow().core && Math.hypot(x, y) < 0.4) return;
      if (down) st.sel = st.leaves.map((L, i) => [Math.hypot(L.x - x, L.y - y), i]).sort((a, b) => a[0] - b[0])[0][1];
      st.leaves[st.sel] = put(x, y); draw();
    });
    reset();
  }

  /* ---------- ② 순환 ---------- */

  function loop(root) {
    const st = { key: "rankine", x: 0, y: 0, R: 1.5 };
    root.innerHTML = `<div class="row"><label>흐름 <select data-flow>${options}</select></label></div>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="흐름 위에 놓은 원 모양 고리"></svg>
<div class="row">${slider("x", "중심 x", -2, 2, 0.1, 0)}${slider("y", "중심 y", -1.5, 1.5, 0.1, 0)}${slider("R", "반지름", 0.2, 1.9, 0.1, 1.5)}</div><div data-out></div>
<p class="note">고리를 시계 반대 방향으로 한 바퀴 돕니다. 빨간 점은 흐름이 도는 방향을 밀어 주는 곳, 파란 점은 거스르는 곳입니다. 점이 클수록 셉니다. 그림을 끌어 고리를 옮길 수 있습니다.</p>`;
    const $ = s => root.querySelector(s), svg = $("svg");
    $("[data-flow]").value = st.key;
    function draw() {
      const f = FLOWS[st.key], { x, y, R } = st;
      for (const k of ["x", "y", "R"]) { $(`[data-k=${k}]`).value = st[k]; $(`[data-o=${k}]`).textContent = num(st[k], 1); }
      let g = backdrop(f) + `<circle cx="${X(x)}" cy="${Y(y)}" r="${R * K}" fill="#fde047" fill-opacity=".18" stroke="${INK}" stroke-width="2.5"/>`;
      for (let i = 0; i < 36; i++) {
        const t = i / 36 * TAU, c = Math.cos(t), s = Math.sin(t), [u, v] = f.vel(x + R * c, y + R * s), q = -u * s + v * c;
        if (Math.abs(q) > 0.01) g += `<circle cx="${X(x + R * c).toFixed(1)}" cy="${Y(y + R * s).toFixed(1)}" r="${(3 + 5 * Math.min(1.2, Math.abs(q))).toFixed(1)}" fill="${q > 0 ? RED : BLUE}"/>`;
      }
      svg.innerHTML = g;
      const d = Math.hypot(x, y);
      // 개울 밖으로 나가면 둑 바깥은 물이 없다
      const bank = f === FLOWS.stream && Math.abs(y) + R > 2 + 1e-9, hit = f.core && Math.abs(d - R) < 1e-6;
      if (bank || hit) { $("[data-out]").innerHTML = `<p class="big">${bank ? "고리가 둑 밖으로 나갔습니다. 물속으로 옮겨 주세요." : "고리가 와류의 중심을 지나서 계산할 수 없습니다. 조금 옮겨 주세요."}</p>`; return; }
      const line = circulation(f, x, y, R), area = f.inside(x, y, R);
      $("[data-out]").innerHTML = `<div class="two"><div class="box">둘레를 따라 더한 값 (순환 Γ)<br><span class="big">${num(line)}</span></div><div class="box">안쪽 와도를 넓이로 더한 값<br><span class="big">${f.core && area ? `0 + 중심 한 점의 ${num(area)}` : num(area)}</span></div></div>
<p>${f.core ? (area ? "중심을 감싸면 고리의 크기와 상관없이 순환이 2π ≈ 6.28입니다. 와도가 모두 중심 한 점에 모여 있습니다." : "중심을 감싸지 않으면 순환이 0입니다.") : f.eye ? (d + 1 <= R + 1e-9 ? "눈 전체를 감싸서 고리를 더 키워도 순환이 2π ≈ 6.28로 같습니다." : d >= R + 1 - 1e-9 ? "눈을 감싸지 않아 순환이 0입니다." : "눈의 일부만 감싸서, 감싼 만큼만 순환에 들어갑니다.") : f === FLOWS.stream && !area ? "가운데에 놓으면 위쪽의 양과 아래쪽의 음이 서로 지워집니다." : !area ? "안쪽에 와도가 없어 순환이 0입니다." : "두 값이 같습니다. 스토크스 정리입니다."}</p>`;
    }
    $("[data-flow]").addEventListener("change", e => { st.key = e.target.value; draw(); });
    root.addEventListener("input", e => { const k = e.target.dataset.k; if (k) { st[k] = +e.target.value; draw(); } });
    pointer(svg, (x, y) => { const c = (v, m) => Math.round(Math.max(-m, Math.min(m, v)) * 10) / 10; st.x = c(x, 2); st.y = c(y, 1.5); draw(); });
    draw();
  }

  /* ---------- ③ 3차원 curl ---------- */

  function three(root) {
    const st = { A: [[0, 2, 0], [0, 0, 3], [1, 0, 0]], n: [0, 0, 1] }, V = ["u", "v", "w"], C = ["x", "y", "z"];
    root.innerHTML = `<p>속도를 u, v, w = (수)x + (수)y + (수)z 꼴로 정합니다. 처음 값은 영상의 예 <b>(2y, 3z, x)</b>입니다.</p>
<div class="row"><span class="m"><span></span>${C.map(c => `<b style="text-align:center">${c}</b>`).join("")}${st.A.map((r, i) => `<b>${V[i]} =</b>` + r.map((v, j) => `<input type="number" step="1" value="${v}" data-i="${i}" data-j="${j}" aria-label="${V[i]}에서 ${C[j]}의 계수">`).join("")).join("")}</span></div><div data-curl></div>
<p><b>원판(잎)의 방향을 바꿔 보기</b></p><div class="row"><button type="button" data-n="z">눕히기: n = z 방향</button><button type="button" data-n="x">n = x 방향</button><button type="button" data-n="w">n을 ω와 나란히</button></div>
<div class="row"><label class="s">기울기 <input type="range" data-a="th" min="0" max="180" step="1"><output data-o="th"></output></label><label class="s">기울인 쪽 <input type="range" data-a="ph" min="-180" max="180" step="1"><output data-o="ph"></output></label></div><div data-out></div>`;
    const $ = s => root.querySelector(s);
    const P = p => [205 + 70 * (p[0] * 0.91 + p[1] * 0.42), 180 - 70 * (p[2] * 0.92 + p[1] * 0.36 - p[0] * 0.17)];
    function draw() {
      const A = st.A, w = curl3(A), L = Math.hypot(...w), n = st.n, wn = dot(w, n);
      const th = Math.acos(Math.max(-1, Math.min(1, n[2]))) * 180 / Math.PI, ph = Math.atan2(n[1], n[0]) * 180 / Math.PI;
      for (const [k, v] of [["th", th], ["ph", ph]]) { $(`[data-a=${k}]`).value = v; $(`[data-o=${k}]`).textContent = String(Math.round(v)).replace("-", "−") + "°"; }
      const p = v => (v < 0 ? `(${num(v)})` : num(v));
      $("[data-curl]").innerHTML = `<p>ω<sub>x</sub> = ∂w/∂y − ∂v/∂z = ${p(A[2][1])} − ${p(A[1][2])} = <b>${num(w[0])}</b><br>ω<sub>y</sub> = ∂u/∂z − ∂w/∂x = ${p(A[0][2])} − ${p(A[2][0])} = <b>${num(w[1])}</b><br>ω<sub>z</sub> = ∂v/∂x − ∂u/∂y = ${p(A[1][0])} − ${p(A[0][1])} = <b>${num(w[2])}</b></p><p>크기 |ω| = <b>${num(L)}</b>, 작은 물체의 각속도 = |ω|/2 = <b>${num(L / 2)}</b> rad/s</p>`;
      const e = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], X3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const a = X3(n, e).map((v, _, q) => v / Math.hypot(...q)), b = X3(n, a), O = P([0, 0, 0]);
      let g = C.map((c, i) => { const q = [0, 0, 0]; q[i] = 2.1; const s = P(q); return arrow(...O, ...s, "#99a", 1.5) + `<text x="${s[0] + 6}" y="${s[1]}" fill="#556" font-size="14">${c}</text>`; }).join("");
      g += `<path d="M${Array.from({ length: 48 }, (_, i) => { const t = i / 48 * TAU; return P(a.map((v, k) => v * Math.cos(t) + b[k] * Math.sin(t))).map(v => v.toFixed(1)).join(" "); }).join("L")}z" fill="${GREEN}" fill-opacity=".35" stroke="${GREEN}" stroke-width="2"/>`;
      const N = P(n.map(v => v * 1.4)); g += arrow(...O, ...N, GREEN, 3) + `<text x="${N[0] + 7}" y="${N[1] - 12}" fill="${GREEN}" font-size="16" font-weight="bold">n</text>`;
      if (L > 1e-9) { const Q = P(w.map(v => v / L * 2)); g += arrow(...O, ...Q, RED, 3) + `<text x="${Q[0] - 16}" y="${Q[1] + 18}" fill="${RED}" font-size="16" font-weight="bold">ω</text>`; }
      $("[data-out]").innerHTML = `<div class="two"><svg viewBox="0 0 420 330" role="img" aria-label="와도 벡터와 기울인 원판">${g}</svg><div><p>법선 n = (${n.map(v => num(v)).join(", ")})</p><p>스토크스 정리에 들어가는 값<br><span class="big">ω·n = ${num(wn)}</span></p><p>원판이 자기 축 둘레로 도는 각속도<br><span class="big">ω·n / 2 = ${num(wn / 2)} rad/s</span></p><p>반지름 1인 원판 둘레의 순환<br><span class="big">Γ = ${num(wn)} × π = ${num(wn * Math.PI)}</span></p><p class="note">초록 화살표는 법선, 빨간 화살표는 와도의 방향입니다(길이는 그림용).</p></div></div>`;
    }
    root.addEventListener("input", e => {
      const d = e.target.dataset;
      if (d.i !== undefined) { const v = parseFloat(e.target.value); if (!Number.isFinite(v) || Math.abs(v) > 20) return; st.A[d.i][d.j] = v; }
      else if (d.a) { const t = +$("[data-a=th]").value * Math.PI / 180, p = +$("[data-a=ph]").value * Math.PI / 180; st.n = [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)]; }
      draw();
    });
    root.addEventListener("click", e => {
      const k = e.target.dataset.n; if (!k) return;
      const w = curl3(st.A), L = Math.hypot(...w);
      if (k === "z") st.n = [0, 0, 1]; if (k === "x") st.n = [1, 0, 0]; if (k === "w" && L > 1e-9) st.n = w.map(v => v / L);
      draw();
    });
    draw();
  }

  /* ---------- ④ 실제 숫자 ---------- */

  function real(root) {
    const inf = v => Number.isFinite(v);
    const CARDS = [
      ["개울의 나뭇잎", [["가운데 속도 (m/s)", 1, 0.1], ["개울 폭 (m)", 4, 0.5], ["가운데에서 잎까지 (m)", 2, 0.1]], (U, B, y) => { if (B <= 0 || Math.abs(y) > B / 2) return "잎이 둑 밖에 있습니다."; const r = calc.stream(U, B, y); return `흐르는 속도 ${num(r.u)} m/s<br>와도 ${num(r.w)} /s<br>잎의 각속도 ${num(r.half)} rad/s<br><b>${inf(r.T) ? `한 바퀴 ${num(r.T, 1)}초` : "돌지 않는다"}</b>`; }],
      ["태풍 (랭킨 와류)", [["최대 풍속 (m/s)", 50, 5], ["눈의 반지름 (km)", 30, 5], ["중심에서 거리 (km)", 300, 10]], (V, a, r) => { if (V <= 0 || a <= 0 || r < 0) return "0보다 큰 수를 넣어 주세요."; const q = calc.storm(V, a, r); return `눈 안의 잎: 한 바퀴 ${num(q.T, 1)}분<br>그 거리의 바람 ${num(q.v, 1)} m/s<br>그 자리의 와도 ${q.w ? (q.w * 1000).toFixed(2) + " × 10⁻³ /s" : "0"}<br><b>눈을 감싼 순환 ${(q.G / 1e6).toFixed(2)} × 10⁶ m²/s</b>`; }],
      ["커피 잔", [["잔의 반지름 (cm)", 4, 0.5], ["1초에 도는 횟수", 2, 0.5]], (R, n) => { const q = calc.coffee(R, n); return `각속도 ${num(q.O)} rad/s, 와도 ${num(q.w)} /s<br><b>가운데가 가장자리보다 ${num(q.h)} cm 낮다</b>`; }],
      ["칼만 와류", [["막대 지름 (mm)", 2, 1], ["흐름 속도 (m/s)", 10, 0.5]], (D, U) => (D <= 0 || U <= 0 ? "0보다 큰 수를 넣어 주세요." : `<b>1초에 약 ${num(calc.karman(D, U).f, 1)}번 떨어진다</b><br>(St = 0.2로 계산)`)]
    ];
    root.innerHTML = `<div class="two">${CARDS.map((c, i) => `<div class="box" data-c="${i}"><b>${c[0]}</b>${c[1].map(([l, v, s]) => `<div class="row"><label>${l} <input type="number" value="${v}" step="${s}"></label></div>`).join("")}<div data-r></div></div>`).join("")}</div><p class="note">모두 영상에 나온 단순한 모형으로 계산한 값입니다.</p>`;
    const draw = () => root.querySelectorAll("[data-c]").forEach((b, i) => { const v = [...b.querySelectorAll("input")].map(q => parseFloat(q.value)); b.querySelector("[data-r]").innerHTML = v.every(Number.isFinite) ? CARDS[i][2](...v) : "숫자를 넣어 주세요."; });
    root.addEventListener("input", draw);
    draw();
  }

  /* ---------- 시작 ---------- */

  function start(root) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    const TABS = [["① 나뭇잎 띄우기", float], ["② 고리와 순환", loop], ["③ 3차원 curl", three], ["④ 실제 숫자", real]];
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

  const root = document.getElementById("leaf-lab");
  if (root) start(root);
  else document.addEventListener("DOMContentLoaded", () => { const r = document.getElementById("leaf-lab"); if (r) start(r); });
})();
