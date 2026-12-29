/* 가상 로봇 실험실: 바퀴 로봇 몰기, 계산 시간 간격, 라이다, 오류 찾기를 연습한다. 가제보의 원리를 단순하게 만든 모형이다.
   사용법: <div id="gz-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 ---------- */

  // 가제보 예제 diff_drive.sdf의 값: 바퀴 간격 1.25 m, 반지름 0.3 m, 속도와 가속도의 한계
  const CAR = { L: 1.25, r: 0.3, v: 0.5, w: 1, av: 1, aw: 2 };
  const clamp = (x, m) => Math.max(-m, Math.min(m, x));
  // 바퀴의 회전 속도 (rad/s)
  const wheels = (v, w) => ({ left: (v - w * CAR.L / 2) / CAR.r, right: (v + w * CAR.L / 2) / CAR.r });
  // odo: 로봇이 믿는 위치, real: 실제 위치. dr, dl은 실제 반지름과 간격이 적어 둔 값과 다른 비율
  function drive(cmdV, cmdW, T, dr, dl) {
    const dt = 0.01, vt = clamp(cmdV, CAR.v), wt = clamp(cmdW, CAR.w), odo = { x: 0, y: 0, a: 0 }, real = { x: 0, y: 0, a: 0 }, path = [{ t: 0, o: { ...odo }, r: { ...real } }];
    let v = 0, w = 0;
    const go = (p, sv, sw) => { p.x += sv * Math.cos(p.a + sw * dt / 2) * dt; p.y += sv * Math.sin(p.a + sw * dt / 2) * dt; p.a += sw * dt; };
    for (let i = 1; i <= Math.round(T / dt); i++) {
      v += clamp(vt - v, CAR.av * dt); w += clamp(wt - w, CAR.aw * dt);
      go(odo, v, w); go(real, v * (1 + dr), w * (1 + dr) / (1 + dl));
      if (i % 5 === 0) path.push({ t: i * dt, o: { ...odo }, r: { ...real } });
    }
    return { v: vt, w: wt, path, odo, real, gap: Math.hypot(odo.x - real.x, odo.y - real.y) };
  }

  // 1 kg 공을 2 m에서 떨어뜨린다. 바닥은 뻣뻣한 용수철(에너지 손실 없음)이므로 다시 2 m까지 올라와야 옳다
  const G = 9.8, H0 = 2, K = 1e4;
  function bounce(dt, T) {
    let y = H0, v = 0, t = 0;
    const pts = [[0, H0]], tops = [];
    let top = 0, up = false;
    for (let i = 1; i <= Math.round(T / dt); i++) {
      v += (-G + (y < 0 ? -K * y : 0)) * dt; y += v * dt; t = i * dt;
      pts.push([t, y]);
      if (v > 0) { up = true; top = Math.max(top, y); } else if (up) { tops.push(top); up = false; top = 0; }
    }
    return { pts, first: tops.length ? tops[0] : null, max: tops.length ? Math.max(...tops) : null };
  }
  // 한 걸음을 계산하는 데 cost(ms)가 걸릴 때의 실시간 비율 (최대 1)
  const rtf = (dt, cost) => Math.min(1, dt * 1000 / cost);

  // 방 8 m × 5 m, 상자 하나, 가는 기둥 하나(지름 5 cm). 라이다는 (x, 2.5)
  const ROOM = { w: 8, h: 5 }, BOX = { x: 5.2, y: 0.8, w: 1, h: 1 }, POLE = { x: 5, y: 3.53, r: 0.025 };
  function ray(px, py, a) {
    const c = Math.cos(a), s = Math.sin(a);
    let best = Infinity, what = "wall";
    const hit = (d, k = "wall") => { if (d > 1e-9 && d < best) { best = d; what = k; } };
    if (c > 1e-12) hit((ROOM.w - px) / c); else if (c < -1e-12) hit(-px / c);
    if (s > 1e-12) hit((ROOM.h - py) / s); else if (s < -1e-12) hit(-py / s);
    const near = (lo, hi, p, q) => Math.abs(q) < 1e-12 ? (p > lo && p < hi ? [-Infinity, Infinity] : [Infinity, -Infinity]) : [(lo - p) / q, (hi - p) / q].sort((m, n) => m - n);
    const X = near(BOX.x, BOX.x + BOX.w, px, c), Y = near(BOX.y, BOX.y + BOX.h, py, s), a0 = Math.max(X[0], Y[0]), a1 = Math.min(X[1], Y[1]);
    if (a0 < a1 && a0 > 0) hit(a0, "box");
    const dx = POLE.x - px, dy = POLE.y - py, along = dx * c + dy * s, off = dx * dx + dy * dy - along * along;
    if (along > 0 && off < POLE.r * POLE.r) hit(along - Math.sqrt(POLE.r * POLE.r - off), "pole");
    return { d: best, what: best === Infinity ? "none" : what };
  }
  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function scan(n, range, noise, px) {
    const rnd = random(3), list = [];
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n, h = ray(px, 2.5, a), g = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
      const seen = h.d <= range;
      list.push({ a, what: seen ? h.what : "none", d: seen ? h.d + noise * g : range });
    }
    const count = k => list.filter(p => p.what === k).length;
    return { list, step: 360 / n, gap: 3 * 2 * Math.PI / n, pole: count("pole"), box: count("box"), none: count("none"), poleDist: Math.hypot(POLE.x - px, POLE.y - 2.5) };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { wheels, drive, bounce, rtf, scan };
    return;
  }

  /* ---------- 자료 ---------- */

  const ERRORS = [
    ["E: Unable to locate package gz-harmonic", "가제보 저장소를 등록하지 않았거나, 등록한 뒤 목록을 새로 받지 않았습니다. Ubuntu 버전이 맞지 않아도 나옵니다.", "cat /etc/apt/sources.list.d/gazebo-stable.list\nlsb_release -cs\nsudo apt-get update", "첫 줄에 noble이 들어 있어야 합니다. 파일이 없으면 저장소 등록부터 다시 합니다."],
    ["E: Malformed entry 1 in list file .../gazebo-stable.list", "echo로 시작하는 긴 명령이 중간에 끊긴 채 저장되었습니다.", "sudo rm /etc/apt/sources.list.d/gazebo-stable.list", "지운 다음 echo 명령을 한 줄로 통째로 다시 붙여 넣습니다."],
    ["gz: command not found", "가제보가 설치되지 않았거나, ROS 2와 함께 설치한 가제보인데 환경을 불러오지 않았습니다.", "source /opt/ros/jazzy/setup.bash\nwhich gz", "which gz에 아무것도 나오지 않으면 설치 단계로 돌아갑니다."],
    ["Unable to create the rendering window", "그래픽이 문제입니다. 화면 방식(Wayland)과 맞지 않거나 OpenGL 버전이 낮습니다. 가상머신에서 자주 나옵니다.", "QT_QPA_PLATFORM=xcb gz sim shapes.sdf\nLIBGL_ALWAYS_SOFTWARE=1 gz sim shapes.sdf", "한 줄씩 따로 해 봅니다. 둘째 줄은 그래픽 카드 대신 CPU로 그려서 느리지만 안정합니다."],
    ["창은 열리는데 하얗게 멈춰 있음", "가제보의 두 프로그램(계산하는 쪽과 화면을 그리는 쪽)이 서로를 찾지 못하고 있습니다. 네트워크가 멀티캐스트를 막을 때 생깁니다.", "gz sim -v 4 shapes.sdf", "\"GUI requesting list of world names\"가 되풀이되면 이 문제입니다. ROS 2 설치 강의의 보충 R6처럼 방화벽을 확인합니다. 예제를 처음 열 때는 모델을 내려받는 중일 수도 있으니 잠시 기다립니다."],
    ["libEGL warning: DRI2: failed to create dri screen", "오류가 아니라 경고입니다. 쓸 수 있는 그래픽 장치를 하나씩 확인하다가 나옵니다.", "", "공식 문서도 무시해도 된다고 합니다. 창이 잘 뜨면 그대로 씁니다."],
    ["아무것도 움직이지 않음", "시뮬레이션이 멈춤 상태로 시작했습니다. 처음에는 늘 그렇습니다.", "gz sim -r shapes.sdf", "화면 왼쪽 아래의 재생 단추를 누르거나, 위처럼 -r을 붙여 바로 시작합니다."],
    ["ROS 2로 보낸 명령에 로봇이 반응하지 않음", "가제보와 ROS 2는 서로 다른 통신망을 씁니다. 둘을 잇는 다리(ros_gz_bridge)가 없습니다.", "gz topic -l\nros2 topic list", "첫 줄에만 있고 둘째 줄에 없는 토픽이면 다리를 놓아야 합니다."],
    ["실시간 비율(RTF)이 100 %보다 훨씬 작음", "컴퓨터가 한 걸음을 계산하는 데 걸리는 시간이 시뮬레이션의 한 걸음보다 깁니다.", "gz sim -s -r shapes.sdf", "화면 없이 돌리면(-s) 얼마나 빨라지는지 봅니다. 빨라지면 그래픽이 원인입니다. 센서의 해상도와 빈도를 낮추는 것도 방법입니다."]
  ];

  /* ---------- 화면 ---------- */

  const BLUE = "#1865F2", RED = "#c2410c", GREEN = "#15803d", INK = "#444";
  const TABS = { drive: "로봇 몰기", step: "시간 간격", lidar: "라이다", err: "오류 찾기" };
  const CSS = `
#gz-lab{font-size:15px;line-height:1.6;color:#333}
#gz-lab *{box-sizing:border-box}
#gz-lab .row{display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;margin:10px 0}
#gz-lab label{display:flex;align-items:center;gap:8px}
#gz-lab .wide{flex:1 1 260px}
#gz-lab input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
#gz-lab select{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#gz-lab output{font-weight:bold;min-width:5em;text-align:right}
#gz-lab button{font:inherit;padding:7px 14px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#gz-lab button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
#gz-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#gz-lab svg{display:block;width:100%;height:auto}
#gz-lab .note{margin:8px 0;color:#555;font-size:14px}
#gz-lab .say{margin:10px 0;font-weight:bold}
#gz-lab .code{background:#eef2fb;border-radius:6px;padding:10px 12px;margin:8px 0;font:14px/1.7 Consolas,Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere}`;

  const root = document.getElementById("gz-lab");
  if (!root) return;
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 15}" fill="${o.fill || INK}" text-anchor="${o.anchor || "start"}"${o.bold ? ' font-weight="bold"' : ""}>${esc(s)}</text>`;
  const fix = (x, n) => (Math.abs(x) < 0.5 * 10 ** -n ? 0 : x).toFixed(n);
  const slide = (g, k, name, min, max, step) => `<label class="wide">${name} <input type="range" min="${min}" max="${max}" step="${step}" value="${S[g][k]}" data-g="${g}" data-k="${k}"><output data-o="${k}"></output></label>`;
  const S = { tab: "drive", drive: { v: 0.5, w: 0.05, T: 20, dr: 0, dl: 0 }, step: { dt: 1, cost: 0.5 }, lidar: { n: 90, range: 6, noise: 0, x: 2 }, err: 0 };

  root.innerHTML = `<style>${CSS}</style><div class="row" role="tablist" aria-label="연습 고르기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div><div class="body" role="tabpanel"></div>`;
  const body = root.querySelector(".body"), $ = s => body.querySelector(s), out = (k, s) => { $(`[data-o=${k}]`).textContent = s; };

  const VIEWS = {
    drive: () => `<div class="row"><button type="button" data-go="0.5,0">똑바로</button><button type="button" data-go="0.5,0.5">왼쪽으로 돌기</button><button type="button" data-go="0,1">제자리 돌기</button><button type="button" data-go="1,0">속도 1.0 명령</button></div>
<div class="row">${slide("drive", "v", "앞으로 가는 속도 linear.x", -1, 1, 0.05)}${slide("drive", "w", "도는 속도 angular.z", -1, 1, 0.05)}</div>
<div class="row">${slide("drive", "T", "움직인 시간", 1, 60, 1)}</div>
<div class="row">${slide("drive", "dr", "실제 바퀴 반지름의 차이", -10, 10, 1)}${slide("drive", "dl", "실제 바퀴 간격의 차이", -10, 10, 1)}</div>
<div class="pic"></div><p class="say" aria-live="polite"></p><div class="code"></div><p class="note"></p>`,
    step: () => `<div class="row">${slide("step", "dt", "한 걸음의 시간", 1, 25, 1)}${slide("step", "cost", "계산에 드는 시간", 0.1, 10, 0.1)}</div>
<div class="pic"></div><p class="say" aria-live="polite"></p>
<p class="note">한 걸음의 시간은 가제보 파일의 max_step_size에 해당합니다. 1 kg 공을 2 m에서 떨어뜨립니다. 바닥에서 에너지를 잃지 않게 했으니 다시 2 m까지 올라와야 옳습니다. 바닥을 뻣뻣한 용수철(10,000 N/m)로 본 단순한 모형이며, 가제보의 실제 접촉 계산은 이보다 정교합니다.</p>`,
    lidar: () => `<div class="row">${slide("lidar", "n", "한 바퀴의 광선 수", 12, 720, 6)}${slide("lidar", "range", "잴 수 있는 최대 거리", 1, 8, 0.5)}</div>
<div class="row">${slide("lidar", "noise", "잡음 (표준편차)", 0, 0.1, 0.01)}${slide("lidar", "x", "라이다의 위치", 0.5, 4.5, 0.1)}</div>
<div class="pic"></div><p class="say" aria-live="polite"></p>
<p class="note">위에서 내려다본 방(8 m × 5 m)입니다. 파란 점이 라이다가 잰 점, 주황 점이 지름 5 cm 기둥에 맞은 점입니다. 실제 벽은 회색 선입니다.</p>`,
    err: () => {
      const e = ERRORS[S.err];
      return `<div class="row"><label style="width:100%"><span style="white-space:nowrap">증상</span> <select style="width:100%" data-e="1">${ERRORS.map((v, i) => `<option value="${i}"${i === S.err ? " selected" : ""}>${esc(v[0])}</option>`).join("")}</select></label></div>
<p class="say" style="color:${RED}">${esc(e[0])}</p><p><strong>원인:</strong> ${esc(e[1])}</p>${e[2] ? `<p><strong>해 볼 명령:</strong></p><div class="code">${esc(e[2])}</div>` : ""}<p><strong>다음:</strong> ${esc(e[3])}</p>`;
    }
  };

  const PAINT = {
    drive() {
      const D = S.drive, r = drive(D.v, D.w, D.T, D.dr / 100, D.dl / 100), W = 720, H = 380, wh = wheels(r.v, r.w);
      const all = r.path.flatMap(p => [p.o, p.r]), xs = all.map(p => p.x), ys = all.map(p => p.y);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, span = Math.max((Math.max(...xs) - Math.min(...xs) + 2.4) / (W - 20), (Math.max(...ys) - Math.min(...ys) + 2.4) / (H - 20));
      const X = x => W / 2 + (x - cx) / span, Y = y => H / 2 - (y - cy) / span, unit = [1, 2, 5, 10].find(u => u / span > 32) || 10;
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="로봇이 지나간 길. 마지막 위치 x ${fix(r.real.x, 2)}, y ${fix(r.real.y, 2)} 미터"><rect width="${W}" height="${H}" fill="#f8fafc"/>`;
      for (let g = Math.ceil((cx - W * span / 2) / unit) * unit; X(g) < W; g += unit) s += `<line x1="${X(g)}" y1="0" x2="${X(g)}" y2="${H}" stroke="#dfe4ec"/>`;
      for (let g = Math.ceil((cy - H * span / 2) / unit) * unit; Y(g) > 0; g += unit) s += `<line x1="0" y1="${Y(g)}" x2="${W}" y2="${Y(g)}" stroke="#dfe4ec"/>`;
      const line = (k, c, d) => `<polyline fill="none" stroke="${c}" stroke-width="3"${d ? ` stroke-dasharray="${d}"` : ""} points="${r.path.map(p => X(p[k].x).toFixed(1) + "," + Y(p[k].y).toFixed(1)).join(" ")}"/>`;
      const off = D.dr || D.dl;
      if (off) s += line("o", "#999", "7 5");
      s += line("r", BLUE) + `<circle cx="${X(0)}" cy="${Y(0)}" r="5" fill="${INK}"/>`;
      const bot = (p, c) => { const m = 1 / span; return `<g transform="translate(${X(p.x)} ${Y(p.y)}) rotate(${-p.a * 180 / Math.PI}) scale(${m})"><rect x="-0.8" y="-0.5" width="1.6" height="1" fill="${c}" opacity=".85"/><rect x="-0.3" y="-0.72" width="0.6" height="0.2" fill="#222"/><rect x="-0.3" y="0.52" width="0.6" height="0.2" fill="#222"/><path d="M0.35 -0.25L0.7 0L0.35 0.25z" fill="#fff"/></g>`; };
      if (off) s += bot(r.odo, "#aaa");
      s += bot(r.real, BLUE) + text(10, H - 10, `눈금 한 칸 ${unit} m`, { size: 14 }) + (off ? text(W - 10, 22, "회색: 로봇이 믿는 길, 파랑: 실제 길", { size: 14, anchor: "end" }) : "") + "</svg>";
      $(".pic").innerHTML = s;
      out("v", fix(D.v, 2) + " m/s"); out("w", fix(D.w, 2) + " rad/s"); out("T", D.T + "초"); out("dr", D.dr + " %"); out("dl", D.dl + " %");
      $(".say").innerHTML = (Math.abs(D.v) > CAR.v ? `<span style="color:${RED}">명령은 ${fix(D.v, 2)} m/s이지만 이 로봇의 최고 속도는 0.5 m/s입니다.</span> ` : "") + `왼쪽 바퀴 ${fix(wh.left, 2)} rad/s, 오른쪽 바퀴 ${fix(wh.right, 2)} rad/s. ${Math.abs(r.w) < 1e-9 ? "똑바로 갑니다." : Math.abs(r.v) < 1e-9 ? "제자리에서 돕니다." : `반지름 ${fix(Math.abs(r.v / r.w), 2)} m의 원을 그립니다.`}${off ? ` ${D.T}초 뒤 로봇이 믿는 위치와 실제 위치는 ${fix(r.gap, 2)} m 다릅니다.` : ""}`;
      $(".code").textContent = `gz topic -t "/model/vehicle_blue/cmd_vel" -m gz.msgs.Twist -p "linear: {x: ${+D.v.toFixed(2)}}, angular: {z: ${+D.w.toFixed(2)}}"`;
      $(".note").textContent = "위 명령을 가제보의 예제 diff_drive.sdf에서 쓰면 파란 로봇이 같은 명령으로 움직입니다. 바퀴 간격 1.25 m, 반지름 0.3 m, 가속도 한계 1 m/s²는 그 예제의 값입니다. 미끄러짐은 넣지 않았습니다.";
    },
    step() {
      const D = S.step, dt = D.dt / 1000, T = 5, r = bounce(dt, T), W = 720, H = 300, X = t => 50 + t / T * (W - 60), top = 4, Y = y => H - 40 - Math.min(y, top) / top * (H - 60);
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="공의 높이와 시간"><rect width="${W}" height="${H}" fill="#f8fafc"/>`;
      for (let g = 0; g <= top; g++) s += `<line x1="50" y1="${Y(g)}" x2="${W - 10}" y2="${Y(g)}" stroke="${g === 2 ? GREEN : "#dfe4ec"}"${g === 2 ? ' stroke-dasharray="6 5"' : ""}/>` + text(42, Y(g) + 5, g, { size: 14, anchor: "end" });
      s += `<polyline fill="none" stroke="${BLUE}" stroke-width="2.5" points="${r.pts.map(p => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" ")}"/>`;
      s += text(W - 12, Y(2) - 7, "옳은 높이 2 m", { size: 14, fill: GREEN, anchor: "end" }) + text(58, 16, "높이 (m)", { size: 14 }) + (r.max > top ? text(W / 2, 40, "그림 위로 벗어남", { size: 14, fill: RED, anchor: "middle" }) : "") + text(W - 12, H - 10, "시뮬레이션 시간 0~5초", { size: 14, anchor: "end" }) + "</svg>";
      $(".pic").innerHTML = s;
      const f = rtf(dt, D.cost), wall = 10 / f;
      out("dt", D.dt + " ms"); out("cost", fix(D.cost, 1) + " ms");
      const bad = r.first === null || Math.abs(r.first - 2) > 0.2;
      $(".say").innerHTML = `<span style="color:${bad ? RED : GREEN}">첫 번째로 튀어 오른 높이 ${r.first === null ? "-" : fix(r.first, 2) + " m"}${bad ? " (틀림)" : ""}.</span> 가상 세계의 10초에 ${Math.round(10 / dt).toLocaleString("ko-KR")}걸음이 필요합니다. 실시간 비율 ${fix(f * 100, 0)} %, 실제로 ${fix(wall, 1)}초가 걸립니다.`;
    },
    lidar() {
      const D = S.lidar, r = scan(D.n, D.range, D.noise, D.x), k = 85, m = 20, W = ROOM.w * k + 2 * m, H = ROOM.h * k + 2 * m, X = x => m + x * k, Y = y => H - m - y * k;
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="라이다가 본 방"><rect width="${W}" height="${H}" fill="#f8fafc"/><rect x="${m}" y="${m}" width="${ROOM.w * k}" height="${ROOM.h * k}" fill="#fff" stroke="#999" stroke-width="3"/>`;
      s += `<rect x="${X(BOX.x)}" y="${Y(BOX.y + BOX.h)}" width="${BOX.w * k}" height="${BOX.h * k}" fill="#e5e7eb" stroke="#999" stroke-width="2"/>`;
      const pts = [], ends = [];
      for (const p of r.list) {
        const ex = X(D.x + p.d * Math.cos(p.a)).toFixed(1), ey = Y(2.5 + p.d * Math.sin(p.a)).toFixed(1);
        pts.push(`M${X(D.x)} ${Y(2.5)}L${ex} ${ey}`);
        if (p.what !== "none") ends.push(`<circle cx="${ex}" cy="${ey}" r="${p.what === "pole" ? 6 : 3}" fill="${p.what === "pole" ? RED : BLUE}"/>`);
      }
      s += `<path d="${pts.join("")}" stroke="#93b8f8" stroke-width="${D.n > 200 ? 0.4 : 0.9}" fill="none"/>${ends.join("")}<circle cx="${X(POLE.x)}" cy="${Y(POLE.y)}" r="${POLE.r * k + 1}" fill="#222"/>` + text(X(POLE.x) + 12, Y(POLE.y) - 8, "기둥 5 cm", { size: 14 }) + text(X(BOX.x + BOX.w / 2), Y(BOX.y + BOX.h / 2) + 5, "상자", { anchor: "middle" });
      s += `<circle cx="${X(D.x)}" cy="${Y(2.5)}" r="10" fill="${INK}"/>` + text(X(D.x), Y(2.5) + 30, "라이다", { anchor: "middle", bold: 1 }) + "</svg>";
      $(".pic").innerHTML = s;
      out("n", D.n + "개"); out("range", fix(D.range, 1) + " m"); out("noise", fix(D.noise * 100, 0) + " cm"); out("x", fix(D.x, 1) + " m");
      const far = r.poleDist > D.range;
      $(".say").innerHTML = `광선 사이의 각도 ${fix(r.step, 1)}°, 3 m 앞에서 점 사이 ${fix(r.gap * 100, 1)} cm. ` + (r.pole ? `기둥에 광선 ${r.pole}개가 맞았습니다.` : `<span style="color:${RED}">기둥을 보지 못했습니다.</span> ${far ? "기둥이 잴 수 있는 거리보다 멀리 있습니다." : "광선이 기둥의 옆으로 지나갔습니다."}`) + (r.none ? ` 아무것도 못 잰 광선 ${r.none}개.` : "");
    },
    err() {}
  };

  function draw() {
    root.querySelectorAll("[data-t]").forEach(b => b.setAttribute("aria-selected", b.dataset.t === S.tab));
    body.innerHTML = VIEWS[S.tab]();
    PAINT[S.tab]();
  }
  root.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.t) { S.tab = b.dataset.t; draw(); }
    if (b.dataset.go) {
      const [v, w] = b.dataset.go.split(",").map(Number);
      S.drive.v = v; S.drive.w = w;
      $("[data-k=v]").value = v; $("[data-k=w]").value = w;
      PAINT.drive();
    }
  });
  root.addEventListener("input", ev => {
    const d = ev.target.dataset;
    if (d.g) { S[d.g][d.k] = +ev.target.value; PAINT[d.g](); }
    if (d.e) { S.err = +ev.target.value; draw(); $("select").focus({ preventScroll: true }); }
  });
  draw();
})();
