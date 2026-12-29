/* 가상머신 연습실: 자원 나누기, 스냅샷 연습, 네트워크와 도메인 번호, 센서 데이터 양을 다룬다. 실제 컴퓨터는 바꾸지 않는다.
   사용법: <div id="vm-lab"></div> 를 놓고 이 파일을 불러온다. 외부 라이브러리는 쓰지 않는다. */
(function () {
  "use strict";

  /* ---------- 계산 ---------- */

  // 쓰임새마다 [이름, 최소 메모리, 권장 메모리, 권장 코어, 디스크] (GB). 이 표는 이 강의의 권장값이다
  const USES = {
    basic: ["ROS 2 기초 (터미널, 노드 만들기)", 4, 6, 2, 40],
    rviz: ["RViz2로 보기, 파이썬 개발", 4, 8, 4, 60],
    gazebo: ["Gazebo 시뮬레이션", 6, 8, 4, 60],
    nav: ["SLAM · Nav2 자율주행 실습", 8, 12, 6, 80]
  };
  // 호스트에 남길 메모리를 먼저 떼고 나머지에서 가상머신의 몫을 정한다
  function plan(ram, cores, disk, use) {
    const [, min, good, cpu, size] = USES[use], keep = ram <= 8 ? 4 : ram <= 16 ? 6 : 8;
    const mem = Math.max(2, Math.min(good, ram - keep)), vcpu = Math.max(1, Math.min(cpu, cores > 4 ? cores - 2 : cores > 2 ? cores - 1 : cores));
    const notes = [];
    if (mem < min) notes.push(`메모리가 모자랍니다. 이 실습에는 가상머신에만 ${min} GB가 필요합니다. 메모리를 늘리거나 더 가벼운 실습부터 하세요.`);
    else if (mem < good) notes.push(`할 수는 있지만 넉넉하지 않습니다(권장 ${good} GB). 실습하는 동안 Windows의 브라우저와 다른 프로그램을 닫으세요.`);
    if (vcpu < cpu) notes.push(`코어가 권장(${cpu}개)보다 적어 시뮬레이션이 실제 시간보다 느리게 갈 수 있습니다.`);
    if (disk < size + 20) notes.push(`디스크의 빈자리가 부족합니다. 가상 디스크 ${size} GB와 스냅샷, 여유분까지 ${size + 20} GB 이상을 비우세요.`);
    return { keep, mem, vcpu, size, min, good, level: mem < min || disk < size ? 0 : notes.length ? 1 : 2, notes };
  }
  // DDS 표준 규칙: 7400 + 250 × 도메인 번호 + ...
  const ports = (d, p) => ({ meta: 7400 + 250 * d, user: 7401 + 250 * d, uniMeta: 7410 + 250 * d + 2 * p, uniUser: 7411 + 250 * d + 2 * p });
  // 압축하지 않은 영상과 라이다의 데이터 양 (MB/s, 1 MB = 10⁶바이트)
  const video = (w, h, fps, bytes) => w * h * fps * bytes / 1e6;
  const lidar = (points, hz, bytes) => points * hz * bytes / 1e6;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { USES, plan, ports, video, lidar };
    return;
  }

  /* ---------- 화면 ---------- */

  const BLUE = "#1865F2", RED = "#c2410c", GREEN = "#15803d", INK = "#444";
  const TABS = { plan: "자원 나누기", snap: "스냅샷 연습", net: "네트워크", sensor: "센서 데이터 양" };
  const CSS = `
#vm-lab{font-size:15px;line-height:1.6;color:#333}
#vm-lab *{box-sizing:border-box}
#vm-lab .row{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin:10px 0}
#vm-lab label{display:flex;align-items:center;gap:8px}
#vm-lab .wide{flex:1 1 240px}
#vm-lab input[type=range]{flex:1;min-width:90px;accent-color:${BLUE}}
#vm-lab input[type=number]{width:84px}
#vm-lab select,#vm-lab input[type=number]{font:inherit;padding:6px 8px;border:1px solid #aab;border-radius:6px;background:#fff;max-width:100%}
#vm-lab output{font-weight:bold;min-width:2.6em}
#vm-lab button{font:inherit;padding:7px 14px;border:1px solid ${BLUE};border-radius:6px;background:#fff;color:${BLUE};cursor:pointer}
#vm-lab button[aria-selected=true]{background:${BLUE};color:#fff;font-weight:bold}
#vm-lab :focus-visible{outline:3px solid #f59e0b;outline-offset:1px}
#vm-lab svg{display:block;width:100%;height:auto}
#vm-lab .scroll{overflow-x:auto}
#vm-lab table{border-collapse:collapse;width:100%;margin:12px 0;font-size:14px}
#vm-lab th,#vm-lab td{border:1px solid #d5d9e2;padding:5px 7px;text-align:right;font-variant-numeric:tabular-nums}
#vm-lab th{background:#eef2fb;text-align:center}
#vm-lab .note{margin:8px 0;color:#555;font-size:14px}
#vm-lab .eq{margin:8px 0;font-size:16px;font-weight:bold}
#vm-lab .f{display:block;margin:4px 0;padding:6px 10px;background:#f4f6f9;border-radius:6px;overflow-wrap:anywhere}
#vm-lab .bar{display:flex;height:34px;border-radius:6px;overflow:hidden;margin:4px 0 12px;font-size:13px;font-weight:bold}
#vm-lab .bar span{display:flex;align-items:center;justify-content:center;white-space:nowrap;overflow:hidden;color:#fff}
#vm-lab .box{border:1px solid #d5d9e2;border-radius:8px;padding:10px 14px;margin:10px 0}
#vm-lab .tree{list-style:none;padding-left:0;margin:8px 0}
#vm-lab .tree li{margin:6px 0;display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center}
#vm-lab .now{color:${BLUE};font-weight:bold}
#vm-lab .bad{color:${RED};font-weight:bold}
#vm-lab .good{color:${GREEN};font-weight:bold}
@media (max-width:480px){#vm-lab table{font-size:12.5px}#vm-lab th,#vm-lab td{padding:4px}}
@media print{#vm-lab .row{display:none}}`;

  function table(head, rows) {
    return `<div class="scroll"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>` +
      rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`).join("") + "</tbody></table></div>";
  }
  const num = (v, d = 1) => +v.toFixed(d) + "";

  /* 스냅샷 연습: 실제 가상머신이 아니라 원리를 흉내 낸 것이다 */
  const JOBS = {
    ros: ["ROS 2 설치", "ROS 2 Jazzy"], gz: ["Gazebo 설치", "Gazebo Harmonic"], file: ["과제 파일 만들기", ""], bust: ["실수로 설정 망가뜨리기", ""]
  };
  const first = () => ({ now: { has: ["Ubuntu 24.04"], files: 0, broken: false }, from: -1, snaps: [], log: "Ubuntu만 설치된 새 가상머신입니다." });

  // 네트워크 방식: [가상머신 → 인터넷, Windows → 가상머신, 다른 컴퓨터·로봇 → 가상머신, 가상머신끼리]
  const NETS = {
    nat: ["NAT (기본값)", "된다", "포트 전달을 해야 된다", "포트 전달을 해야 된다", "안 된다", false, "인터넷만 쓰는 혼자 하는 실습에 알맞습니다. 가상머신 안의 노드끼리는 잘 통합니다. 하지만 로봇이 가상머신을 먼저 찾아올 수 없어 ROS 2의 자동 발견은 기대할 수 없습니다."],
    bridge: ["브리지 (Bridged)", "된다", "된다", "된다", "된다", true, "가상머신이 공유기에 직접 연결된 또 한 대의 컴퓨터처럼 보입니다. 실제 로봇이나 다른 PC와 ROS 2로 통신할 때 고릅니다. 학교나 회사의 무선망은 기기끼리의 통신을 막아 둔 곳이 많으니, 안 되면 따로 쓰는 공유기로 시험하세요."],
    host: ["호스트 전용 (Host-only)", "안 된다", "된다", "안 된다", "된다", false, "Windows와 가상머신끼리만 통합니다. 인터넷이 필요하면 어댑터 2를 NAT로 하나 더 켭니다."]
  };

  function start(root) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    let tab = "plan", vm = first();
    const p = { ram: 16, cores: 6, disk: 200, use: "gazebo" }, net = { mode: "nat", d: 0, r: 0, n: 0 }, s = { size: "640x480", fps: 30, color: true, depth: true, lidar: 360, hz: 10 };
    root.innerHTML = `<div class="row" role="tablist" aria-label="연습 고르기">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-t="${k}">${v}</button>`).join("")}</div>
<div data-for="plan"><div class="row"><label>PC의 메모리 <select data-p="ram">${[8, 16, 32, 64].map(v => `<option value="${v}">${v} GB</option>`).join("")}</select></label><label class="wide">물리 코어 수 <input type="range" data-p="cores" min="2" max="24"><output data-o="cores"></output></label><label class="wide">빈 디스크 <input type="range" data-p="disk" min="20" max="500" step="10"><output data-o="disk"></output></label></div>
<div class="row"><label>하려는 일 <select data-p="use">${Object.entries(USES).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join("")}</select></label></div></div>
<div data-for="snap"><div class="row">${Object.entries(JOBS).map(([k, v]) => `<button type="button" data-job="${k}">${v[0]}</button>`).join("")}</div><div class="row"><button type="button" data-take>스냅샷 찍기</button><button type="button" data-reset>처음부터 다시</button></div></div>
<div data-for="net"><div class="row"><label>연결 방식 <select data-n="mode">${Object.entries(NETS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join("")}</select></label></div><div class="row"><label class="wide">가상머신의 ROS_DOMAIN_ID <input type="range" data-n="d" min="0" max="120"><output data-o="d"></output></label><label class="wide">로봇의 ROS_DOMAIN_ID <input type="range" data-n="r" min="0" max="120"><output data-o="r"></output></label></div></div>
<div data-for="sensor"><div class="row"><label>카메라 해상도 <select data-s="size"><option>640x480</option><option>1280x720</option><option>1920x1080</option></select></label><label class="wide">1초에 몇 장 <input type="range" data-s="fps" min="5" max="60" step="5"><output data-o="fps"></output></label></div>
<div class="row"><label><input type="checkbox" data-s="color">컬러 영상 (점마다 3바이트)</label><label><input type="checkbox" data-s="depth">깊이 영상 (점마다 2바이트)</label></div>
<div class="row"><label class="wide">2D 라이다: 한 바퀴의 점 <input type="range" data-s="lidar" min="0" max="2000" step="40"><output data-o="lidar"></output></label><label class="wide">1초에 몇 바퀴 <input type="range" data-s="hz" min="5" max="40" step="5"><output data-o="hz"></output></label></div></div>
<div data-out role="tabpanel" aria-live="polite"></div>`;
    const $ = q => root.querySelector(q), $$ = q => [...root.querySelectorAll(q)], out = $("[data-out]");
    const bar = parts => `<div class="bar">${parts.map(([v, c, t]) => `<span style="flex:${v} 0 0;background:${c}">${t}</span>`).join("")}</div>`;
    const names = v => [...v.has, ...(v.files ? [`과제 파일 ${v.files}개`] : [])].join(", ") + (v.broken ? ` <span class="bad">설정이 망가짐</span>` : "");

    const views = {
      plan() {
        const r = plan(p.ram, p.cores, p.disk, p.use);
        return `<b>메모리 ${p.ram} GB</b>${bar([[p.ram - r.mem, "#64748b", `Windows ${p.ram - r.mem} GB`], [r.mem, BLUE, `가상머신 ${r.mem} GB`]])}<b>물리 코어 ${p.cores}개</b>${bar([[Math.max(0.6, p.cores - r.vcpu), "#64748b", p.cores > r.vcpu ? `Windows ${p.cores - r.vcpu}개` : "같이 씀"], [r.vcpu, BLUE, `가상머신 ${r.vcpu}개`]])}` +
          `<p class="${["bad", "", "good"][r.level]}">${["이대로는 어렵습니다.", "<b>할 수 있지만 아래를 살펴보세요.</b>", "넉넉합니다. 이대로 만들면 됩니다."][r.level]}</p>${r.notes.map(t => `<p class="note">${t}</p>`).join("")}` +
          table(["VirtualBox 설정", "넣을 값"], [["시스템 → 기본 메모리", `${r.mem * 1024} MB (${r.mem} GB)`], ["시스템 → 프로세서", `${r.vcpu}개`], ["가상 하드 디스크", `${r.size} GB, 동적 할당`], ["디스플레이 → 비디오 메모리", "128 MB"], ["디스플레이 → 그래픽 컨트롤러", "VMSVGA"], ["USB 컨트롤러", "USB 3.0 (xHCI)"]]) +
          `<p class="note">이 강의의 권장값입니다. 프로세서 수는 물리 코어 수를 넘기지 마세요. 작업 관리자의 "성능 → CPU"에서 "코어"가 물리 코어 수입니다("논리 프로세서"가 아닙니다).</p>`;
      },
      snap() {
        const lost = vm.snaps.length ? "" : `<p class="note">아직 스냅샷이 없습니다. 무언가 설치하기 전과 후에 찍어 두면 되돌아갈 수 있습니다.</p>`;
        return `<div class="box"><span class="now">지금 상태</span>: ${names(vm.now)}</div><p>${vm.log}</p>${lost}` +
          (vm.snaps.length ? `<b>스냅샷 나무</b><ul class="tree">${vm.snaps.map((v, i) => { let deep = 0; for (let k = v.from; k >= 0; k = vm.snaps[k].from) deep++; return `<li style="padding-left:${Math.min(deep, 6) * 18}px">📷 <b>${i + 1}번</b> ${names(v.state)} <button type="button" data-back="${i}">여기로 되돌리기</button>${vm.from === i ? `<span class="now">← 지금은 여기서 이어진 상태</span>` : ""}</li>`; }).join("")}</ul>` : "") +
          `<p class="note">원리를 익히는 흉내입니다. 진짜 가상머신은 바뀌지 않습니다.</p>`;
      },
      net() {
        const m = NETS[net.mode], same = net.d === net.r, a = ports(net.d, 0), high = Math.max(net.d, net.r) > 101;
        const say = !m[5] ? `<span class="bad">로봇의 노드가 보이지 않습니다.</span> ${net.mode === "nat" ? "NAT 안쪽은 바깥에서 보이지 않습니다." : "로봇은 이 전용망에 들어올 수 없습니다."} 연결 방식을 브리지로 바꾸세요.` : !same ? `<span class="bad">로봇의 노드가 보이지 않습니다.</span> 도메인 번호가 ${net.d}번과 ${net.r}번으로 다릅니다. 두 쪽을 같게 맞추세요.` : `<span class="good">로봇의 노드가 보입니다.</span> 같은 망에 있고 도메인 번호도 ${net.d}번으로 같습니다.`;
        return table(["방향", m[0]], [["가상머신 → 인터넷", m[1]], ["Windows → 가상머신", m[2]], ["다른 PC · 로봇 → 가상머신", m[3]], ["가상머신 ↔ 가상머신", m[4]]]) + `<p class="note">${m[6]}</p>` +
          `<div class="box"><b>가상머신에서 <code>ros2 topic list</code>를 치면?</b><br>${say}</div>` +
          table([`도메인 ${net.d}번의 UDP 포트`, "번호"], [["발견 (멀티캐스트)", a.meta], ["데이터 (멀티캐스트)", a.user], ["첫 프로그램의 발견 (유니캐스트)", a.uniMeta], ["첫 프로그램의 데이터 (유니캐스트)", a.uniUser]]) +
          `<p class="note">발견 포트 = 7400 + 250 × 도메인 번호. ${high ? "<b>102번부터는 리눅스가 임시로 쓰는 포트와 겹칠 수 있습니다. 0~101번을 쓰세요.</b>" : "리눅스에서는 0~101번이 안전합니다."}</p>`;
      },
      sensor() {
        const [w, h] = s.size.split("x").map(Number), c = s.color ? video(w, h, s.fps, 3) : 0, d = s.depth ? video(w, h, s.fps, 2) : 0, l = lidar(s.lidar, s.hz, 8), sum = c + d + l, bits = sum * 8;
        const link = (name, cap) => { const r = bits / cap; return [name, `${cap.toLocaleString("ko-KR")} Mbps`, `${num(100 * r, 0)} %`, r > 1 ? `<span class="bad">모자란다</span>` : r > 0.6 ? "빠듯하다" : `<span class="good">된다</span>`]; };
        return table(["센서", "1초의 데이터"], [["컬러 영상", `${num(c)} MB`], ["깊이 영상", `${num(d)} MB`], ["2D 라이다", `${num(l, 3)} MB`], ["<b>합</b>", `<b>${num(sum)} MB = ${num(bits, 0)} Mbps</b>`]]) +
          table(["연결", "이론상 최대", "차지하는 몫", "판정"], [link("USB 2.0", 480), link("기가비트 랜선", 1000), link("USB 3.0", 5000)]) +
          `<p class="note">압축하지 않은 데이터로 계산했습니다. 라이다는 점마다 8바이트(거리와 세기)로 잡았습니다. 실제 속도는 이론값보다 낮아서 60 %를 넘으면 "빠듯하다"로 적었습니다. 가상머신을 거치면 더 느려질 수 있습니다.</p>`;
      }
    };

    function draw() {
      $$("[data-t]").forEach(e => e.setAttribute("aria-selected", e.dataset.t === tab));
      $$("[data-for]").forEach(e => { e.style.display = e.dataset.for === tab ? "" : "none"; });
      $$("[data-p]").forEach(e => { e.value = p[e.dataset.p]; });
      $$("[data-n]").forEach(e => { e.value = net[e.dataset.n]; });
      $$("[data-s]").forEach(e => { if (e.type === "checkbox") e.checked = s[e.dataset.s]; else e.value = s[e.dataset.s]; });
      const show = { cores: p.cores + "개", disk: p.disk + " GB", d: net.d, r: net.r, fps: s.fps + "장", lidar: s.lidar + "개", hz: s.hz + "바퀴" };
      for (const k in show) $(`[data-o=${k}]`).textContent = show[k];
      out.innerHTML = views[tab]();
    }
    root.addEventListener("input", e => {
      const t = e.target, d = t.dataset, v = t.type === "checkbox" ? t.checked : isNaN(+t.value) ? t.value : +t.value;
      if (d.p) p[d.p] = v; else if (d.n) net[d.n] = v; else if (d.s) s[d.s] = v;
      draw();
    });
    root.addEventListener("click", e => {
      const d = e.target.closest("button")?.dataset;
      if (!d) return;
      const copy = v => ({ has: [...v.has], files: v.files, broken: v.broken });
      if (d.t) tab = d.t;
      else if (d.job) {
        const n = vm.now, name = JOBS[d.job][1];
        if (d.job === "bust") { n.broken = true; vm.log = vm.snaps.length ? "큰일입니다. 하지만 스냅샷이 있으니 아래에서 되돌리면 됩니다." : "큰일입니다. 스냅샷이 없어서 Ubuntu부터 다시 설치해야 합니다. \"처음부터 다시\"를 누르세요."; }
        else if (n.broken) vm.log = "설정이 망가져서 할 수 없습니다. 먼저 되돌리세요.";
        else if (d.job === "file") { n.files++; vm.log = "과제 파일을 만들었습니다. 되돌리면 이 파일은 어떻게 될까요?"; }
        else if (n.has.includes(name)) vm.log = `이미 설치되어 있습니다: ${name}`;
        else { n.has.push(name); vm.log = `설치했습니다: ${name}`; }
      }
      else if ("take" in d) {
        if (vm.snaps.length >= 8) vm.log = "연습에서는 8개까지만 찍습니다. 실제로는 개수에 제한이 없지만 디스크를 차지합니다.";
        else { vm.snaps.push({ state: copy(vm.now), from: vm.from }); vm.from = vm.snaps.length - 1; vm.log = `${vm.snaps.length}번 스냅샷을 찍었습니다.` + (vm.now.broken ? " 망가진 상태도 그대로 찍혔습니다!" : ""); }
      }
      else if (d.back) {
        const i = +d.back, was = vm.now.files, to = vm.snaps[i].state;
        vm.now = copy(to); vm.from = i;
        vm.log = `${i + 1}번으로 되돌렸습니다.` + (was > to.files ? ` <span class="bad">그 뒤에 만든 과제 파일 ${was - to.files}개가 사라졌습니다.</span> 중요한 파일은 GitHub이나 공유 폴더에 따로 두세요.` : "");
      }
      else if ("reset" in d) vm = first();
      draw();
    });
    draw();
  }

  const root = document.getElementById("vm-lab");
  if (root) start(root);
  else document.addEventListener("DOMContentLoaded", () => { const r = document.getElementById("vm-lab"); if (r) start(r); });
})();
