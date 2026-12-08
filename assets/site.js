(function () {
  // 旧 URL（/?p=番号）から転送されて来たとき、アドレス欄に残る ?p= を消す（Vercel の転送は ? 以降を引き継ぐため）
  if (location.pathname !== "/" && /^\?(p|page_id)=\d+$/.test(location.search)) history.replaceState(null, "", location.pathname + location.hash);
  // 一番上の4枚: 5秒ごとに切り替え。「動きを減らす」設定の人には自動再生しない
  var slides = [].slice.call(document.querySelectorAll(".slide")), dots = [].slice.call(document.querySelectorAll(".dot")), play = document.querySelector(".play");
  if (slides.length) {
    var i = 0, on = !matchMedia("(prefers-reduced-motion: reduce)").matches, timer;
    var show = function (n) { i = n; slides.forEach(function (s, k) { s.classList.toggle("on", k === n); dots[k].classList.toggle("on", k === n); }); };
    var run = function () { clearInterval(timer); play.textContent = on ? "止める" : "再生"; if (on) timer = setInterval(function () { show((i + 1) % slides.length); }, 5000); };
    dots.forEach(function (d, k) { d.addEventListener("click", function () { show(k); run(); }); });
    play.addEventListener("click", function () { on = !on; run(); });
    run();
  }
  var copy = document.querySelector("[data-copy]");
  if (copy) copy.addEventListener("click", function () { navigator.clipboard.writeText(copy.dataset.copy).then(function () { copy.textContent = "コピーしました"; setTimeout(function () { copy.textContent = "URLをコピー"; }, 2000); }); });
  // スマホのメニューは選んだら閉じる
  var menu = document.querySelector("details.sp");
  if (menu) menu.querySelector("nav").addEventListener("click", function () { menu.open = false; });
})();
