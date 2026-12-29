/* ROS 2 설치 연습실: 설치 순서, 터미널 두 개, 메시지 배달(QoS), 오류 찾기를 연습한다. 실제 컴퓨터는 바꾸지 않는다.
   사용법: <div id="ros2-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 ---------- */

  const BASE = 20, RETRY = 100, PERIOD = 100, COUNT = 20, JOIN = 6; // ms, ms, ms, 개, 받는 쪽이 켜지는 메시지 번호
  // 같은 설정이면 늘 같은 결과가 나오게 하는 난수 (mulberry32)
  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // 받는 쪽의 요구가 보내는 쪽의 약속보다 엄격하면 연결되지 않는다
  function compatible(q) {
    const why = [];
    if (q.pubRel === "best" && q.subRel === "reliable") why.push("신뢰성: 받는 쪽은 '꼭 전달'을 요구하는데, 보내는 쪽은 '최선만'을 약속합니다.");
    if (q.pubDur === "volatile" && q.subDur === "local") why.push("보관: 받는 쪽은 지난 메시지까지 요구하는데, 보내는 쪽은 보관하지 않습니다.");
    return why;
  }
  // 메시지마다 {n, sent, arrive|null, state}. 재전송은 RETRY마다, 받은 메시지는 번호 순서대로 넘겨준다
  function deliver(q) {
    const why = compatible(q), rnd = random(7), keep = q.pubDur === "local" && q.subDur === "local", sure = q.pubRel === "reliable" && q.subRel === "reliable";
    const joinTime = (JOIN - 1) * PERIOD - PERIOD / 2, list = [];
    let last = 0;
    for (let n = 1; n <= COUNT; n++) {
      const sent = (n - 1) * PERIOD, early = n < JOIN, dice = [];
      for (let k = 0; k < 40; k++) dice.push(rnd());
      if (why.length) { list.push({ n, sent, arrive: null, state: "none" }); continue; }
      if (early && !keep) { list.push({ n, sent, arrive: null, state: "early" }); continue; }
      let tries = dice.findIndex(v => v >= q.loss / 100);
      if (tries < 0) tries = 39;
      if (!sure && tries > 0) { list.push({ n, sent, arrive: null, state: "lost" }); continue; }
      const arrive = Math.max((early ? joinTime : sent) + BASE + tries * RETRY, last);
      last = arrive;
      list.push({ n, sent, arrive, state: early ? "kept" : tries ? "retry" : "ok" });
    }
    const got = list.filter(m => m.arrive !== null), live = got.filter(m => m.state !== "kept");
    return { why, list, got: got.length, lost: list.filter(m => m.state === "lost").length, joinTime,
      mean: live.length ? live.reduce((s, m) => s + m.arrive - m.sent, 0) / live.length : null,
      worst: live.length ? Math.max(...live.map(m => m.arrive - m.sent)) : null };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { deliver, compatible };
    return;
  }

  /* ---------- 자료 ---------- */

  const STEPS = {
    locale: ["언어 확인", "locale"],
    universe: ["① 저장소 준비", "sudo add-apt-repository universe"],
    repo: ["② ROS 2 저장소 등록", "sudo dpkg -i /tmp/ros2-apt-source.deb"],
    update: ["③ 목록 새로 받기", "sudo apt update"],
    upgrade: ["④ 최신으로 올리기", "sudo apt upgrade"],
    desktop: ["⑤ ROS 2 설치", "sudo apt install ros-jazzy-desktop"],
    source: ["⑥ 환경 불러오기", "source /opt/ros/jazzy/setup.bash"],
    talker: ["확인: talker 실행", "ros2 run demo_nodes_cpp talker"]
  };
  const CODENAME = { "22.04": "jammy", "24.04": "noble", "26.04": "resolute" };

  const ERRORS = [
    ["ros2: command not found", "이 터미널에서 ROS 2 환경을 불러오지 않았습니다. 설치가 안 된 것이 아닐 때가 많습니다.", "source /opt/ros/jazzy/setup.bash", "\"No such file or directory\"가 나오면 그때는 정말 설치가 안 된 것입니다. 설치 단계로 돌아갑니다."],
    ["E: Unable to locate package ros-jazzy-desktop", "저장소를 등록하지 않았거나, 등록한 뒤 목록을 새로 받지 않았거나, Ubuntu가 24.04가 아닙니다.", "lsb_release -a\nls /etc/apt/sources.list.d/\nsudo apt update", "24.04인데 목록에 ros2로 시작하는 파일이 없으면 저장소 등록부터 다시 합니다."],
    ["curl: (22) ... 404 또는 dpkg-deb: error: ... is not a Debian format archive", "내려받은 파일이 설치 파일이 아닙니다. 버전 번호가 비어 있는 채로 주소를 만들었을 때 자주 생깁니다.", "echo $ROS_APT_SOURCE_VERSION", "빈 줄이나 latest가 나오면 export 줄부터 같은 터미널에서 다시 실행합니다."],
    ["E: Could not get lock /var/lib/dpkg/lock-frontend", "다른 설치나 자동 업데이트가 진행 중입니다.", "ps aux | grep -E 'apt|dpkg'", "몇 분 기다렸다가 다시 합니다. 잠금 파일을 지우지 마세요. 설치 상태가 망가질 수 있습니다."],
    ["E: Conflicting values set for option Signed-By", "같은 ROS 2 저장소가 두 번 등록되어 있습니다. 예전 안내대로 한 번, 새 방법으로 또 한 번 등록했을 때 생깁니다.", "ls /etc/apt/sources.list.d/\nsudo rm /etc/apt/sources.list.d/ros2.list\nsudo apt update", "ros2.list가 목록에 있을 때만 지웁니다. 새 방법이 만든 파일(ros2.sources)은 남깁니다."],
    ["The following packages have unmet dependencies", "Ubuntu의 기본 패키지가 최신이 아니거나 업데이트 저장소가 빠져 있습니다.", "grep Suites /etc/apt/sources.list.d/ubuntu.sources\nsudo apt update\nsudo apt full-upgrade", "첫 줄의 결과에 noble-updates와 noble-backports가 있어야 합니다."],
    ["listener에 아무것도 나오지 않음", "두 터미널의 도메인 번호가 다르거나, 방화벽이나 네트워크가 멀티캐스트를 막고 있습니다.", "echo $ROS_DOMAIN_ID\nros2 multicast receive", "도메인 번호는 두 터미널에서 모두 확인합니다. 둘째 줄을 켜 둔 채 다른 터미널에서 ros2 multicast send를 실행해 메시지가 오는지 봅니다."],
    ["rviz2: Unable to create the rendering window", "Ubuntu의 화면 방식(Wayland)과 RViz2가 맞지 않습니다.", "QT_QPA_PLATFORM=xcb rviz2", "가상머신에서는 LIBGL_ALWAYS_SOFTWARE=1 도 앞에 붙여 봅니다."],
    ["ModuleNotFoundError: No module named 'rclpy'", "환경을 불러오지 않았거나, conda의 파이썬이 먼저 실행되고 있습니다.", "which python3\nconda deactivate\nsource /opt/ros/jazzy/setup.bash", "첫 줄의 결과가 /usr/bin/python3 이어야 합니다. conda를 쓰지 않으면 둘째 줄은 건너뜁니다."]
  ];

  /* ---------- 화면 ---------- */

  const BLUE = "#1865F2", RED = "#c2410c", GREEN = "#15803d", INK = "#444";
  const TABS = { install: "설치 순서", term: "터미널 두 개", qos: "메시지 배달", err: "오류 찾기" };
  const CSS = `
#ros2-lab{font-size:15px;line-height:1.6;color:#333}
#ros2-lab *{box-sizing:border-box}
#ros2-lab .row{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:10px 0}
#ros2-lab label{display:flex;align-items:center;gap:8px}
#ros2-lab .wide{flex:1 1 240px}
#ros2-lab input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
#ros2-lab select{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#ros2-lab .full{width:100%}
#ros2-lab output{font-weight:bold;min-width:3em}
#ros2-lab button{font:inherit;padding:7px 14px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#ros2-lab button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
#ros2-lab button:disabled{border-color:#bbb;color:#777;cursor:default}
#ros2-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#ros2-lab svg{display:block;width:100%;height:auto}
#ros2-lab .scroll{overflow-x:auto}
#ros2-lab .scroll svg{min-width:560px}
#ros2-lab .shell{background:#1e1e1e;color:#eee;border-radius:8px;padding:12px;margin:10px 0;font:13px/1.6 Consolas,Menlo,monospace;height:230px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}
#ros2-lab .shell .c{color:#8ab4f8}#ros2-lab .shell .e{color:#ffab91}#ros2-lab .shell .g{color:#a5d6a7}
#ros2-lab .two{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
#ros2-lab .box{border:1px solid #d5d9e2;border-radius:8px;padding:10px;min-width:0}
#ros2-lab .box .shell{height:190px;margin:8px 0 0}
#ros2-lab .note{margin:8px 0;color:#555;font-size:14px}
#ros2-lab .say{margin:10px 0;font-weight:bold}
#ros2-lab .code{background:#eef2fb;border-radius:6px;padding:10px 12px;margin:8px 0;font:14px/1.7 Consolas,Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere}`;

  const root = document.getElementById("ros2-lab");
  if (!root) return;
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 15}" fill="${o.fill || INK}" text-anchor="${o.anchor || "start"}"${o.bold ? ' font-weight="bold"' : ""}>${esc(s)}</text>`;
  const opts = (list, now) => list.map(([v, t]) => `<option value="${v}"${v === now ? " selected" : ""}>${t}</option>`).join("");
  const shell = (lines, label) => `<div class="shell" role="log" aria-label="${label}" tabindex="0">${lines.map(([k, s]) => `<span class="${k}">${esc(s)}</span>`).join("\n")}</div>`;

  const freshInstall = os => ({ os, done: {}, listed: false, sourced: false, bashrc: false, log: [["", "빈 Ubuntu " + os + "입니다. 단추를 눌러 설치해 보세요."]], say: "" });
  const freshTerm = () => ({ sourced: false, domain: "0", role: null, count: 0, log: [["", "새 터미널"]] });
  const S = { tab: "install", ins: freshInstall("24.04"), bashrc: false, terms: [freshTerm(), freshTerm()], qos: { pubRel: "reliable", subRel: "reliable", pubDur: "volatile", subDur: "volatile", loss: 20 }, err: 0 };

  root.innerHTML = `<style>${CSS}</style><div class="row" role="tablist" aria-label="연습 고르기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div><div class="body" role="tabpanel"></div>`;
  const body = root.querySelector(".body");

  /* 설치 순서 */
  function runStep(k) {
    const I = S.ins, out = (c, s) => I.log.push([c, s]);
    out("c", "$ " + STEPS[k][1]);
    I.say = "";
    if (k === "locale") { out("", "LANG=ko_KR.UTF-8"); I.say = "UTF-8이 보이므로 그대로 진행하면 됩니다."; I.done.locale = 1; }
    if (k === "universe") { out("g", "universe 저장소를 켰습니다."); I.done.universe = 1; }
    if (k === "repo") { out("g", `ros2-apt-source를 설치했습니다. (${CODENAME[I.os]}용)`); I.done.repo = 1; I.listed = false; I.say = "저장소의 주소만 등록했습니다. 어떤 패키지가 있는지는 아직 모릅니다."; }
    if (k === "update") {
      out("", "받기: Ubuntu " + CODENAME[I.os] + " 목록");
      if (I.done.repo) { out("", "받기: packages.ros.org " + CODENAME[I.os] + " 목록"); I.listed = true; }
      I.done.update = 1;
    }
    if (k === "upgrade") { out("g", "설치된 패키지를 최신으로 올렸습니다."); I.done.upgrade = 1; }
    if (k === "desktop") {
      if (!I.listed || I.os !== "24.04") {
        out("e", "E: Unable to locate package ros-jazzy-desktop");
        I.say = !I.done.repo ? "저장소를 등록하지 않아 패키지를 찾지 못했습니다. ②부터 합니다." : !I.listed ? "저장소를 등록한 뒤 목록을 새로 받지 않았습니다. ③을 한 다음 다시 해 보세요." : `Ubuntu ${I.os}(${CODENAME[I.os]})용 Jazzy 패키지는 없습니다. Jazzy의 짝은 24.04입니다.`;
      } else {
        out("g", "ros-jazzy-desktop을 설치했습니다."); I.done.desktop = 1;
        I.say = I.done.upgrade ? "이제 환경을 불러올 차례입니다." : "설치는 되었지만, 공식 문서는 설치 전에 ④로 시스템을 최신으로 올리라고 권합니다.";
      }
    }
    if (k === "source") {
      if (I.done.desktop) { I.sourced = true; out("", "(아무 말이 없으면 성공입니다)"); I.say = "이 터미널에서만 ROS 2 명령을 쓸 수 있게 되었습니다."; }
      else { out("e", "bash: /opt/ros/jazzy/setup.bash: No such file or directory"); I.say = "아직 ROS 2를 설치하지 않았습니다."; }
    }
    if (k === "talker") {
      if (I.sourced) { ["1", "2", "3"].forEach(n => out("g", `[INFO] [talker]: Publishing: 'Hello World: ${n}'`)); I.say = I.bashrc ? "성공입니다. 이제 새 터미널을 열어도 바로 쓸 수 있습니다." : "성공입니다. '새 터미널 열기'를 누르고 다시 실행하면 어떻게 될까요?"; }
      else { out("e", "ros2: command not found"); I.say = I.done.desktop ? "설치는 되어 있습니다. 이 터미널에서 환경을 불러오지 않았을 뿐입니다(⑥)." : "아직 ROS 2를 설치하지 않았습니다."; }
    }
  }
  function installView() {
    const I = S.ins;
    return `<div class="row"><label>Ubuntu 버전 <select data-i="os">${opts([["22.04", "22.04"], ["24.04", "24.04"], ["26.04", "26.04"]], I.os)}</select></label><button type="button" data-x="reset">처음부터 다시</button></div>
<div class="row">${Object.entries(STEPS).map(([k, v]) => `<button type="button" data-s="${k}">${v[0]}${I.done[k] || (k === "source" && I.sourced) ? " ✓" : ""}</button>`).join("")}</div>
<div class="row"><button type="button" data-x="bashrc"${I.bashrc ? " disabled" : ""}>자동으로 불러오게 등록(.bashrc)${I.bashrc ? " ✓" : ""}</button><button type="button" data-x="new">새 터미널 열기</button></div>
${shell(I.log, "연습용 터미널")}<p class="say" aria-live="polite">${esc(I.say)}</p>
<p class="note">순서를 일부러 바꾸거나 빼먹어 보세요. 나오는 글은 실제 화면을 짧게 줄인 것입니다.</p>`;
  }

  /* 터미널 두 개 */
  function start(i, role) {
    const t = S.terms[i];
    t.log.push(["c", role === "talker" ? "$ ros2 run demo_nodes_cpp talker" : "$ ros2 run demo_nodes_py listener"]);
    if (!t.sourced) { t.log.push(["e", "ros2: command not found"]); return; }
    t.role = role; t.count = 0;
  }
  function second() {
    const talkers = S.terms.filter(t => t.role === "talker");
    for (const t of talkers) {
      t.count++;
      t.log.push(["g", `[INFO] [talker]: Publishing: 'Hello World: ${t.count}'`]);
      for (const r of S.terms) if (r.role === "listener" && r.domain === t.domain) r.log.push(["", `[INFO] [listener]: I heard: [Hello World: ${t.count}]`]);
    }
    return talkers.length;
  }
  function termSay() {
    const [a, b] = S.terms, tk = [a, b].find(t => t.role === "talker"), ls = [a, b].find(t => t.role === "listener");
    if (!a.sourced || !b.sourced) return "환경은 터미널마다 따로 불러와야 합니다.";
    if (!tk && !ls) return "한쪽에서 talker, 다른 쪽에서 listener를 켜 보세요.";
    if (!tk) return "listener만 켜져 있어 기다리는 중입니다. 말하는 쪽을 켜 보세요.";
    if (!ls) return "talker는 듣는 쪽이 없어도 계속 보냅니다. listener를 늦게 켜면 몇 번부터 들릴까요?";
    return tk.domain === ls.domain ? "연결되었습니다. 어느 쪽을 먼저 켜도 서로를 찾습니다." : "도메인 번호가 달라 서로 보이지 않습니다. 오류 메시지도 나오지 않습니다.";
  }
  const termView = () => `<div class="row"><label><input type="checkbox" data-b="1"${S.bashrc ? " checked" : ""}> .bashrc에 등록해 두기(새 터미널부터 적용)</label></div>
<div class="two">${S.terms.map((t, i) => `<div class="box"><strong>터미널 ${i + 1}</strong>
<div class="row"><button type="button" data-k="new" data-n="${i}">새로 열기</button><button type="button" data-k="source" data-n="${i}"${t.sourced ? " disabled" : ""}>source${t.sourced ? " ✓" : ""}</button><label>도메인 <select data-d="${i}"${t.role ? " disabled" : ""}>${opts([["0", "0"], ["5", "5"]], t.domain)}</select></label></div>
<div class="row">${t.role ? `<button type="button" data-k="stop" data-n="${i}">Ctrl+C로 멈추기</button>` : `<button type="button" data-k="talker" data-n="${i}">talker 실행</button><button type="button" data-k="listener" data-n="${i}">listener 실행</button>`}</div>
${shell(t.log, "연습용 터미널 " + (i + 1))}</div>`).join("")}</div>
<div class="row"><button type="button" data-k="tick">1초 지나기</button><button type="button" data-k="tick5">5초 지나기</button></div>
<p class="say" aria-live="polite">${termSay()}</p>`;

  /* 메시지 배달 */
  function qosDraw() {
    const Q = S.qos, r = deliver(Q), W = 760, X = t => 70 + t * 0.29, yA = 60, yB = 190;
    let s = `<svg viewBox="0 0 ${W} 235" role="img" aria-label="보낸 메시지 ${COUNT}개 가운데 ${r.got}개를 받음">`;
    s += `<line x1="60" y1="${yA}" x2="${W - 10}" y2="${yA}" stroke="#888" stroke-width="2"/><line x1="${X(r.joinTime)}" y1="${yB}" x2="${W - 10}" y2="${yB}" stroke="#888" stroke-width="2"/>`;
    s += text(4, yA + 5, "보냄", { bold: 1 }) + text(4, yB + 5, "받음", { bold: 1 });
    s += `<line x1="${X(r.joinTime)}" y1="${yA - 34}" x2="${X(r.joinTime)}" y2="${yB + 12}" stroke="${INK}" stroke-dasharray="5 4"/>` + text(X(r.joinTime) + 5, 22, "여기서 받는 쪽을 켰다", { size: 14 });
    const color = { ok: BLUE, kept: GREEN, retry: "#b45309", lost: RED, early: "#999", none: "#999" };
    for (const m of r.list) {
      const x = X(m.sent), c = color[m.state];
      s += `<circle cx="${x}" cy="${yA}" r="9" fill="${c}"/><text x="${x}" y="${yA + 4}" font-size="11" fill="#fff" text-anchor="middle">${m.n}</text>`;
      if (m.arrive !== null) s += `<line x1="${x}" y1="${yA + 9}" x2="${X(m.arrive)}" y2="${yB - 6}" stroke="${c}" stroke-width="2"/><circle cx="${X(m.arrive)}" cy="${yB}" r="6" fill="${c}"/>`;
      if (m.state === "lost") s += `<path d="M${x - 6} ${yA + 44}l12 12m0 -12l-12 12" stroke="${RED}" stroke-width="3"/><line x1="${x}" y1="${yA + 9}" x2="${x}" y2="${yA + 42}" stroke="${RED}" stroke-dasharray="3 3"/>`;
    }
    s += text(70, 226, "시간 →  (0.1초마다 하나씩 보냄)", { size: 14 }) + "</svg>";
    body.querySelector(".pic").innerHTML = `<div class="scroll">${s}</div>`;
    body.querySelector(".say").innerHTML = r.why.length ? `<span style="color:${RED}">연결되지 않습니다.</span> ${r.why.map(esc).join(" ")}` : `${COUNT}개 가운데 ${r.got}개를 받았습니다. 잃어버린 메시지 ${r.lost}개, 평균 지연 ${r.mean === null ? "-" : r.mean.toFixed(0) + " ms"}, 가장 늦은 것 ${r.worst === null ? "-" : r.worst.toFixed(0) + " ms"}.`;
    body.querySelector("output").textContent = Q.loss + " %";
  }
  function qosView() {
    const Q = S.qos, rel = [["reliable", "꼭 전달 (reliable)"], ["best", "최선만 (best effort)"]], dur = [["volatile", "보관 안 함 (volatile)"], ["local", "보관 (transient local)"]];
    return `<div class="two"><div class="box"><strong>보내는 쪽의 약속</strong><div class="row"><label>신뢰성 <select data-q="pubRel">${opts(rel, Q.pubRel)}</select></label><label>보관 <select data-q="pubDur">${opts(dur, Q.pubDur)}</select></label></div></div>
<div class="box"><strong>받는 쪽의 요구</strong><div class="row"><label>신뢰성 <select data-q="subRel">${opts(rel, Q.subRel)}</select></label><label>보관 <select data-q="subDur">${opts(dur, Q.subDur)}</select></label></div></div></div>
<div class="row"><label class="wide">무선이 나빠 사라지는 비율 <input type="range" min="0" max="60" step="5" data-q="loss" value="${Q.loss}"><output></output></label></div>
<div class="pic"></div><p class="say" aria-live="polite"></p>
<p class="note">파랑: 바로 받음, 주황: 다시 보내 받음, 초록: 보관했다가 받음, 빨강: 사라짐, 회색: 받을 수 없음. 원리를 보려고 단순하게 만든 모형입니다(한 번 가는 데 ${BASE} ms, 다시 보내기까지 ${RETRY} ms).</p>`;
  }

  /* 오류 찾기 */
  function errView() {
    const e = ERRORS[S.err];
    return `<div class="row"><label class="full"><span style="white-space:nowrap">메시지</span> <select class="full" data-e="1">${ERRORS.map((v, i) => `<option value="${i}"${i === S.err ? " selected" : ""}>${esc(v[0])}</option>`).join("")}</select></label></div>
<div class="shell" style="height:auto"><span class="e">${esc(e[0])}</span></div>
<p><strong>원인:</strong> ${esc(e[1])}</p><p><strong>해 볼 명령:</strong></p><div class="code">${esc(e[2])}</div><p><strong>다음:</strong> ${esc(e[3])}</p>`;
  }

  function draw() {
    root.querySelectorAll("[data-t]").forEach(b => b.setAttribute("aria-selected", b.dataset.t === S.tab));
    body.innerHTML = { install: installView, term: termView, qos: qosView, err: errView }[S.tab]();
    if (S.tab === "qos") qosDraw();
    body.querySelectorAll(".shell").forEach(e => { e.scrollTop = e.scrollHeight; });
  }
  root.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b) return;
    const d = b.dataset, I = S.ins, i = +d.n;
    if (d.t) S.tab = d.t;
    if (d.s) runStep(d.s);
    if (d.x === "reset") S.ins = freshInstall(I.os);
    if (d.x === "bashrc") { I.bashrc = true; I.log.push(["c", '$ echo "source /opt/ros/jazzy/setup.bash" >> ~/.bashrc']); I.say = "새로 여는 터미널부터 저절로 불러옵니다."; }
    if (d.x === "new") { I.sourced = I.bashrc && !!I.done.desktop; I.log = [["", "새 터미널을 열었습니다."]]; I.say = I.sourced ? ".bashrc가 환경을 저절로 불러왔습니다." : "새 터미널은 아직 ROS 2를 모릅니다."; }
    if (d.k === "new") { S.terms[i] = freshTerm(); if (S.bashrc) { S.terms[i].sourced = true; S.terms[i].log.push(["", "(.bashrc가 환경을 불러왔습니다)"]); } }
    if (d.k === "source") { S.terms[i].sourced = true; S.terms[i].log.push(["c", "$ source /opt/ros/jazzy/setup.bash"]); }
    if (d.k === "talker" || d.k === "listener") start(i, d.k);
    if (d.k === "stop") { S.terms[i].role = null; S.terms[i].log.push(["", "^C"]); }
    if (d.k === "tick") second();
    if (d.k === "tick5") for (let k = 0; k < 5; k++) second();
    const sel = Object.entries(d).map(([k, v]) => `[data-${k}="${v}"]`).join("");
    draw();
    const again = root.querySelector("button" + sel);
    if (again) again.focus({ preventScroll: true });
  });
  root.addEventListener("input", ev => {
    const d = ev.target.dataset, v = ev.target.value;
    if (d.q) { S.qos[d.q] = d.q === "loss" ? +v : v; qosDraw(); return; }
    if (d.i === "os") S.ins = freshInstall(v);
    else if (d.b) S.bashrc = ev.target.checked;
    else if (d.d) { const t = S.terms[+d.d]; t.domain = v; t.log.push(["c", "$ export ROS_DOMAIN_ID=" + v]); }
    else if (d.e) S.err = +v;
    else return;
    const key = Object.keys(d)[0], val = d[key];
    draw();
    const again = root.querySelector(`[data-${key}="${val}"]`);
    if (again) again.focus({ preventScroll: true });
  });
  draw();
})();
