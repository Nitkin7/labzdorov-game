/* Лаборатория здоровья — логика игры */
(function () {
  "use strict";

  var D = window.LZ_DATA;
  var STORE_KEY = "lz_game_v1";
  var QUIZ_LEN = 5;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- Сохранение ---------- */
  /* herbRound и herbsCollected остаются: старые сохранения мини-игры не ломают загрузку. */
  var defaults = {
    points: 0, streak: 0, bestStreak: 0, lastDay: null,
    seen: [], herbRound: 1, font: 1, sound: 0,
    answered: 0, correct: 0, herbsCollected: 0
  };
  var S = load();

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
      var s = {}; for (var k in defaults) s[k] = (k in raw) ? raw[k] : defaults[k];
      return s;
    } catch (e) { return JSON.parse(JSON.stringify(defaults)); }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {}
    if (window.Platform) Platform.saveProgress(S);
  }

  /* ---------- Даты ---------- */
  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function yesterdayKey() { var d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); }
  function currentStreak() {
    return (S.lastDay === dayKey() || S.lastDay === yesterdayKey()) ? S.streak : 0;
  }
  function dailyDone() { return S.lastDay === dayKey(); }

  /* ---------- Русские окончания ---------- */
  function plural(n, one, few, many) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  }

  /* ---------- Уровни ---------- */
  function levelFloor(l) { return 50 * (l - 1) * l; } // 0, 100, 300, 600, 1000 …
  function levelOf(p) { var l = 1; while (p >= levelFloor(l + 1)) l++; return l; }
  function levelName(l) { return D.levels[Math.min(l - 1, D.levels.length - 1)]; }

  /* ---------- Случайности ---------- */
  function shuffle(a, rnd) {
    rnd = rnd || Math.random; a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function seeded(seed) { // mulberry32
    return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function hashStr(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  /* ---------- Звук (мягкий, по желанию) ---------- */
  var audioCtx = null;
  window.__lzAudio = {
    suspend: function () { try { if (audioCtx && audioCtx.suspend) audioCtx.suspend(); } catch (e) {} },
    resume: function () { try { if (audioCtx && audioCtx.state === "suspended" && S.sound) audioCtx.resume(); } catch (e) {} }
  };
  function tone(ok) {
    if (!S.sound || document.documentElement.getAttribute("data-view") === "hidden") return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "sine"; o.frequency.value = ok ? 660 : 300;
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, audioCtx.currentTime + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.45);
      o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.5);
    } catch (e) {}
  }

  /* ---------- Подсказки ---------- */
  var toastTimer;
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2000);
  }
  function confirmBox(text) {
    return new Promise(function (resolve) {
      var m = $("modal"); $("modal-text").textContent = text; m.hidden = false; $("modal-no").focus();
      function done(v) { m.hidden = true; $("modal-yes").onclick = $("modal-no").onclick = null; resolve(v); }
      $("modal-yes").onclick = function () { done(true); };
      $("modal-no").onclick = function () { done(false); };
    });
  }

  /* ---------- Навигация ---------- */
  var current = "home";
  var stack = ["home"];
  var skip = null;
  var skipN = 0;
  function show(name) {
    var el = $("screen-" + name); if (!el) return;
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.remove("active"); });
    el.classList.add("active"); current = name;
    if (name === "home") renderHome();
    if (name === "quiz-intro") renderQuizIntro();
    if (name === "tip") renderTip();
    if (name === "settings") renderSettings();
    if (window.LZFarm) LZFarm.onShow(name);
    if (window.LZBrain) LZBrain.onShow(name);
    window.scrollTo(0, 0);
    var h = el.querySelector("h1, h2, .riddle"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
    requestAnimationFrame(function () { keepBelowBar(el); });
  }
  /* Вход во встроенную игру «Аптекарский сад» (папка sad/ на этом же сайте). Параметры запуска ВК/ОК сохраняются. */
  var sadMenu = $("sad-menu");
  if (sadMenu) sadMenu.addEventListener("click", function () {
    location.href = "sad/" + (location.search || "");
  });

  /* На iPhone липкая шапка с отрицательным отступом наезжает на текст. Сдвигаем карточку вниз, если она под шапкой. */
  function keepBelowBar(screen) {
    if (!screen) return;
    var bar = screen.querySelector(":scope > .topnav");
    var card = bar && bar.nextElementSibling;
    if (!bar || !card) return;
    card.style.marginTop = "";
    var overlap = bar.getBoundingClientRect().bottom - card.getBoundingClientRect().top;
    if (overlap > -6) card.style.marginTop = Math.ceil(overlap + 12) + "px";
  }
  function remember() {
    var top = stack[stack.length - 1];
    return { s: top, d: stack.length - 1, stack: stack.slice() };
  }
  function go(name, replace) {
    var res = (window.LZNav ? LZNav.apply(stack, { type: replace ? "replace" : "push", name: name }) : null);
    if (!res) {
      if (replace) history.replaceState({ s: name, d: 0 }, ""); else history.pushState({ s: name, d: 1 }, "");
      lastState = history.state;
      show(name);
      return;
    }
    follow(res);
  }
  function ascend(name) {
    if (!window.LZNav) { go(name, true); return; }
    follow(LZNav.apply(stack, { type: "ascend", name: name }));
  }
  function up() {
    if (!window.LZNav) { go("home", true); return; }
    follow(LZNav.apply(stack, { type: "up" }));
  }
  function follow(res) {
    stack = res.stack;
    var move = res.move;
    var name = move.name || stack[stack.length - 1];
    if (move.type === "stay") { show(name); return; }
    if (move.type === "push") {
      history.pushState(remember(), "");
      lastState = history.state;
      show(name);
      return;
    }
    if (move.type === "replace") {
      history.replaceState(remember(), "");
      lastState = history.state;
      show(name);
      return;
    }
    var from = current;
    var steps = move.steps || 1;
    history.go(-steps);
    setTimeout(function () {
      if (current !== from) return;
      history.replaceState(remember(), "");
      lastState = history.state;
      show(name);
    }, 400);
  }
  /* v14: системная кнопка «Назад» (Android в ВК/ОК): сначала закрывает открытое окно,
     потом шаг за шагом возвращает по экранам игры; с главной — выход из приложения. */
  var lastState = null;
  function overlayOpen() {
    var m = $("modal"); if (m && !m.hidden) { $("modal-no").click(); return true; }
    if (window.LZFarm && LZFarm.closeSheet && LZFarm.closeSheet()) return true;
    if (window.LZLogic && LZLogic.closeSheet && LZLogic.closeSheet()) return true;
    return false;
  }
  function land(e, name) {
    skip = null;
    skipN = 0;
    if (e.state && e.state.stack && e.state.stack.length) stack = e.state.stack.slice();
    else {
      var at = stack.lastIndexOf(name);
      stack = at >= 0 ? stack.slice(0, at + 1) : [name];
    }
    lastState = e.state || remember();
    show(name);
  }
  window.addEventListener("popstate", function (e) {
    if (!skip && lastState && lastState.s && lastState.s !== "home" && overlayOpen()) {
      history.pushState(lastState, ""); return;
    }
    var name = (e.state && e.state.s) || "home";
    if (skip) {
      if (skip[name] || skipN > 20) { land(e, name); return; }
      skipN++;
      history.back();
      return;
    }
    var hop = window.LZNav && LZNav.skipBack(current, name);
    if (hop) {
      skip = hop;
      skipN = 0;
      history.back();
      return;
    }
    land(e, name);
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]");
    if (b) { e.preventDefault(); var t = b.getAttribute("data-go"); if (t === "home") goHome(); else go(t); return; }
    var back = e.target.closest("[data-back]");
    if (back) {
      e.preventDefault();
      if (back.getAttribute("data-back") === "prev") {
        var from = current; history.back();
        setTimeout(function () { if (current === from) go("farm", true); }, 350);
      } else goHome();
    }
  });
  function goHome() {
    var from = current;
    // из огорода возвращаемся на главную сразу, сколько бы экранов ни было открыто до этого
    var d = (history.state && history.state.d) || 0;
    if (history.state && history.state.s && history.state.s !== "home") { if (d > 1 && document.body.classList.contains("farm-mode")) history.go(-d); else history.back(); }
    // подстраховка: если вернуться по истории не удалось (напр. открыли по прямой ссылке)
    setTimeout(function () { if (current === from && current !== "home") go("home", true); }, 350);
  }

  /* ---------- Аватар: только на время сессии, в сохранение не пишем ---------- */
  var AVATAR_ICON = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="17" r="8" fill="currentColor"/><path d="M9 41c1.6-8 7-12 15-12s13.4 4 15 12" fill="currentColor"/></svg>';
  var profileInfo = { status: "none", source: "", firstName: "", lastName: "", photo: "" };
  function paintAvatar(id) {
    var box = $(id); if (!box) return;
    while (box.firstChild) box.removeChild(box.firstChild);
    var letter = profileInfo.firstName ? profileInfo.firstName.charAt(0).toUpperCase() : "";
    function fallback() {
      if (box.querySelector(".avatar-fallback")) return;
      var span = document.createElement("span");
      span.className = "avatar-fallback";
      if (letter) span.textContent = letter; else span.innerHTML = AVATAR_ICON;
      box.appendChild(span);
    }
    box.setAttribute("data-profile-status", profileInfo.status || "none");
    if (!profileInfo.photo) { fallback(); return; }
    var img = document.createElement("img");
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";
    img.onerror = function () { if (img.parentNode) img.parentNode.removeChild(img); fallback(); };
    img.src = profileInfo.photo;
    box.appendChild(img);
  }
  function paintNames() {
    var full = [profileInfo.firstName, profileInfo.lastName].filter(Boolean).join(" ");
    ["home-name", "set-name"].forEach(function (id) {
      var el = $(id); if (!el) return;
      el.textContent = full; el.hidden = !full;
    });
  }
  function applyProfile(info) {
    if (info && typeof info === "object") profileInfo = info;
    paintAvatar("home-avatar"); paintAvatar("set-avatar"); paintNames();
  }

  /* ---------- Главная ---------- */
  function renderHome() {
    var lvl = levelOf(S.points), lo = levelFloor(lvl), hi = levelFloor(lvl + 1);
    var pct = Math.round((S.points - lo) / (hi - lo) * 100);
    $("st-points").textContent = S.points;
    $("st-points").nextElementSibling.textContent = plural(S.points, "очко", "очка", "очков");
    $("st-level").textContent = lvl;
    var st = currentStreak();
    $("st-streak").textContent = st;
    $("st-streak-label").textContent = plural(st, "день", "дня", "дней") + " подряд";
    $("chip-points").textContent = S.points;
    $("chip-points-label").textContent = plural(S.points, "очко", "очка", "очков");
    $("chip-level").textContent = lvl;
    $("chip-streak").textContent = st;
    $("chip-streak-label").textContent = plural(st, "день", "дня", "дней");
    paintAvatar("home-avatar");
    paintNames();
    $("st-level-title").textContent = "Уровень " + lvl + ": «" + levelName(lvl) + "»";
    $("st-progress-fill").style.width = pct + "%";
    $("st-progress").setAttribute("aria-valuenow", pct);
    var left = hi - S.points;
    $("st-level-hint").textContent = "До уровня «" + levelName(lvl + 1) + "»: " + left + " " + plural(left, "очко", "очка", "очков");
    $("quiz-status").textContent = dailyDone() ? "Вопросы дня пройдены ✓ Можно сыграть ещё" : QUIZ_LEN + " вопросов дня — сохраните серию!";
  }

  /* ---------- Правда или миф ---------- */
  var Q = { list: [], i: 0, right: 0, daily: false };

  function renderQuizIntro() {
    $("qi-daily-info").textContent = dailyDone()
      ? "Вопросы дня уже пройдены — отлично! Можно сыграть ещё раз ради знаний и очков."
      : "Пройдите " + QUIZ_LEN + " вопросов дня, чтобы продлить серию. За каждый верный ответ — 10 очков, за весь день — ещё 20.";
  }

  /* Без повторов: S.seen — история показанных вопросов (номера в D.questions),
     от давних к недавним, каждый номер один раз. Сначала берём ещё не показанные;
     когда новые кончаются — только из «старой» половины истории, так что
     недавно показанный вопрос не вернётся, пока не пройдёт большая часть набора. */
  function cleanSeen() {
    var n = D.questions.length, out = [], has = {};
    (Array.isArray(S.seen) ? S.seen : []).forEach(function (i) {
      if (typeof i === "number" && i >= 0 && i < n && i === Math.floor(i)) {
        if (has[i]) out.splice(out.indexOf(i), 1); has[i] = 1; out.push(i);
      }
    });
    S.seen = out;
  }
  function markSeen(idx) {
    var k = S.seen.indexOf(idx); if (k >= 0) S.seen.splice(k, 1);
    S.seen.push(idx);
  }
  function pickQuestions() {
    cleanSeen();
    // Вопросы дня одинаковы в течение дня (детерминированно от даты)
    var rnd = dailyDone() ? Math.random : seeded(hashStr(dayKey()));
    var n = D.questions.length, inSeen = {};
    S.seen.forEach(function (i) { inSeen[i] = 1; });
    var fresh = [];
    for (var i = 0; i < n; i++) if (!inSeen[i]) fresh.push(i);
    var pick = shuffle(fresh, rnd).slice(0, QUIZ_LEN);
    if (pick.length < QUIZ_LEN) {
      // самые давние вопросы: первая половина истории (не меньше, чем нужно)
      var old = S.seen.slice(0, Math.max(QUIZ_LEN * 2, Math.floor(S.seen.length / 2)));
      pick = pick.concat(shuffle(old, rnd).slice(0, QUIZ_LEN - pick.length));
    }
    return pick;
  }

  function startQuiz() {
    Q.list = pickQuestions(); Q.i = 0; Q.right = 0; Q.daily = !dailyDone();
    go("quiz", true); renderQuestion();
  }

  function renderQuestion() {
    var q = D.questions[Q.list[Q.i]];
    markSeen(Q.list[Q.i]); save();
    $("q-counter").textContent = "Вопрос " + (Q.i + 1) + " из " + Q.list.length;
    $("q-topic").textContent = q.t;
    $("q-text").textContent = q.q;
    $("q-feedback").hidden = true;
    document.querySelectorAll(".btn-answer").forEach(function (b) { b.disabled = false; b.classList.remove("chosen", "correct"); });
    $("q-text").focus({ preventScroll: true });
    requestAnimationFrame(function () { keepBelowBar($("screen-quiz")); });
  }

  function answer(val) {
    var idx = Q.list[Q.i], q = D.questions[idx], ok = (val === q.a);
    document.querySelectorAll(".btn-answer").forEach(function (b) {
      b.disabled = true;
      if (String(val) === b.getAttribute("data-answer")) b.classList.add("chosen");
      if (String(q.a) === b.getAttribute("data-answer")) b.classList.add("correct");
    });
    S.answered++;
    if (ok) { Q.right++; S.correct++; S.points += 10; }
    save(); tone(ok);
    var fb = $("q-feedback");
    fb.className = "feedback " + (ok ? "ok" : "bad");
    $("q-result").textContent = (ok ? "Верно! " : "Не совсем. ") + "Это " + (q.a ? "правда." : "миф.") + (ok ? " +10 очков" : "");
    $("q-explain").textContent = q.e;
    $("btn-q-next").textContent = Q.i + 1 < Q.list.length ? "Дальше →" : "Посмотреть итог";
    fb.hidden = false;
    fb.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function nextQuestion() {
    Q.i++;
    if (Q.i < Q.list.length) { renderQuestion(); window.scrollTo(0, 0); return; }
    finishQuiz();
  }

  function finishQuiz() {
    var gained = Q.right * 10, streakMsg = "";
    if (Q.daily && !dailyDone()) {
      S.streak = (S.lastDay === yesterdayKey()) ? S.streak + 1 : 1;
      S.bestStreak = Math.max(S.bestStreak, S.streak);
      S.lastDay = dayKey();
      S.points += 20; gained += 20;
      streakMsg = "🌿 Серия: " + S.streak + " " + plural(S.streak, "день", "дня", "дней") + " подряд! Бонус дня +20 очков.";
    }
    save();
    var coins = (Q.daily && window.LZFarm) ? LZFarm.onQuizDone(Q.right) : 0;
    if (coins) streakMsg += (streakMsg ? " " : "") + "В огород: +" + coins + " " + plural(coins, "монета", "монеты", "монет") + ".";
    var n = Q.list.length;
    $("qr-title").textContent = Q.right === n ? "Великолепно!" : Q.right >= n - 2 ? "Отличный результат!" : "Хорошее начало!";
    $("qr-score").textContent = Q.right + " из " + n;
    $("qr-points").textContent = "+" + gained + " " + plural(gained, "очко", "очка", "очков") + " · всего " + S.points;
    $("qr-streak").textContent = streakMsg || (dailyDone() ? "Возвращайтесь завтра за новыми вопросами дня." : "");
    go("quiz-result", true);
  }

  /* ---------- Совет дня ---------- */
  function renderTip() {
    var start = new Date(2026, 0, 1), days = Math.floor((new Date() - start) / 864e5);
    var tip = D.tips[((days % D.tips.length) + D.tips.length) % D.tips.length];
    $("tip-title").textContent = tip.h; $("tip-text").textContent = tip.t;
  }

  /* ---------- Настройки ---------- */
  function applyFont() {
    document.documentElement.classList.remove("fs-2", "fs-3");
    if (S.font > 1) document.documentElement.classList.add("fs-" + S.font);
  }
  function renderSettings() {
    document.querySelectorAll("[data-font]").forEach(function (b) { b.setAttribute("aria-checked", String(+b.getAttribute("data-font") === S.font)); });
    document.querySelectorAll("[data-sound]").forEach(function (b) { b.setAttribute("aria-checked", String(+b.getAttribute("data-sound") === S.sound)); });
    var lvl = levelOf(S.points), lo = levelFloor(lvl), hi = levelFloor(lvl + 1);
    var pct = Math.round((S.points - lo) / (hi - lo) * 100);
    var st = currentStreak();
    $("set-points").textContent = S.points;
    $("set-points-label").textContent = plural(S.points, "очко", "очка", "очков");
    $("set-level").textContent = lvl;
    $("set-streak").textContent = st;
    $("set-streak-label").textContent = plural(st, "день", "дня", "дней") + " подряд";
    $("set-level-line").textContent = "Уровень " + lvl + " · «" + levelName(lvl) + "»";
    $("set-progress-fill").style.width = pct + "%";
    $("set-progress").setAttribute("aria-valuenow", String(pct));
    paintAvatar("set-avatar");
    paintNames();
  }

  /* ---------- Поделиться ---------- */
  function paintShare(btn, copyLabel, shareLabel) {
    if (!btn || !window.Platform || !Platform.offer) return;
    Platform.offer().then(function (offer) {
      if (offer.mode === "hidden") { btn.hidden = true; return; }
      btn.hidden = false;
      btn.removeAttribute("hidden");
      btn.textContent = offer.mode === "copy" ? copyLabel : shareLabel;
    });
  }
  function paintShareButtons() {
    paintShare($("btn-share-tip"), "Скопировать совет", "Поделиться советом");
    paintShare($("btn-share-quiz"), "Скопировать результат", "Поделиться с друзьями");
  }
  function share(text) {
    var pending = (window.Platform && Platform.offer) ? Platform.offer() : Promise.resolve({ mode: "system" });
    pending.then(function (offer) {
      if (!offer || offer.mode === "hidden") { toast("Здесь поделиться не получится."); return "hidden"; }
      toast(offer.mode === "copy" ? "Копируем текст…" : "Открываем окно, чтобы поделиться…");
      return Platform.share(text);
    }).then(function (r) {
      if (r === "hidden") return;
      if (r === "shared") toast("Готово. Можно отправить друзьям.");
      else if (r === "copied") toast("Скопировано");
      else if (r === "cancelled") toast("Окно закрыто. Поделиться можно позже.");
      else toast("Не получилось поделиться. Попробуйте ещё раз.");
    });
  }

  /* ---------- События ---------- */
  $("btn-quiz-start").onclick = startQuiz;
  $("btn-quiz-again").onclick = startQuiz;
  $("btn-q-next").onclick = nextQuestion;
  document.querySelectorAll(".btn-answer").forEach(function (b) {
    b.onclick = function () { answer(b.getAttribute("data-answer") === "true"); };
  });
  $("btn-share-quiz").onclick = function () {
    share("Мой результат в игре «Правда или миф» от «Лаборатории здоровья»: " + $("qr-score").textContent + "! Попробуйте и вы.");
  };
  $("btn-share-tip").onclick = function () { share("Совет дня от «Лаборатории здоровья»: " + $("tip-text").textContent); };
  document.querySelectorAll("[data-font]").forEach(function (b) {
    b.onclick = function () { S.font = +b.getAttribute("data-font"); save(); applyFont(); renderSettings(); };
  });
  document.querySelectorAll("[data-sound]").forEach(function (b) {
    b.onclick = function () { S.sound = +b.getAttribute("data-sound"); save(); renderSettings(); tone(true); };
  });
  $("btn-reset").onclick = function () {
    confirmBox("Сбросить очки, уровень, серию дней и весь огород? Это нельзя отменить.").then(function (yes) {
      if (!yes) return;
      var font = S.font, sound = S.sound;
      S = JSON.parse(JSON.stringify(defaults)); S.font = font; S.sound = sound; save();
      if (window.LZFarm) LZFarm.reset();
      toast("Прогресс сброшен. Начинаем заново!");
    });
  };

  /* ---------- Общий доступ для огорода ---------- */
  function reloadProgress() {
    var n = load();
    Object.keys(S).forEach(function (k) { delete S[k]; });
    Object.keys(n).forEach(function (k) { S[k] = n[k]; });
    if (current === "home") renderHome();
    else if (current === "settings") renderSettings();
    else if (current === "quiz-intro") renderQuizIntro();
    else if (current === "tip") renderTip();
  }
  window.LZ = { go: go, show: show, ascend: ascend, up: up, toast: toast, plural: plural, tone: tone, dayKey: dayKey, yesterdayKey: yesterdayKey,
    current: function () { return current; }, reloadProgress: reloadProgress };
  if (window.LZFarm) LZFarm.bind();

  /* ---------- Запуск ---------- */
  applyFont();
  history.replaceState({ s: "home", d: 0, stack: ["home"] }, "");
  lastState = history.state;
  show("home");
  if (window.Platform) Platform.init();
  paintShareButtons();
  if (window.Platform && Platform.userInfo) Platform.userInfo().then(applyProfile, function () { applyProfile(null); });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
