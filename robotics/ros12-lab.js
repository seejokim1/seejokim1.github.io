/* ROS 1과 ROS 2 비교 실험실: 연결 실험, 끊김과 QoS, 실시간 제어, 코드 비교. 원리를 단순하게 만든 모형이며 진짜 ROS는 아니다.
   사용법: <div id="ros12-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 ---------- */

  // 연결 실험. 노드: 라이다 → 주행 → 바퀴, 나중에 켜는 화면(라이다를 구독)
  const NODES = { lidar: "라이다", nav: "주행", motor: "바퀴", view: "화면" };
  const WANT = [["lidar", "nav"], ["nav", "motor"], ["lidar", "view"]];
  function newGraph(ros) {
    const g = { ros, master: ros === 1 ? 1 : 0, epoch: 1, on: { lidar: 1, nav: 1, motor: 1, view: 0 }, links: [] };
    join(g);
    return g;
  }
  // ROS 1에서는 두 노드가 지금 살아 있는 같은 마스터에 등록되어 있어야 새로 연결된다. on 값은 등록한 마스터의 번호(0은 꺼짐, -1은 켜졌지만 마스터를 기다리는 중)
  function join(g) {
    for (const [a, b] of WANT) {
      if (!g.on[a] || !g.on[b] || g.links.some(l => l[0] === a && l[1] === b)) continue;
      if (g.ros === 2 || (g.master && g.on[a] === g.master && g.on[b] === g.master)) g.links.push([a, b]);
    }
  }
  function act(g, what) {
    if (what === "master") { if (g.master) g.master = 0; else { g.epoch++; g.master = g.epoch; for (const k in g.on) if (g.on[k] === -1) g.on[k] = g.epoch; } } // 기다리던 노드는 새 마스터에 등록한다
    else if (g.on[what]) { g.on[what] = 0; g.links = g.links.filter(l => !l.includes(what)); }
    else g.on[what] = g.ros === 2 ? 1 : g.master || 0;
    join(g);
    return g;
  }

  // 끊김 실험: 10초 동안 f Hz로 보내고, 3초부터 gap초 동안 끊긴다
  const T0 = 3, TOTAL = 10;
  function outage(f, gap, rel, depth, life) {
    const list = [], back = T0 + gap;
    for (let k = 0; k < f * TOTAL; k++) list.push({ t: k / f, got: k / f, state: "ok" });
    const cut = list.filter(m => m.t >= T0 - 1e-9 && m.t < back - 1e-9);
    cut.forEach((m, i) => {
      const kept = rel && i >= cut.length - depth, fresh = !life || back - m.t <= life + 1e-9;
      m.state = !kept ? "lost" : fresh ? "late" : "old";
      m.got = m.state === "late" ? back : null;
    });
    const late = cut.filter(m => m.state === "late");
    return { list, back, cut: cut.length, late: late.length, lost: cut.filter(m => m.state === "lost").length, old: cut.filter(m => m.state === "old").length, oldest: late.length ? back - late[0].t : 0 };
  }

  // 거꾸로 선 막대(길이 0.5 m). 2초마다 툭 치는 순간 제어 프로그램이 stall초 동안 멈춘다
  function pendulum(period, stall) {
    const dt = 0.0005, w2 = 9.8 / 0.5, Kp = 60, Kd = 10, pts = [];
    let a = 0, v = 0, u = 0, next = 0, busy = -1, max = 0, fell = null;
    const N = Math.round(9 / dt), every = Math.round(2 / dt);
    for (let i = 0; i <= N; i++) {
      const t = i * dt;
      if (i % every === every / 2 + 1) { // 제어 계산 바로 뒤에 친다(가장 나쁜 경우)
        v += 1; busy = t + stall; }
      if (t >= next - 1e-9) { if (t >= busy - 1e-9) u = Math.max(-80, Math.min(80, -Kp * a - Kd * v)); next += period; }
      v += (w2 * Math.sin(a) + u) * dt; a += v * dt;
      max = Math.max(max, Math.abs(a));
      if (i % 20 === 0) pts.push([t, a]);
      if (Math.abs(a) > Math.PI / 3) { fell = t; pts.push([t, a]); break; }
    }
    return { pts, max: max * 180 / Math.PI, fell };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { newGraph, act, outage, pendulum };
    return;
  }

  /* ---------- 자료 ---------- */

  const CODE = [
    ["노드 만들기", "import rospy\n\nrospy.init_node('asdf')\nrospy.loginfo('Created node')", "import rclpy\n\nrclpy.init()\nnode = rclpy.create_node('asdf')\nnode.get_logger().info('Created node')", "ROS 1은 프로그램 하나가 노드 하나입니다. ROS 2의 노드는 객체라서 한 프로그램에 여러 개를 둘 수 있습니다."],
    ["보내기 (publisher)", "pub = rospy.Publisher(\n    'chatter', String, queue_size=10)", "pub = node.create_publisher(\n    String, 'chatter', 10)", "형식과 이름의 순서가 바뀌었습니다. 마지막의 10은 QoS 설정의 대기열 크기입니다."],
    ["받기 (subscriber)", "sub = rospy.Subscriber(\n    'chatter', String, callback)\nrospy.spin()", "sub = node.create_subscription(\n    String, 'chatter', callback, 10)\nrclpy.spin(node)", "ROS 2에서는 QoS(대기열 크기)를 꼭 적어야 합니다. spin에는 돌릴 노드를 넘깁니다."],
    ["파라미터", "port = rospy.get_param(\n    'port', '/dev/ttyUSB0')", "port = node.declare_parameter(\n    'port', '/dev/ttyUSB0').value", "ROS 1의 파라미터는 마스터 한곳에 모여 있습니다. ROS 2는 노드마다 자기 것을 갖고, 먼저 선언해야 합니다."],
    ["서비스 부르기", "rospy.wait_for_service('add_two_ints')\nadd = rospy.ServiceProxy(\n    'add_two_ints', AddTwoInts)\nresp = add(req)", "add = node.create_client(\n    AddTwoInts, 'add_two_ints')\nadd.wait_for_service()\nfuture = add.call_async(req)\nrclpy.spin_until_future_complete(node, future)", "ROS 2는 부탁만 해 두고 답을 나중에 받는 방식이 기본입니다. 콜백 안에서는 spin_until_future_complete를 쓰지 않습니다. 멈춰 버립니다."],
    ["명령어: 실행", "roscore\nrosrun 패키지 노드\nroslaunch 패키지 파일.launch", "(필요 없음)\nros2 run 패키지 노드\nros2 launch 패키지 파일.launch.py", "ROS 2에는 roscore가 없습니다. launch 파일은 파이썬, XML, YAML 가운데 골라 씁니다."],
    ["명령어: 들여다보기", "rosnode list\nrostopic list\nrostopic echo /scan\nrosparam list\nrosmsg show std_msgs/String", "ros2 node list\nros2 topic list\nros2 topic echo /scan\nros2 param list\nros2 interface show std_msgs/msg/String", "대부분 ros2 뒤에 띄어 쓰는 모양으로 바뀌었습니다. 형식 이름에는 msg가 들어갑니다."],
    ["명령어: 빌드", "cd ~/catkin_ws\ncatkin_make\nsource devel/setup.bash", "cd ~/ros2_ws\ncolcon build\nsource install/setup.bash", "colcon은 devel 폴더를 만들지 않습니다. 결과는 install 폴더에 들어갑니다."]
  ];

  /* ---------- 화면 ---------- */

  const BLUE = "#1865F2", RED = "#c2410c", GREEN = "#15803d", AMBER = "#b45309", INK = "#444";
  const TABS = { graph: "연결 실험", gap: "끊김과 QoS", rt: "실시간 제어", code: "코드 비교" };
  const CSS = `
#ros12-lab{font-size:15px;line-height:1.6;color:#333}
#ros12-lab *{box-sizing:border-box}
#ros12-lab .row{display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;margin:10px 0}
#ros12-lab label{display:flex;align-items:center;gap:8px}
#ros12-lab .wide{flex:1 1 260px}
#ros12-lab input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
#ros12-lab select{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#ros12-lab output{font-weight:bold;min-width:4.5em;text-align:right}
#ros12-lab button{font:inherit;padding:7px 14px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#ros12-lab button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
#ros12-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#ros12-lab svg{display:block;width:100%;height:auto}
#ros12-lab .two{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:12px}
#ros12-lab .box{border:1px solid #d5d9e2;border-radius:8px;padding:10px;min-width:0}
#ros12-lab .note{margin:8px 0;color:#555;font-size:14px}
#ros12-lab .say{margin:10px 0;font-weight:bold}
#ros12-lab .code{background:#eef2fb;border-radius:6px;padding:10px 12px;margin:8px 0 0;font:13px/1.7 Consolas,Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere}`;

  const root = document.getElementById("ros12-lab");
  if (!root) return;
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 15}" fill="${o.fill || INK}" text-anchor="${o.anchor || "start"}"${o.bold ? ' font-weight="bold"' : ""}>${esc(s)}</text>`;
  const fresh = () => ({ 1: newGraph(1), 2: newGraph(2), said: "두 로봇 모두 라이다 → 주행 → 바퀴로 잘 통하고 있습니다. 위의 단추를 눌러 보세요." });
  const S = { tab: "graph", graph: fresh(), gap: { f: 10, gap: 3, rel: 1, depth: 10, life: 0 }, rt: { period: 10, stall: 0 }, code: 0 };
  const slide = (g, k, name, min, max, step) => `<label class="wide">${name} <input type="range" min="${min}" max="${max}" step="${step}" value="${S[g][k]}" data-g="${g}" data-k="${k}"><output data-o="${k}"></output></label>`;

  root.innerHTML = `<style>${CSS}</style><div class="row" role="tablist" aria-label="실험 고르기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div><div class="body" role="tabpanel"></div>`;
  const body = root.querySelector(".body"), $ = s => body.querySelector(s), out = (k, s) => { $(`[data-o=${k}]`).textContent = s; };

  function graphSvg(g) {
    const P = { lidar: [70, 190], nav: [180, 190], motor: [290, 190], view: [125, 290] }, M = [180, 60];
    let s = `<svg viewBox="0 0 360 330" role="img" aria-label="ROS ${g.ros}의 연결 ${g.links.length}개">`;
    if (g.ros === 1) {
      for (const k in P) if (g.on[k]) { const ok = g.master && g.on[k] === g.master; s += `<line x1="${M[0]}" y1="${M[1] + 20}" x2="${P[k][0]}" y2="${P[k][1] - 20}" stroke="${ok ? "#9ab" : "#ddd"}" stroke-dasharray="4 4"/>`; }
      s += `<rect x="${M[0] - 62}" y="${M[1] - 22}" width="124" height="44" rx="6" fill="${g.master ? "#fde9d9" : "#eee"}" stroke="${g.master ? AMBER : "#aaa"}" stroke-width="2"/>` + text(M[0], M[1] + 5, g.master ? "roscore" : "roscore 꺼짐", { anchor: "middle", bold: 1, fill: g.master ? INK : "#777" });
    } else s += text(M[0], M[1] + 5, "가운데 관리자 없음", { anchor: "middle", fill: "#777" });
    for (const [a, b] of WANT) {
      const [x1, y1] = P[a], [x2, y2] = P[b], on = g.links.some(l => l[0] === a && l[1] === b), both = g.on[a] && g.on[b];
      if (!on && !both) continue;
      const side = y1 === y2, X1 = side ? x1 + 40 : x1 + 12, Y1 = side ? y1 : y1 + 20, X2 = side ? x2 - 46 : x2 - 12, Y2 = side ? y2 : y2 - 26;
      s += `<line x1="${X1}" y1="${Y1}" x2="${X2}" y2="${Y2}" stroke="${on ? BLUE : RED}" stroke-width="3"${on ? "" : ' stroke-dasharray="5 5"'}/>`;
      if (on) { const t = Math.atan2(Y2 - Y1, X2 - X1); s += `<path transform="translate(${X2} ${Y2}) rotate(${t * 180 / Math.PI})" d="M8 0L-4 -6L-4 6z" fill="${BLUE}"/>`; }
      else s += text((X1 + X2) / 2 + (side ? 0 : 16), (Y1 + Y2) / 2 + (side ? -8 : 5), "✕", { anchor: "middle", fill: RED, bold: 1, size: 18 });
    }
    for (const k in P) s += `<rect x="${P[k][0] - 40}" y="${P[k][1] - 20}" width="80" height="40" rx="6" fill="${g.on[k] ? "#cfdffb" : "#fff"}" stroke="${g.on[k] ? BLUE : "#bbb"}" stroke-width="2"${g.on[k] ? "" : ' stroke-dasharray="4 4"'}/>` + text(P[k][0], P[k][1] + 5, NODES[k], { anchor: "middle", bold: g.on[k], fill: g.on[k] ? INK : "#888" });
    return s + "</svg>";
  }

  const VIEWS = {
    graph: () => {
      const G = S.graph, has = (g, a, b) => g.links.some(l => l[0] === a && l[1] === b);
      return `<div class="row"><button type="button" data-a="master">roscore ${G[1].master ? "끄기" : "켜기"}</button><button type="button" data-a="view">화면 노드 ${G[2].on.view ? "끄기" : "켜기"}</button><button type="button" data-a="nav">주행 노드 ${G[2].on.nav ? "끄기" : "켜기"}</button><button type="button" data-a="reset">처음부터</button></div>
<div class="two">${[1, 2].map(r => `<div class="box"><strong>ROS ${r}</strong>${graphSvg(G[r])}<div>로봇 주행: ${has(G[r], "lidar", "nav") && has(G[r], "nav", "motor") ? `<b style="color:${GREEN}">움직인다</b>` : `<b style="color:${RED}">멈췄다</b>`}</div></div>`).join("")}</div>
<p class="say" aria-live="polite">${esc(G.said)}</p>
<p class="note">파란 화살표는 메시지가 오가는 길, 빨간 점선은 두 노드가 켜져 있는데 연결되지 못한 길입니다.</p>`;
    },
    gap: () => `<div class="row">${slide("gap", "f", "1초에 보내는 수", 1, 20, 1)}${slide("gap", "gap", "와이파이가 끊긴 시간", 0.5, 6, 0.5)}</div>
<div class="row"><label>신뢰성 <select data-g="gap" data-k="rel"><option value="1">꼭 전달 (reliable)</option><option value="0">최선만 (best effort)</option></select></label>${slide("gap", "depth", "대기열 크기 (depth)", 1, 100, 1)}</div>
<div class="row"><label>메시지의 유효 시간 (lifespan) <select data-g="gap" data-k="life"><option value="0">정하지 않음</option><option value="0.5">0.5초</option><option value="1">1초</option><option value="2">2초</option></select></label></div>
<div class="pic"></div><p class="say" aria-live="polite"></p>
<p class="note">파랑: 바로 받음, 주황: 다시 이어진 뒤 늦게 받음, 빨강: 사라짐, 회색: 유효 시간이 지나 버림. 다시 이어지면 바로 밀린 것을 보낸다고 본 단순한 모형입니다.</p>`,
    rt: () => `<div class="row">${slide("rt", "period", "제어를 되풀이하는 간격", 1, 200, 1)}${slide("rt", "stall", "프로그램이 멈추는 시간", 0, 500, 10)}</div>
<div class="pic"></div><p class="say" aria-live="polite"></p>
<p class="note">길이 0.5 m의 막대를 거꾸로 세워 둡니다. 2초마다 툭 치는데, 하필 그 순간 프로그램이 멈춘다고 봅니다. 멈춘 동안에는 바로 앞의 힘을 그대로 냅니다. 60°를 넘으면 넘어진 것입니다.</p>`,
    code: () => {
      const c = CODE[S.code];
      return `<div class="row"><label>비교할 것 <select data-c="1">${CODE.map((v, i) => `<option value="${i}"${i === S.code ? " selected" : ""}>${v[0]}</option>`).join("")}</select></label></div>
<div class="two"><div class="box"><strong>ROS 1</strong><div class="code">${esc(c[1])}</div></div><div class="box"><strong>ROS 2</strong><div class="code">${esc(c[2])}</div></div></div><p class="say">${esc(c[3])}</p>`;
    }
  };

  const PAINT = {
    graph() {}, code() {},
    gap() {
      const D = S.gap, r = outage(D.f, D.gap, D.rel, D.depth, D.life), W = 720, X = t => 60 + t / TOTAL * (W - 80), A = 50, B = 170;
      const col = { ok: BLUE, late: AMBER, lost: RED, old: "#999" };
      let s = `<svg viewBox="0 0 ${W} 215" role="img" aria-label="끊긴 동안의 메시지 ${r.cut}개 가운데 ${r.late}개를 늦게 받음"><rect x="${X(T0)}" y="20" width="${X(r.back) - X(T0)}" height="170" fill="#fdeee6"/>` + text((X(T0) + X(r.back)) / 2, 15, "끊김", { anchor: "middle", fill: RED, size: 14 });
      s += text(4, A + 5, "보냄", { bold: 1 }) + text(4, B + 5, "받음", { bold: 1 }) + `<line x1="55" y1="${A}" x2="${W - 10}" y2="${A}" stroke="#aaa"/><line x1="55" y1="${B}" x2="${W - 10}" y2="${B}" stroke="#aaa"/>`;
      for (const m of r.list) {
        s += `<circle cx="${X(m.t).toFixed(1)}" cy="${A}" r="${D.f > 10 ? 2.5 : 4}" fill="${col[m.state]}"/>`;
        if (m.got !== null) s += `<line x1="${X(m.t).toFixed(1)}" y1="${A + 5}" x2="${X(m.got).toFixed(1)}" y2="${B - 5}" stroke="${col[m.state]}" stroke-width="1" opacity=".55"/><circle cx="${X(m.got).toFixed(1)}" cy="${B}" r="${D.f > 10 ? 2.5 : 4}" fill="${col[m.state]}"/>`;
      }
      for (let t = 0; t <= TOTAL; t += 2) s += text(X(t), 208, t + "초", { anchor: "middle", size: 13 });
      $(".pic").innerHTML = s + "</svg>";
      out("f", D.f + "개"); out("gap", D.gap.toFixed(1) + "초"); out("depth", D.depth + "개");
      $(".say").innerHTML = `끊긴 동안 보낸 ${r.cut}개 가운데 <span style="color:${AMBER}">늦게 받은 것 ${r.late}개</span>, <span style="color:${RED}">사라진 것 ${r.lost}개</span>${D.life ? `, 오래되어 버린 것 ${r.old}개` : ""}.${r.late ? ` 가장 오래된 메시지는 ${r.oldest.toFixed(1)}초 전의 것입니다.` : ""}`;
    },
    rt() {
      const D = S.rt, r = pendulum(D.period / 1000, D.stall / 1000), W = 720, H = 260, X = t => 55 + t / 9 * (W - 70), Y = a => H / 2 - 10 - a * 180 / Math.PI / 70 * (H / 2 - 20);
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="막대의 기울기와 시간"><rect width="${W}" height="${H}" fill="#f8fafc"/>`;
      for (const g of [-60, -30, 0, 30, 60]) s += `<line x1="55" y1="${Y(g * Math.PI / 180)}" x2="${W - 15}" y2="${Y(g * Math.PI / 180)}" stroke="${Math.abs(g) === 60 ? RED : "#dfe4ec"}"${Math.abs(g) === 60 ? ' stroke-dasharray="6 5"' : ""}/>` + text(48, Y(g * Math.PI / 180) + 5, g + "°", { anchor: "end", size: 13 });
      s += `<polyline fill="none" stroke="${r.fell === null ? BLUE : RED}" stroke-width="2.5" points="${r.pts.map(p => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" ")}"/>`;
      for (const t of [1, 3, 5, 7]) s += `<path d="M${X(t)} ${H - 22}l-5 9h10z" fill="${INK}"/>`;
      $(".pic").innerHTML = s + text(X(1) + 10, H - 12, "툭 치는 순간", { size: 13 }) + text(W - 15, H - 8, "0~9초", { size: 13, anchor: "end" }) + "</svg>";
      out("period", D.period + " ms"); out("stall", D.stall + " ms");
      $(".say").innerHTML = r.fell === null ? `<span style="color:${GREEN}">넘어지지 않았습니다.</span> 가장 크게 기운 각도는 ${r.max.toFixed(1)}°입니다.` : `<span style="color:${RED}">${r.fell.toFixed(1)}초에 넘어졌습니다.</span> 평균으로는 빨라도 한 번 늦으면 넘어질 수 있습니다.`;
    }
  };

  function draw() {
    root.querySelectorAll("[data-t]").forEach(b => b.setAttribute("aria-selected", b.dataset.t === S.tab));
    body.innerHTML = VIEWS[S.tab]();
    if (S.tab === "gap") { $("[data-k=rel]").value = S.gap.rel; $("[data-k=life]").value = S.gap.life; }
    PAINT[S.tab]();
  }
  function graphClick(a) {
    const G = S.graph;
    if (a === "reset") { S.graph = fresh(); return; }
    if (a === "master") {
      act(G[1], "master");
      G.said = G[1].master ? "ROS 1의 roscore를 다시 켰습니다. 하지만 전에 켜 둔 노드는 새 roscore에 등록되어 있지 않습니다. " + (G[1].on.view ? "그래서 화면 노드는 여전히 라이다를 찾지 못합니다." : "화면 노드를 켜 보세요.") : "ROS 1의 roscore를 껐습니다. 이미 이어진 통신은 그대로입니다." + (G[1].on.view ? "" : " 이제 화면 노드를 켜 보세요.");
      return;
    }
    act(G[1], a); if (!G[1].on[a] && !G[2].on[a]) G[1].on[a] = -1; // 마스터가 꺼진 ROS 1: 켰지만 등록하지 못한 상태
    act(G[2], a);
    if (!G[2].on[a]) G[1].on[a] = 0;
    const name = NODES[a];
    if (!G[2].on[a]) { G.said = `${name} 노드를 껐습니다. ${a === "nav" ? "두 로봇 모두 멈춥니다. 관리자가 없어도 꼭 필요한 노드가 죽으면 로봇은 멈춥니다." : "로봇은 그대로 움직입니다."}`; return; }
    const need = WANT.filter(l => l.includes(a)), ok = need.every(l => G[1].links.some(m => m[0] === l[0] && m[1] === l[1]) || !(G[1].on[l[0]] && G[1].on[l[1]]));
    G.said = ok ? `${name} 노드를 켰습니다. 두 로봇 모두 새 노드를 찾아 연결했습니다.` : `${name} 노드를 켰습니다. ROS 2는 바로 찾았지만, ROS 1은 ${G[1].master ? "먼저 켜 둔 노드가 새 roscore에 없어" : "물어볼 roscore가 없어"} 연결하지 못했습니다.`;
  }
  root.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.t) { S.tab = b.dataset.t; draw(); }
    if (b.dataset.a) { graphClick(b.dataset.a); draw(); $(`[data-a=${b.dataset.a}]`).focus({ preventScroll: true }); }
  });
  root.addEventListener("input", ev => {
    const d = ev.target.dataset;
    if (d.g) { S[d.g][d.k] = +ev.target.value; PAINT[d.g](); }
    if (d.c) { S.code = +ev.target.value; draw(); $("select").focus({ preventScroll: true }); }
  });
  draw();
})();
