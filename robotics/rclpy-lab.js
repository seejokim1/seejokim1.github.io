/* rclpy 노드 연습실: 거북이 몰기, 빌드와 오류, 코드 만들기, 콜백과 시간을 연습한다. 원리를 단순하게 만든 모형이며 실제 컴퓨터는 바꾸지 않는다.
   사용법: <div id="rclpy-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 ---------- */

  // turtlesim: 한 변 11.09 m, 가운데에서 출발, 1초 동안 명령이 없으면 선다
  const FIELD = 11.09, LIMIT = 1.0;
  function turtle(v, w, period, T, grow) {
    const dt = 0.016, path = [[FIELD / 2, FIELD / 2]];
    let x = FIELD / 2, y = FIELD / 2, a = 0, next = 0, last = -9, sent = 0, cv = 0, move = 0, wall = false, dist = 0;
    for (let i = 0; i < Math.round(T / dt); i++) {
      const t = i * dt;
      if (t >= next - 1e-9) { cv = v + grow * sent; sent++; last = t; next += period; }
      const on = t - last <= LIMIT;
      if (on) {
        a += w * dt; x += Math.cos(a) * cv * dt; y += Math.sin(a) * cv * dt; move += dt; dist += Math.abs(cv) * dt;
        const X = Math.min(Math.max(x, 0), FIELD), Y = Math.min(Math.max(y, 0), FIELD);
        if (X !== x || Y !== y) wall = true;
        x = X; y = Y;
      }
      if (i % 3 === 0) path.push([x, y]);
    }
    return { path, a, sent, wall, dist, moving: move / T, radius: w ? Math.abs(v / w) : Infinity };
  }

  // 스레드가 하나일 때와 둘일 때의 콜백. 제어 타이머(2 ms 걸림)와 100 ms마다 오는 영상(work ms 걸림). 시간은 ms
  function executor(period, work, threads, T) {
    const CTRL = 2, CAM = 100, ctrl = [], cam = [];
    if (threads === 2) {
      for (let t = 0; t < T; t += period) ctrl.push([t, t + CTRL]);
      let free = 0;
      for (let m = 0; m < T; m += CAM) { if (m >= free) { cam.push([m, m + work]); free = m + work; } else { const n = Math.ceil(free / CAM) * CAM; if (n > m) m = n - CAM; } }
    } else {
      let now = 0, tick = 0, img = 0;
      while (now < T) {
        if (tick <= now) { ctrl.push([now, now + CTRL]); now += CTRL; tick = Math.max(tick + period, Math.ceil(now / period - 1e-9) * period); if (tick < now) tick = now; }
        else if (img <= now) { cam.push([now, now + work]); now += work; img = Math.max(img + CAM, Math.floor(now / CAM) * CAM); }
        else now = Math.min(tick, img);
      }
    }
    let gap = 0;
    for (let i = 1; i < ctrl.length; i++) gap = Math.max(gap, ctrl[i][0] - ctrl[i - 1][0]);
    return { ctrl, cam, gap, want: Math.ceil(T / period), rate: ctrl.length / (T / 1000) };
  }

  // 새 노드의 파일 만들기
  const KINDS = {
    text_pub: ["글자 보내기 (publisher)", "std_msgs", "String", "chatter"],
    twist_pub: ["속도 보내기 (publisher)", "geometry_msgs", "Twist", "turtle1/cmd_vel"],
    text_sub: ["글자 받기 (subscriber)", "std_msgs", "String", "chatter"],
    scan_sub: ["라이다 받기 (subscriber)", "sensor_msgs", "LaserScan", "scan"]
  };
  const NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
  const camel = s => s.split("_").map(p => p[0].toUpperCase() + p.slice(1)).join("");
  function generate(pkg, node, kind) {
    const [, dep, type, topic] = KINDS[kind], cls = camel(node), sub = kind.endsWith("sub");
    const setup = {
      text_pub: `        self.publisher = self.create_publisher(String, '${topic}', 10)\n        self.timer = self.create_timer(1.0, self.on_timer)\n        self.count = 0\n\n    def on_timer(self):\n        message = String()\n        message.data = f'Hello: {self.count}'\n        self.publisher.publish(message)\n        self.get_logger().info(message.data)\n        self.count += 1\n`,
      twist_pub: `        self.publisher = self.create_publisher(Twist, '${topic}', 10)\n        self.timer = self.create_timer(0.5, self.on_timer)\n\n    def on_timer(self):\n        message = Twist()\n        message.linear.x = 2.0\n        message.angular.z = 1.0\n        self.publisher.publish(message)\n`,
      text_sub: `        self.subscription = self.create_subscription(\n            String, '${topic}', self.on_message, 10)\n\n    def on_message(self, message):\n        self.get_logger().info(message.data)\n`,
      scan_sub: `        self.subscription = self.create_subscription(\n            LaserScan, '${topic}', self.on_message, qos_profile_sensor_data)\n\n    def on_message(self, message):\n        good = [r for r in message.ranges\n                if message.range_min <= r <= message.range_max]\n        if good:\n            self.get_logger().info(f'closest: {min(good):.2f} m')\n`
    }[kind];
    const code = `import rclpy\nfrom rclpy.executors import ExternalShutdownException\nfrom rclpy.node import Node\n${kind === "scan_sub" ? "from rclpy.qos import qos_profile_sensor_data\n" : ""}from ${dep}.msg import ${type}\n\n\nclass ${cls}(Node):\n    def __init__(self):\n        super().__init__('${node}')\n${setup}\n\ndef main(args=None):\n    rclpy.init(args=args)\n    node = ${cls}()\n    try:\n        rclpy.spin(node)\n    except (KeyboardInterrupt, ExternalShutdownException):\n        pass\n    finally:\n        node.destroy_node()\n        rclpy.try_shutdown()\n\n\nif __name__ == '__main__':\n    main()\n`;
    return {
      sub,
      create: `source /opt/ros/jazzy/setup.bash\nmkdir -p ~/ros2_ws/src\ncd ~/ros2_ws/src\nros2 pkg create ${pkg} --build-type ament_python --license Apache-2.0 --dependencies rclpy ${dep}`,
      code,
      entry: `    entry_points={\n        'console_scripts': [\n            '${node} = ${pkg}.${node}:main',\n        ],\n    },`,
      run: `cd ~/ros2_ws\nsource /opt/ros/jazzy/setup.bash\ncolcon build --packages-select ${pkg} --symlink-install\n\n# 여기서 새 터미널을 엽니다\nsource /opt/ros/jazzy/setup.bash\nsource ~/ros2_ws/install/setup.bash\nros2 run ${pkg} ${node}`
    };
  }

  // 빌드 연습의 상태
  const freshWs = () => ({ ros: false, ov: false, conda: false, reg: false, src: 1, built: null, met: {}, log: [["", "새 터미널입니다. 패키지 my_robot의 코드 my_node.py는 이미 있습니다."]], say: "아무 단추나 눌러 보세요. 다섯 가지 오류를 모두 만나는 것이 목표입니다." });
  function ws(S, cmd) {
    const out = (c, s) => S.log.push([c, s]), err = (n, s, say) => { S.met[n] = 1; out("e", s); S.say = say; };
    S.say = "";
    if (cmd === "new") { S.ros = S.ov = false; S.log = [["", "새 터미널을 열었습니다."]]; S.say = "새 터미널은 아무것도 모릅니다. 소싱부터 다시 합니다."; }
    if (cmd === "ros") { out("c", "$ source /opt/ros/jazzy/setup.bash"); S.ros = true; S.say = "언더레이(시스템의 ROS 2)를 불러왔습니다."; }
    if (cmd === "ov") {
      out("c", "$ source ~/ros2_ws/install/setup.bash");
      if (!S.built) { out("e", "No such file or directory"); S.say = "아직 빌드하지 않아 install 폴더가 없습니다."; }
      else { S.ros = S.ov = true; S.say = "오버레이(내 작업 공간)를 불러왔습니다."; }
    }
    if (cmd === "conda") { S.conda = !S.conda; out("c", S.conda ? "$ conda activate base" : "$ conda deactivate"); S.say = S.conda ? "프롬프트 앞에 (base)가 붙은 상태입니다." : "시스템 파이썬으로 돌아왔습니다."; }
    if (cmd === "reg") { S.reg = true; out("g", "setup.py의 console_scripts에 my_node를 적었습니다."); S.say = "적기만 했습니다. 다시 빌드해야 실행 파일이 만들어집니다."; }
    if (cmd === "edit") { S.src++; out("g", `my_node.py를 고쳤습니다. 이제 보낼 글자: Hello ${S.src}`); }
    if (cmd === "build" || cmd === "link") {
      out("c", "$ colcon build --packages-select my_robot" + (cmd === "link" ? " --symlink-install" : ""));
      if (!S.ros) { S.say = "빌드하기 전에 언더레이부터 소싱합니다."; out("", "(빌드하지 않았습니다)"); return S; }
      S.built = { link: cmd === "link", reg: S.reg, ver: S.src };
      out("g", "Summary: 1 package finished"); S.say = S.ov ? "" : "빌드했습니다. 이제 오버레이를 소싱해야 이 패키지를 찾습니다.";
    }
    if (cmd === "run") {
      out("c", "$ ros2 run my_robot my_node");
      if (!S.ros) err(1, "ros2: command not found", "언더레이를 소싱하지 않았습니다.");
      else if (!S.ov) err(3, "Package 'my_robot' not found", S.built ? "빌드는 했지만 오버레이를 소싱하지 않았습니다." : "아직 빌드하지 않았습니다.");
      else if (!S.built.reg) err(4, "No executable found", S.reg ? "setup.py를 고친 뒤 다시 빌드하지 않았습니다." : "setup.py의 console_scripts에 실행 이름이 없습니다.");
      else if (S.conda) err(2, "ModuleNotFoundError: No module named 'rclpy'", "conda의 파이썬이 앞에 있습니다. conda를 끕니다.");
      else {
        const v = S.built.link ? S.src : S.built.ver;
        out("g", `[INFO] [my_node]: Hello ${v}`);
        if (v !== S.src) { S.met[5] = 1; S.say = `코드에는 'Hello ${S.src}'라고 적었는데 옛 글자(Hello ${v})가 나왔습니다. install 폴더의 복사본이 실행되었기 때문입니다. --symlink-install로 다시 빌드해 보세요.`; }
        else S.say = "성공입니다.";
      }
    }
    return S;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { turtle, executor, generate, freshWs, ws, KINDS };
    return;
  }

  /* ---------- 화면 ---------- */

  const BLUE = "#1865F2", RED = "#c2410c", GREEN = "#15803d", INK = "#444";
  const TABS = { turtle: "거북이 몰기", ws: "빌드와 오류", gen: "코드 만들기", exec: "콜백과 시간" };
  const MET = { 1: "① command not found", 2: "② rclpy 없음", 3: "③ Package not found", 4: "④ No executable found", 5: "⑤ 고친 코드가 안 나옴" };
  const CSS = `
#rclpy-lab{font-size:15px;line-height:1.6;color:#333}
#rclpy-lab *{box-sizing:border-box}
#rclpy-lab .row{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin:10px 0}
#rclpy-lab label{display:flex;align-items:center;gap:8px}
#rclpy-lab .wide{flex:1 1 260px}
#rclpy-lab input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
#rclpy-lab select,#rclpy-lab input[type=text]{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%;min-width:0}
#rclpy-lab output{font-weight:bold;min-width:4.6em;text-align:right}
#rclpy-lab button{font:inherit;padding:7px 14px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#rclpy-lab button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
#rclpy-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#rclpy-lab svg{display:block;width:100%;height:auto}
#rclpy-lab .field{max-width:440px;margin:0 auto}
#rclpy-lab .shell{background:#1e1e1e;color:#eee;border-radius:8px;padding:12px;margin:10px 0;font:13px/1.6 Consolas,Menlo,monospace;height:220px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}
#rclpy-lab .shell .c{color:#8ab4f8}#rclpy-lab .shell .e{color:#ffab91}#rclpy-lab .shell .g{color:#a5d6a7}
#rclpy-lab .chip{display:inline-block;padding:3px 10px;border-radius:12px;background:#eee;color:#666;font-size:13px}
#rclpy-lab .chip.on{background:#dcfce7;color:${GREEN};font-weight:bold}
#rclpy-lab .note{margin:8px 0;color:#555;font-size:14px}
#rclpy-lab .say{margin:10px 0;font-weight:bold}
#rclpy-lab .file{margin:12px 0}
#rclpy-lab .file>div{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#dbe5f7;border-radius:6px 6px 0 0;padding:6px 10px;font-weight:bold}
#rclpy-lab .file button{padding:2px 12px;white-space:nowrap}
#rclpy-lab pre{background:#eef2fb;border-radius:0 0 6px 6px;padding:10px 12px;margin:0;font:13px/1.6 Consolas,Menlo,monospace;overflow-x:auto;white-space:pre}`;

  const root = document.getElementById("rclpy-lab");
  if (!root) return;
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 15}" fill="${o.fill || INK}" text-anchor="${o.anchor || "start"}"${o.bold ? ' font-weight="bold"' : ""}>${esc(s)}</text>`;
  const S = { tab: "turtle", turtle: { v: 2, w: 1, p: 0.5, T: 10, grow: 0 }, ws: freshWs(), gen: { pkg: "my_robot", node: "my_node", kind: "twist_pub" }, exec: { period: 20, work: 60, threads: 1 } };
  const slide = (g, k, name, min, max, step) => `<label class="wide">${name} <input type="range" min="${min}" max="${max}" step="${step}" value="${S[g][k]}" data-g="${g}" data-k="${k}"><output data-o="${k}"></output></label>`;

  root.innerHTML = `<style>${CSS}</style><div class="row" role="tablist" aria-label="연습 고르기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div><div class="body" role="tabpanel"></div>`;
  const body = root.querySelector(".body"), $ = s => body.querySelector(s), out = (k, s) => { $(`[data-o=${k}]`).textContent = s; };

  const VIEWS = {
    turtle: () => `<div class="row"><button type="button" data-p="2,1,0.5,0">영상의 값</button><button type="button" data-p="2,1,2,0">2초마다 보내기</button><button type="button" data-p="0.5,1.5,0.5,0.1">진짜 나선</button></div>
<div class="row">${slide("turtle", "v", "linear.x", -3, 3, 0.1)}${slide("turtle", "w", "angular.z", -3, 3, 0.1)}</div>
<div class="row">${slide("turtle", "p", "보내는 주기", 0.1, 3, 0.1)}${slide("turtle", "T", "지난 시간", 1, 30, 1)}</div>
<div class="row">${slide("turtle", "grow", "보낼 때마다 linear.x에 더하기", 0, 0.3, 0.05)}</div>
<div class="field"></div><p class="say" aria-live="polite"></p><p class="note">터틀심처럼 한 변이 약 11 m인 네모의 가운데에서 오른쪽을 보고 출발합니다. 명령이 1초 넘게 오지 않으면 거북이는 섭니다.</p>`,
    ws: () => {
      const W = S.ws;
      return `<div class="row"><button type="button" data-w="new">새 터미널</button><button type="button" data-w="ros">언더레이 소싱</button><button type="button" data-w="ov">오버레이 소싱</button><button type="button" data-w="build">그냥 빌드</button><button type="button" data-w="link">--symlink-install로 빌드</button></div>
<div class="row"><button type="button" data-w="reg">setup.py에 등록${W.reg ? " ✓" : ""}</button><button type="button" data-w="edit">코드 고치기</button><button type="button" data-w="conda">conda ${W.conda ? "끄기" : "켜기"}</button><button type="button" data-w="run"><b>ros2 run</b></button><button type="button" data-w="reset">처음부터</button></div>
<div class="shell" role="log" aria-label="연습용 터미널" tabindex="0">${W.log.map(([k, s]) => `<span class="${k}">${esc(s)}</span>`).join("\n")}</div>
<p class="say" aria-live="polite">${esc(W.say)}</p><div class="row" style="gap:6px">${Object.entries(MET).map(([k, v]) => `<span class="chip${W.met[k] ? " on" : ""}">${v}${W.met[k] ? " ✓" : ""}</span>`).join("")}</div>
<p class="note">나오는 글은 실제 화면을 짧게 줄인 것입니다. ⑥(토픽은 보이는데 메시지가 안 옴)은 QoS와 도메인 번호의 문제라 여기에는 없습니다.</p>`;
    },
    gen: () => `<div class="row"><label>패키지 이름 <input type="text" data-n="pkg" value="${esc(S.gen.pkg)}" size="14" maxlength="30" spellcheck="false" autocapitalize="none"></label><label>노드 이름 <input type="text" data-n="node" value="${esc(S.gen.node)}" size="14" maxlength="30" spellcheck="false" autocapitalize="none"></label><label>하는 일 <select data-n="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}"${k === S.gen.kind ? " selected" : ""}>${v[0]}</option>`).join("")}</select></label></div><p class="say" aria-live="polite"></p><div class="files"></div>`,
    exec: () => `<div class="row">${slide("exec", "period", "제어 타이머의 주기", 10, 100, 10)}${slide("exec", "work", "영상 한 장을 처리하는 시간", 5, 200, 5)}</div>
<div class="row"><label>실행 방식 <select data-g="exec" data-k="threads"><option value="1">스레드 하나 (rclpy.spin)</option><option value="2">스레드 둘 (MultiThreadedExecutor)</option></select></label></div>
<div class="pic"></div><p class="say" aria-live="polite"></p>
<p class="note">영상은 100 ms마다 한 장씩 오고, 제어 콜백은 2 ms 걸린다고 봅니다. 처리하는 동안 온 영상은 가장 새로운 것 하나만 남깁니다. 스레드가 둘일 때는 두 콜백을 서로 다른 콜백 그룹에 넣었다고 본 이상적인 모형입니다.</p>`
  };

  const PAINT = {
    ws() { const e = $(".shell"); e.scrollTop = e.scrollHeight; },
    turtle() {
      const D = S.turtle, r = turtle(D.v, D.w, D.p, D.T, D.grow), k = 40, W = FIELD * k, X = x => x * k, Y = y => W - y * k, end = r.path[r.path.length - 1];
      let s = `<svg viewBox="0 0 ${W} ${W}" role="img" aria-label="거북이가 지나간 길"><rect width="${W}" height="${W}" fill="#4556ff"/><polyline fill="none" stroke="#b3b8ff" stroke-width="3" points="${r.path.map(p => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" ")}"/>`;
      s += `<g transform="translate(${X(end[0])} ${Y(end[1])}) rotate(${-r.a * 180 / Math.PI})"><ellipse cx="11" cy="-9" rx="5" ry="3.5" fill="#86c06c"/><ellipse cx="11" cy="9" rx="5" ry="3.5" fill="#86c06c"/><ellipse cx="-10" cy="-9" rx="5" ry="3.5" fill="#86c06c"/><ellipse cx="-10" cy="9" rx="5" ry="3.5" fill="#86c06c"/><circle cx="18" r="6" fill="#86c06c"/><ellipse rx="15" ry="11" fill="#3d7a3a" stroke="#fff" stroke-width="1.5"/></g></svg>`;
      $(".field").innerHTML = s;
      out("v", D.v.toFixed(1)); out("w", D.w.toFixed(1)); out("p", D.p.toFixed(1) + "초"); out("T", D.T + "초"); out("grow", D.grow.toFixed(2));
      const shape = D.grow ? "속도가 커지면서 반지름도 커져 나선이 됩니다." : !D.w ? (D.v ? "똑바로 갑니다." : "움직이지 않습니다.") : !D.v ? "제자리에서 돕니다." : `반지름 ${r.radius.toFixed(2)} m의 원을 돕니다.`;
      $(".say").innerHTML = `${shape} ${D.T}초 동안 ${r.sent}번 보냈습니다.` + (D.p > LIMIT ? ` <span style="color:${RED}">명령이 1초 넘게 끊겨 가다 서기를 되풀이합니다(움직인 시간 ${(r.moving * 100).toFixed(0)} %).</span>` : "") + (r.wall ? ` <span style="color:${RED}">벽에 부딪혔습니다.</span>` : "");
    },
    gen() {
      const D = S.gen, bad = [["패키지 이름", D.pkg], ["노드 이름", D.node]].find(v => !NAME.test(v[1]));
      if (bad) { $(".say").innerHTML = `<span style="color:${RED}">${bad[0]}에는 영어 소문자, 숫자, 밑줄(_)만 쓰고 소문자로 시작합니다.</span>`; $(".files").innerHTML = ""; return; }
      if (D.pkg === D.node) { $(".say").innerHTML = `<span style="color:${RED}">패키지와 노드의 이름을 다르게 하세요. 어느 쪽인지 헷갈립니다.</span>`; $(".files").innerHTML = ""; return; }
      const g = generate(D.pkg, D.node, D.kind);
      $(".say").textContent = `세 곳의 이름이 맞아야 합니다: 파일 ${D.node}.py, setup.py의 등록 줄, ros2 run 명령.`;
      $(".files").innerHTML = [["1. 패키지 만들기 (터미널)", g.create], [`2. ~/ros2_ws/src/${D.pkg}/${D.pkg}/${D.node}.py`, g.code], ["3. setup.py의 entry_points를 이렇게", g.entry], ["4. 빌드하고 실행 (터미널)", g.run]].map(([t, c]) => `<div class="file"><div><span style="overflow-wrap:anywhere;min-width:0">${esc(t)}</span><button type="button" data-copy="1">복사</button></div><pre tabindex="0">${esc(c)}</pre></div>`).join("");
    },
    exec() {
      const D = S.exec, T = 400, r = executor(D.period, D.work, D.threads, T), long = executor(D.period, D.work, D.threads, 10000), W = 720, X = t => 60 + Math.min(t, T) / T * (W - 75);
      const y1 = 45, y2 = 105;
      let s = `<svg viewBox="0 0 ${W} 165" role="img" aria-label="콜백이 실행된 시간">` + text(4, y1 + 5, "제어", { bold: 1 }) + text(4, y2 + 5, "영상", { bold: 1 });
      for (let t = 0; t <= T; t += D.period) s += `<line x1="${X(t)}" y1="${y1 - 24}" x2="${X(t)}" y2="${y1 + 18}" stroke="#bbb" stroke-dasharray="3 3"/>`;
      s += `<line x1="60" y1="${y1 + 18}" x2="${W - 15}" y2="${y1 + 18}" stroke="#aaa"/><line x1="60" y1="${y2 + 18}" x2="${W - 15}" y2="${y2 + 18}" stroke="#aaa"/>`;
      for (const c of r.cam) if (c[0] < T) s += `<rect x="${X(c[0])}" y="${y2 - 14}" width="${Math.max(2, X(c[1]) - X(c[0]))}" height="32" fill="#f3b58d"/>`;
      for (const c of r.ctrl) if (c[0] < T) s += `<rect x="${X(c[0])}" y="${y1 - 14}" width="4" height="32" fill="${BLUE}"/>`;
      for (let t = 0; t <= T; t += 100) s += text(X(t), 148, t + " ms", { anchor: t === T ? "end" : "middle", size: 13 });
      $(".pic").innerHTML = s + "</svg>";
      out("period", D.period + " ms"); out("work", D.work + " ms");
      const late = long.gap > D.period * 1.5;
      $(".say").innerHTML = `제어는 1초에 ${(1000 / D.period).toFixed(0)}번 하려고 했고 실제로는 ${long.rate.toFixed(0)}번 했습니다. 제어와 제어 사이가 가장 길 때는 <span style="color:${late ? RED : GREEN}">${long.gap.toFixed(0)} ms</span>입니다.${late ? " 영상을 처리하는 동안 제어가 기다렸습니다." : ""}`;
    }
  };

  function draw() {
    root.querySelectorAll("[data-t]").forEach(b => b.setAttribute("aria-selected", b.dataset.t === S.tab));
    body.innerHTML = VIEWS[S.tab]();
    if (S.tab === "exec") $("[data-k=threads]").value = S.exec.threads;
    PAINT[S.tab]();
  }
  function copy(btn) {
    const pre = btn.closest(".file").querySelector("pre"), done = ok => { btn.textContent = ok ? "복사됨" : "직접 고르세요"; setTimeout(() => { btn.textContent = "복사"; }, 1500); };
    const old = () => { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); let ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* 선택만 해 둔다 */ } done(ok); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(pre.textContent).then(() => done(true), old); else old();
  }
  root.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.t) { S.tab = d.t; draw(); }
    if (d.p) { const [v, w, p, grow] = d.p.split(",").map(Number); Object.assign(S.turtle, { v, w, p, grow }); draw(); $(`[data-p="${d.p}"]`).focus({ preventScroll: true }); }
    if (d.w) { if (d.w === "reset") S.ws = freshWs(); else ws(S.ws, d.w); draw(); $(`[data-w=${d.w}]`).focus({ preventScroll: true }); }
    if (d.copy) copy(b);
  });
  root.addEventListener("input", ev => {
    const d = ev.target.dataset;
    if (d.g) { S[d.g][d.k] = +ev.target.value; PAINT[d.g](); }
    if (d.n) { S.gen[d.n] = ev.target.value.trim(); PAINT.gen(); }
  });
  draw();
})();
