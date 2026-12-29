/* seejokim.org 방문자 총수
   모든 페이지가 이 파일 하나를 함께 쓴다. 한 기기는 하루에 한 번만 센다(한국 시간).
   숫자는 무료 카운터 서비스 Abacus(https://abacus.jasoncameron.dev)에 저장된다. */
(function () {
  "use strict";
  var API = "https://abacus.jasoncameron.dev/", KEY = "/seejokim.org/visitors", STORE = "seejokim-visit", EVERY = 60000;
  var day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); // 한국 날짜
  var seen = null;
  try { seen = localStorage.getItem(STORE); } catch (e) { /* 저장을 막은 브라우저 */ }

  var home = document.querySelector("body > footer") || document.body;
  var line = document.createElement("p"), num = document.createElement("b");
  line.style.cssText = "text-align:center;font-size:15px;margin:14px 0 0";
  line.appendChild(document.createTextNode("방문자 총수 "));
  line.appendChild(num);
  line.appendChild(document.createTextNode("명"));

  function ask(what) {
    return fetch(API + what + KEY, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (d) {
      if (typeof d.value !== "number") throw new Error("value");
      num.textContent = d.value.toLocaleString("ko-KR");
      if (!line.parentNode) home.appendChild(line); // 숫자를 받은 뒤에만 보인다
    });
  }

  // 진짜 사이트에서, 오늘 처음 온 기기만 1을 더한다
  var count = location.hostname === "seejokim.org" && !navigator.webdriver && seen !== day;
  ask(count ? "hit" : "get").then(function () {
    if (count) try { localStorage.setItem(STORE, day); } catch (e) { /* 저장을 막은 브라우저 */ }
  }).catch(function () { /* 카운터가 멈춰도 페이지는 그대로 보인다 */ });

  // 화면을 보고 있는 동안 1분마다 새 숫자로 바꾼다
  setInterval(function () { if (!document.hidden) ask("get").catch(function () {}); }, EVERY);
})();
