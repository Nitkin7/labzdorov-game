/* Лаборатория здоровья — «Логические задачи». Прогресс: lz_logic_v1. */
(function () {
  "use strict";
  var DATA = window.LZ_PUZZLES;
  var KEY = "lz_logic_v1";
  var clockTimer = 0;
  var state = load();
  var view = { name: "hub" };
  function L() { return window.LZ; }

  var NAMES = { logic: "Логическая таблица", sudoku: "Судоку", kakuro: "Какуро", pattern: "Закономерности" };
  var parked = null;
  var RULES = {
    logic: {
      title: "Логическая таблица",
      points: [
        "На улице несколько домов. У каждого дома свои слоты: имя, дело и, если есть в задаче, город и год.",
        "Нажмите пустой слот со знаком вопроса. Снизу откроются фишки. Выберите жильца — он встанет в этот дом.",
        "Если фишка уже стоит в другом доме, выбор перенесёт её сюда. «Очистить» снимает слот.",
        "«Точно не здесь» зачёркивает вариант для этого дома. Зачёркнутые пометки видны в слоте мелко.",
        "Подсказку можно отметить «учтено». «Проверить» сверяет улицу. Ошибка не снимает очки."
      ]
    },
    sudoku: {
      title: "Судоку",
      points: [
        "В каждой строке, каждом столбце и каждом блоке цифры не повторяются.",
        "В поле 6×6 блок — 2 строки на 3 столбца, выделен толстой линией. Цифры от 1 до 6. Это не квадрат 3×3.",
        "В поле 9×9 блок — квадрат 3×3, тоже между толстыми линиями. Цифры от 1 до 9.",
        "Серые цифры уже стоят. Свою ставите в пустую клетку. Одинаковые цифры подсвечиваются.",
        "Повтор в строке, столбце или блоке отмечается мягким красным. «Карандаш» пишет пометки, не ответ."
      ],
      example: "sudoku"
    },
    kakuro: {
      title: "Какуро",
      points: [
        "Белая клетка — цифра от 1 до 9. В серую клетку цифру не ставят.",
        "Фраза над полем задаёт ряд: вправо или вниз, какая сумма и сколько клеток.",
        "Цифры одного ряда дают эту сумму и внутри ряда не повторяются.",
        "Сначала нажмите клетку, затем цифру. Кнопка «×» стирает выбранную клетку.",
        "«Проверить» смотрит суммы и повторы. Ошибка не снимает очки."
      ],
      example: "kakuro"
    },
    pattern: {
      title: "Закономерности",
      points: [
        "Нужно продолжить ряд, закончить сравнение или выбрать фигуру в пустую клетку.",
        "В числовом ряду смотрите на шаг: он может расти, чередоваться или складываться из предыдущих чисел.",
        "В сравнении связь одна и та же с обеих сторон: место работы, инструмент или кто ведёт.",
        "В сетке 3×3 у ряда одно правило: число фигур, цвет или их порядок.",
        "Неверный ответ можно сменить. Очки за это не снимаются."
      ]
    }
  };
  var BUTTON_RULES = [
    "«Подсказка» — до трёх раз на ступень открывает одну клетку или убирает один неверный ответ. На счёт не влияет.",
    "«Отменить» — возвращает предыдущий ход.",
    "«Время» — показывает или прячет часы. Лучшее время всё равно запоминается."
  ];
  var TUTOR_INTRO = "Перед вами три дома. Под каждым слот для имени и для дела. Знак вопроса — слот ещё пуст. Нажмите «Дальше».";
  var TUTOR_SAY = [
    "Первая подсказка: Анна живёт в первом доме. Нажмите слот «Имя» у дома 1 и выберите Анну.",
    "Анна — врач. Откройте слот «Дело» у дома 1 и выберите врача.",
    "Бориса в третьем доме точно нет. Откройте «Имя» у дома 3, нажмите «Точно не здесь» и выберите Бориса.",
    "Врач живёт сразу слева от дома, где живёт Борис. Врач уже в доме 1, значит Борис в доме 2. Откройте «Имя» у дома 2 и выберите Бориса.",
    "Для Веры остался третий дом. Откройте «Имя» у дома 3 и выберите Веру.",
    "Вера — повар. Откройте «Дело» у дома 3 и выберите повара.",
    "Остался учитель, рядом с Борисом во втором доме. Откройте «Дело» у дома 2 и выберите учителя."
  ];
  var TUTOR_DONE = "Улица собрана. В ступенях всё то же: слот, фишка и пометка «точно нет». Ошибка ничего не снимает. «Подсказка» заполняет один слот, «Отменить» возвращает ход, «Время» показывает часы.";

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!raw || typeof raw !== "object") raw = {};
    } catch (e) { raw = {}; }
    raw.v = 1;
    raw.at = raw.at || 0;
    raw.done = raw.done || {};
    raw.best = raw.best || {};
    raw.showTime = !!raw.showTime;
    raw.sound = raw.sound !== false;
    if (typeof raw.errors !== "boolean") raw.errors = true;
    ["logic", "sudoku", "kakuro", "pattern"].forEach(function (id) {
      if (!Array.isArray(raw.done[id])) raw.done[id] = [];
    });
    return raw;
  }
  function persist() {
    state.at = Date.now();
    var text = JSON.stringify(state);
    try { localStorage.setItem(KEY, text); } catch (e) {}
    if (window.vkBridge && vkBridge.send && text.length <= 4096) {
      vkBridge.send("VKWebAppStorageSet", { key: KEY, value: text }).catch(function () {});
    }
  }
  function pullCloud(done) {
    if (!(window.vkBridge && vkBridge.send)) { done(); return; }
    vkBridge.send("VKWebAppStorageGet", { keys: [KEY] }).then(function (res) {
      var row = ((res && res.keys) || []).filter(function (k) { return k.key === KEY; })[0];
      if (row && row.value) {
        try {
          var remote = JSON.parse(row.value);
          if (remote && remote.at > (state.at || 0)) {
            localStorage.setItem(KEY, row.value);
            state = load();
          }
        } catch (e) {}
      }
      done();
    }, function () { done(); });
  }
  function toast(msg) { if (L()) L().toast(msg); }
  function tone(ok) {
    if (!state.sound) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      var ctx = tone.ctx || (tone.ctx = new Ctx());
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = ok ? 523 : 196;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.18);
    } catch (e) {}
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fig(cell) {
    var bits = "";
    for (var i = 0; i < cell.n; i++) bits += '<i class="fig ' + cell.s + " " + cell.f + '" style="width:14px;height:14px"></i>';
    return '<span class="figbox">' + bits + "</span>";
  }
  function fmt(ms) {
    var s = Math.round(ms / 1000), m = (s / 60) | 0;
    return m + ":" + String(s % 60).padStart(2, "0");
  }
  function dayIndex() {
    var days = Math.floor((new Date() - new Date(2026, 0, 1)) / 864e5);
    return ((days % 60) + 60) % 60;
  }
  function dailyRef() {
    var ids = ["logic", "sudoku", "kakuro", "pattern"];
    var n = dayIndex();
    return { id: ids[(n / 15) | 0], level: n % 15 };
  }
  function bestKey() { return view.id + ":" + view.level; }
  function elapsed() { return Date.now() - (view.t0 || Date.now()); }

  function rootEl() {
    if (view.name === "win") return document.getElementById("logic-result-root");
    if (view.name === "logic" || view.name === "sudoku" || view.name === "kakuro" || view.name === "pattern" || view.name === "tutor") return document.getElementById("logic-play-root");
    return document.getElementById("logic-intro-root");
  }
  function html(s) {
    var root = rootEl();
    if (!root) return;
    if (view.help) s += helpSheet();
    root.innerHTML = s;
    bind(root);
    if (view.help) {
      var title = root.querySelector("#help-title");
      if (title && title.focus) title.focus();
    }
  }
  function bind(root) {
    root.querySelectorAll("[data-act]").forEach(function (node) {
      node.addEventListener("click", function () { act(node.getAttribute("data-act"), node); });
    });
    var card = root.querySelector(".sheet-card");
    if (card) card.addEventListener("click", function (e) { e.stopPropagation(); });
  }
  function screenFor(name) {
    if (name === "win") return "logic-result";
    if (name === "tutor") return "logic";
    if (name === "logic" || name === "sudoku" || name === "kakuro" || name === "pattern") return "logic";
    return "logic-intro";
  }
  function reveal() {
    var name = screenFor(view.name);
    if (L() && L().current && L().current() !== name) L().go(name, name === "logic-result");
    else render();
  }
  function tools() {
    return '<div class="tools">' +
      '<button class="btn' + (state.showTime ? " on" : "") + '" type="button" data-act="time">Время</button>' +
      '<button class="btn' + (state.sound ? " on" : "") + '" type="button" data-act="sound">Звук</button>' +
      '<button class="btn" type="button" data-act="hint">Подсказка ' + (view.hintsLeft == null ? "" : view.hintsLeft) + "</button>" +
      (view.undo && view.undo.length ? '<button class="btn" type="button" data-act="undo">Отменить</button>' : "") +
      (view.id === "sudoku" || view.id === "logic" ? '<button class="btn' + (state.errors ? " on" : "") + '" type="button" data-act="errors">Ошибки</button>' : "") +
      (view.id === "sudoku" ? '<button class="btn' + (view.notes ? " on" : "") + '" type="button" data-act="notes">Карандаш</button>' : "") +
      (view.id === "logic" && !view.tutor ? '<button class="btn' + (view.book ? " on" : "") + '" type="button" data-act="book">Блокнот</button>' : "") +
      "</div>";
  }
  function head(title) {
    var clock = state.showTime ? '<div class="msg" id="clock">' + fmt(elapsed()) + "</div>" : "";
    return '<div class="top"><button class="btn" type="button" data-act="back">← Назад</button><b>' + title + "</b></div>" + clock;
  }

  function scene() {
    var desk = view.name === "sudoku" || view.name === "kakuro" || (view.name === "win" && (view.id === "sudoku" || view.id === "kakuro"));
    var street = !desk && (view.name === "hub" || view.name === "levels" || view.name === "tutor" || view.name === "tutor-offer" || view.name === "pattern" || view.name === "logic" || view.name === "win");
    document.body.classList.toggle("lg-desk", !!desk);
    document.body.classList.toggle("lg-street", !!street);
  }
  function levelCount(id) {
    return (DATA[id] && DATA[id].length) || 15;
  }
  function ribbon(id) {
    var bits = "";
    for (var i = 0; i < levelCount(id); i++) {
      var cls = (state.done[id] && state.done[id][i] ? " on" : "") + (view.id === id && view.level === i ? " here" : "");
      bits += '<i class="' + cls + '"></i>';
    }
    return '<div class="ribbon" aria-label="Пройденные ступени">' + bits + "</div>";
  }
  function render() {
    scene();
    document.body.classList.toggle("lg-play", view.name === "logic" || view.name === "sudoku" || view.name === "kakuro" || view.name === "pattern" || view.name === "tutor" || view.name === "win");
    clearInterval(clockTimer);
    if (view.name === "hub") renderHub();
    else if (view.name === "tutor-offer") renderOffer();
    else if (view.name === "tutor") renderTutor();
    else if (view.name === "levels") renderLevels();
    else if (view.name === "logic") renderLogic();
    else if (view.name === "sudoku") renderSudoku();
    else if (view.name === "kakuro") renderKakuro();
    else if (view.name === "pattern") renderPattern();
    else if (view.name === "win") renderWin();
    if (state.showTime && view.t0 && view.name !== "hub" && view.name !== "levels" && view.name !== "win") {
      clockTimer = setInterval(function () {
        var el = document.getElementById("clock");
        if (el) el.textContent = fmt(elapsed());
      }, 400);
    }
  }
  function renderHub() {
    var d = dailyRef();
    var doneDaily = state.daily === dayStamp() && state.dailyId === d.id + ":" + d.level;
    html(
      '<h1 id="lg-intro-title">Логические задачи</h1><div class="gold"></div>' +
      '<p class="note">Таблицы, судоку, какуро и ряды. Без спешки и без штрафа за ошибку.</p>' +
      '<div class="tools"><button class="btn' + (state.sound ? " on" : "") + '" type="button" data-act="sound">Звук</button>' +
      '<button class="btn' + (state.showTime ? " on" : "") + '" type="button" data-act="time">Время</button></div>' +
      '<button class="card daily" type="button" data-act="daily"><b>Задача дня</b><br>' + NAMES[d.id] + ", ступень " + (d.level + 1) +
      (doneDaily ? " · уже решена" : " · одна на сегодня") + "</button>" +
      '<div class="games">' + card("logic", "Дома, дела, города и годы. Отметьте клетка за клеткой.") +
      card("sudoku", "Поле 6×6, затем 9×9. Карандаш, отмена, подсветка ошибок.") +
      card("kakuro", "Суммы по рядам. Цифры не повторяются. Клетки крупные.") +
      card("pattern", "Ряды, аналогии и фигуры. Правила не с первого взгляда.") + "</div>"
    );
  }
  function typeIcon(id) {
    if (id === "logic") return '<img src="assets/logic/house1.webp" alt="">';
    if (id === "sudoku" || id === "kakuro") return '<img class="wood-thumb" src="assets/logic/wood.webp" alt="">';
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="14" cy="24" r="6" fill="#2e5b2b"/><rect x="24" y="18" width="12" height="12" rx="2" fill="#c49a3c"/></svg>';
  }
  function card(id, text) {
    var total = levelCount(id);
    var n = state.done[id].filter(Boolean).length;
    var pct = Math.round(n / total * 100);
    return '<article class="game"><div class="game-top"><span class="game-ic">' + typeIcon(id) + '</span><div><b>' + NAMES[id] + "</b><span>" + text +
      '</span></div></div><div class="meter" aria-hidden="true"><i style="width:' + pct + '%"></i></div><em>Пройдено ' + n + " из " + total + "</em>" +
      '<button class="btn play" type="button" data-act="open" data-id="' + id + '">Играть</button>' + helpBtn(id) + "</article>";
  }
  function helpBtn(id) {
    return '<button class="help-link" type="button" data-act="help" data-id="' + id + '"><span class="q" aria-hidden="true">?</span> Как играть</button>';
  }
  function renderLevels() {
    var buttons = "";
    var next = 0;
    var done = 0;
    var found = false;
    var total = levelCount(view.id);
    for (var i = 0; i < total; i++) {
      var best = state.best[view.id + ":" + i];
      var solved = !!state.done[view.id][i];
      if (solved) done++;
      else if (!found) { next = i; found = true; }
      buttons += '<button class="lv' + (solved ? " done" : "") + '" type="button" data-act="level" data-n="' + i + '">' +
        (solved ? '<span class="star" aria-hidden="true">★</span>' : "") +
        (i + 1) + (best ? "<small>" + fmt(best) + "</small>" : "") + "</button>";
    }
    html(head(NAMES[view.id]) + ribbon(view.id) +
      '<div class="play-row"><button class="btn play" type="button" data-act="level" data-n="' + next + '">Играть</button>' + helpBtn(view.id) + "</div>" +
      '<div class="meter" aria-hidden="true"><i style="width:' + Math.round(done / total * 100) + '%"></i></div>' +
      '<p class="note">Ступень ' + (next + 1) + " из " + total + ". Время можно скрыть — лучшее всё равно запомнится.</p><div class=\"levels\">" + buttons + "</div>");
  }

  function start(id, level) {
    var puzzle = DATA[id][level];
    view = { name: id, id: id, level: level, hintsLeft: 3, t0: Date.now(), undo: [], notes: false, clue: "" };
    if (id === "logic") {
      view.mark = puzzle.cats.map(function (cat) { return cat.values.map(function () { return -1; }); });
      view.no = puzzle.cats.map(function (cat) { return cat.values.map(function () { return {}; }); });
      view.seen = {};
      view.pick = null;
      view.book = false;
    } else if (id === "sudoku") {
      view.grid = puzzle.givens.split("").map(Number);
      view.given = view.grid.map(function (n) { return n > 0; });
      view.pencil = view.grid.map(function () { return {}; });
      view.sel = 0;
      while (view.given[view.sel]) view.sel = (view.sel + 1) % view.grid.length;
    } else if (id === "kakuro") {
      view.grid = puzzle.solution.split("").map(function () { return 0; });
      view.sel = 0;
    } else if (id === "pattern") {
      view.hidden = {};
    }
    reveal();
  }
  function snapshot() {
    if (!view.undo) view.undo = [];
    view.undo.push(JSON.stringify({
      mark: view.mark, no: view.no, seen: view.seen, grid: view.grid, pencil: view.pencil, sel: view.sel, hidden: view.hidden
    }));
    if (view.undo.length > 40) view.undo.shift();
  }

  function phrases() { return window.LZPhrases; }
  function clueLine(c) { return phrases() ? phrases().phrase(c) : (c.text || ""); }
  function goalLine(cats) { return phrases() ? phrases().goalText(cats) : "Расселите жильцов по домам."; }
  function brokenClue(puzzle, c) {
    return phrases() && state.errors !== false && phrases().clueBroken(view.mark, puzzle.cats, c);
  }
  function occupant(ci, h) {
    if (!view.mark || !view.mark[ci]) return -1;
    for (var v = 0; v < view.mark[ci].length; v++) if (view.mark[ci][v] === h) return v;
    return -1;
  }
  function catIcon(id) {
    if (id === "name") return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2" fill="#1f3d20"/><path d="M5.5 19.5c1.1-3.2 3.4-4.8 6.5-4.8s5.4 1.6 6.5 4.8" fill="#1f3d20"/></svg>';
    if (id === "job") return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="11" rx="2" fill="#c49a3c"/><path d="M9 9V6.5h6V9" fill="none" stroke="#1f3d20" stroke-width="1.6"/></svg>';
    if (id === "city") return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10l8-6 8 6v10" fill="#f4ecd6" stroke="#1f3d20" stroke-width="1.5"/><rect x="10" y="13" width="4" height="7" fill="#c49a3c"/></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2" fill="#fffdf6" stroke="#1f3d20" stroke-width="1.5"/><path d="M4 9.5h16" stroke="#c49a3c" stroke-width="2"/><path d="M8 3.5v4M16 3.5v4" stroke="#1f3d20" stroke-width="1.5"/></svg>';
  }
  function housePic(h) {
    return '<img class="home-pic" src="assets/logic/house' + ((h % 5) + 1) + '.webp" alt="">';
  }
  function placeAt(ci, vi, h) {
    snapshot();
    view.mark[ci][vi] = h;
    if (view.no[ci][vi][h]) view.no[ci][vi][h] = false;
    for (var v = 0; v < view.mark[ci].length; v++) if (v !== vi && view.mark[ci][v] === h) view.mark[ci][v] = -1;
  }
  function forbidAt(ci, vi, h) {
    snapshot();
    if (view.mark[ci][vi] === h) view.mark[ci][vi] = -1;
    view.no[ci][vi][h] = !view.no[ci][vi][h];
  }
  function clearSlot(ci, h) {
    snapshot();
    for (var v = 0; v < view.mark[ci].length; v++) {
      if (view.mark[ci][v] === h) view.mark[ci][v] = -1;
      view.no[ci][v][h] = false;
    }
  }
  function streetHtml(puzzle, aim) {
    var houses = "";
    for (var h = 0; h < puzzle.n; h++) {
      var slots = puzzle.cats.map(function (cat, ci) {
        var who = occupant(ci, h);
        var nos = [];
        cat.values.forEach(function (val, vi) { if (view.no[ci][vi][h]) nos.push(val); });
        var aimed = aim && aim.ci === ci && aim.h === h;
        var open = view.pick && view.pick.ci === ci && view.pick.h === h;
        return '<button class="slot' + (aimed ? " aim" : "") + (open ? " on" : "") + '" type="button" data-act="slot" data-c="' + ci + '" data-h="' + h + '">' +
          '<span class="slot-k">' + catIcon(cat.id) + esc(cat.title) + "</span>" +
          '<span class="slot-v">' + (who >= 0 ? esc(cat.values[who]) : "?") + "</span>" +
          (nos.length ? '<span class="nos">' + nos.map(esc).join(" ") + "</span>" : "") +
          "</button>";
      }).join("");
      houses += '<div class="house"><span class="medal">' + (h + 1) + "</span>" + housePic(h) + slots + "</div>";
    }
    return '<div class="street n' + puzzle.n + '">' + houses + "</div>";
  }
  function clueCards(puzzle, tutorStep) {
    return '<div class="clue-row">' + puzzle.clues.map(function (c, i) {
      var cls = "clue-card";
      if (view.seen && view.seen[i]) cls += " seen";
      if (brokenClue(puzzle, c)) cls += " bad";
      if (tutorStep && tutorStep.clue === i) cls += " on";
      var mark = view.seen && view.seen[i] ? "✓ " : "";
      return '<button class="' + cls + '" type="button" data-act="clue-seen" data-n="' + i + '">' + mark + esc(clueLine(c)) + "</button>";
    }).join("") + "</div>";
  }
  function pickerHtml(puzzle) {
    if (!view.pick) return "";
    var ci = view.pick.ci, h = view.pick.h;
    var cat = puzzle.cats[ci];
    var chips = cat.values.map(function (val, vi) {
      var where = view.mark[ci][vi];
      var here = where === h;
      var note = here ? "здесь" : (where >= 0 ? "дом " + (where + 1) : "");
      var crossed = view.no[ci][vi][h];
      return '<button class="choice' + (here ? " on" : "") + (crossed ? " no" : "") + '" type="button" data-act="pick-val" data-v="' + vi + '">' +
        esc(val) + (note ? "<small>" + note + "</small>" : "") + "</button>";
    }).join("");
    return '<div class="sheet picker" data-act="picker-close" role="dialog" aria-label="Выбор для дома">' +
      '<div class="sheet-card"><div class="sheet-body"><h2>' + esc(cat.title) + " · дом " + (h + 1) + "</h2>" +
      '<div class="gold"></div><div class="pick-list">' + chips + "</div></div>" +
      '<div class="sheet-foot">' +
      '<button class="btn' + (view.pick.noMode ? " on" : "") + '" type="button" data-act="slot-no">Точно не здесь</button>' +
      '<button class="btn" type="button" data-act="slot-clear">Очистить</button>' +
      '<button class="btn help-wide" type="button" data-act="picker-close">Закрыть</button></div></div></div>';
  }
  function renderLogic() {
    if (view.book) return renderNotebook();
    var p = DATA.logic[view.level];
    html(head("Улица · " + (view.level + 1) + " из 15") + ribbon("logic") + helpBtn("logic") + tools() +
      '<p class="aim-line">' + esc(goalLine(p.cats)) + "</p>" +
      streetHtml(p, null) +
      clueCards(p, null) +
      '<p class="msg">' + esc(view.clue || "Нажмите слот и выберите жильца.") + "</p>" +
      '<button class="btn gold" type="button" data-act="check">Проверить</button>' +
      pickerHtml(p));
  }
  function renderNotebook() {
    var p = DATA.logic[view.level];
    var cols = p.n;
    var body = p.cats.map(function (cat, ci) {
      var rows = cat.values.map(function (val, vi) {
        var cells = "";
        for (var h = 0; h < p.n; h++) {
          var cls = "cell";
          if (view.mark[ci][vi] === h) cls += " yes";
          else if (view.no[ci][vi][h]) cls += " no";
          cells += '<button class="' + cls + '" type="button" data-act="logic" data-c="' + ci + '" data-v="' + vi + '" data-h="' + h + '">' +
            (view.mark[ci][vi] === h ? "✓" : view.no[ci][vi][h] ? "✗" : "") + "</button>";
        }
        return "<div>" + val + "</div>" + cells;
      }).join("");
      return '<div class="group"><h3>' + esc(cat.title) + '</h3><div class="grid logic-grid" style="grid-template-columns:92px repeat(' + cols + ',1fr)">' +
        '<div></div>' + rangeLabels(p.n) + rows + "</div></div>";
    }).join("");
    html(head((view.level + 1) + " из 15") + helpBtn("logic") + tools() +
      '<div class="card clues"><ol>' + p.clues.map(function (c) { return "<li>" + esc(c.text) + "</li>"; }).join("") + "</ol></div>" +
      '<p class="msg">' + esc(view.clue || "Пусто → ✓ → ✗. В каждом ряду одна галочка.") + "</p>" + body +
      '<button class="btn gold" type="button" data-act="check">Проверить</button>');
  }
  function rangeLabels(n) {
    var s = "";
    for (var i = 1; i <= n; i++) s += '<div class="msg">Дом ' + i + "</div>";
    return s;
  }
  function renderSudoku() {
    var p = DATA.sudoku[view.level];
    var n = p.size;
    var sr = (view.sel / n) | 0, sc = view.sel % n;
    var selVal = view.grid[view.sel];
    var cells = view.grid.map(function (v, i) {
      var r = (i / n) | 0, c = i % n;
      var cls = "cell" + (view.given[i] ? " given" : " typed") + (view.sel === i ? " on" : "");
      if (c % p.bc === p.bc - 1 && c !== n - 1) cls += " block-r";
      if (r % p.br === p.br - 1 && r !== n - 1) cls += " block-b";
      if ((((r / p.br) | 0) + ((c / p.bc) | 0)) % 2) cls += " shade";
      var sameBlock = ((r / p.br) | 0) === ((sr / p.br) | 0) && ((c / p.bc) | 0) === ((sc / p.bc) | 0);
      if (i !== view.sel && (r === sr || c === sc || sameBlock)) cls += " peer";
      if (selVal && v === selVal) cls += " same";
      if (state.errors !== false && v && conflict(i, v, n, p.br, p.bc)) cls += " bad";
      if (view.flash === i) cls += " pop";
      var inner = v ? String(v) : noteText(view.pencil[i]);
      return '<button class="' + cls + '" type="button" data-act="cell" data-n="' + i + '"' + (view.given[i] ? " disabled" : "") + ">" + inner + "</button>";
    }).join("");
    view.flash = null;
    var pad = "";
    for (var d = 1; d <= n; d++) pad += '<button type="button" data-act="digit" data-n="' + d + '">' + d + "</button>";
    pad += '<button type="button" data-act="digit" data-n="0">×</button>';
    var blockNote = n === 6 ? "Блок — 2 строки на 3 столбца, между толстыми линиями." : "Блок — квадрат 3×3 между толстыми линиями.";
    html(head(n + "×" + n + " · " + (view.level + 1) + " / 15") + ribbon("sudoku") + helpBtn("sudoku") + tools() +
      '<p class="msg">' + esc(view.clue || blockNote) + "</p>" +
      '<div class="wood"><div class="sudo s' + n + '" style="grid-template-columns:repeat(' + n + ',1fr)">' + cells + "</div></div>" +
      '<div class="pad">' + pad + "</div>");
  }
  function noteText(map) {
    var list = [];
    Object.keys(map).forEach(function (k) { if (map[k]) list.push(k); });
    if (!list.length) return "";
    return '<span class="notes">' + list.join(" ") + "</span>";
  }
  function conflict(i, v, n, br, bc) {
    var r = (i / n) | 0, c = i % n, k, rr, cc;
    for (k = 0; k < n; k++) {
      if (k !== c && view.grid[r * n + k] === v) return true;
      if (k !== r && view.grid[k * n + c] === v) return true;
    }
    var r0 = ((r / br) | 0) * br, c0 = ((c / bc) | 0) * bc;
    for (rr = 0; rr < br; rr++) for (cc = 0; cc < bc; cc++) {
      var j = (r0 + rr) * n + c0 + cc;
      if (j !== i && view.grid[j] === v) return true;
    }
    return false;
  }
  function renderKakuro() {
    var p = DATA.kakuro[view.level];
    var lines = p.runs.map(function (run) {
      var a = run.cells[0], b = run.cells[1];
      var across = a[0] === b[0];
      return "<li>" + (across ? "Вправо" : "Вниз") + " от ряда " + (a[0] + 1) + ", столбца " + (a[1] + 1) +
        ": сумма <b>" + run.sum + "</b>, клеток " + run.idx.length + ".</li>";
    }).join("");
    var H = p.h + 1, W = p.w + 1, grid = [], rr, cc;
    for (rr = 0; rr < H; rr++) {
      grid[rr] = [];
      for (cc = 0; cc < W; cc++) grid[rr][cc] = { across: 0, down: 0, white: -1 };
    }
    for (var wi = 0; wi < p.whites.length; wi++) grid[p.whites[wi][0] + 1][p.whites[wi][1] + 1].white = wi;
    p.runs.forEach(function (run) {
      var a = run.cells[0], b = run.cells[1];
      if (a[0] === b[0]) grid[a[0] + 1][a[1]].across = run.sum;
      else grid[a[0]][a[1] + 1].down = run.sum;
    });
    var cells = "";
    for (rr = 0; rr < H; rr++) {
      for (cc = 0; cc < W; cc++) {
        var cell = grid[rr][cc];
        if (cell.white >= 0) {
          cells += '<button class="cell' + (view.sel === cell.white ? " on" : "") + '" type="button" data-act="kcell" data-n="' + cell.white + '">' +
            (view.grid[cell.white] || "") + "</button>";
        } else if (cell.across && cell.down) {
          cells += '<div class="ksum both"><b class="kd">' + cell.down + '</b><b class="ka">' + cell.across + "</b></div>";
        } else if (cell.across || cell.down) {
          cells += '<div class="ksum one"><b>' + (cell.across || cell.down) + "</b></div>";
        } else cells += '<div class="ksum empty"></div>';
      }
    }
    var pad = "";
    for (var d = 1; d <= 9; d++) pad += '<button type="button" data-act="kdigit" data-n="' + d + '">' + d + "</button>";
    pad += '<button type="button" data-act="kdigit" data-n="0">×</button>';
    html(head("Какуро · " + (view.level + 1) + " / 15") + ribbon("kakuro") + helpBtn("kakuro") + tools() +
      '<div class="card clues"><ol>' + lines + "</ol></div>" +
      '<p class="msg">' + esc(view.clue || "Цифры от 1 до 9, в одном ряду без повторов.") + "</p>" +
      '<div class="wood"><div class="grid kgrid" style="grid-template-columns:repeat(' + (p.w + 1) + ',1fr)">' + cells + "</div></div>" +
      '<div class="pad">' + pad + "</div>" +
      '<button class="btn gold" type="button" data-act="check">Проверить</button>');
  }
  function renderPattern() {
    var p = DATA.pattern[view.level];
    var body = "";
    if (p.kind === "series") {
      body = '<div class="chips">' + p.seq.map(function (n) { return '<span class="chip">' + n + "</span>"; }).join("") + '<span class="chip">?</span></div>';
    } else if (p.kind === "analogy") {
      body = '<h2>' + esc(p.left) + " : " + esc(p.pair) + " = " + esc(p.right) + " : ?</h2>";
    } else {
      var boxes = p.cells.map(fig).join("") + '<span class="figbox">?</span>';
      body = '<div class="matrix">' + boxes + "</div>";
    }
    var choices = p.choices.map(function (c, i) {
      if (view.hidden[i]) return "";
      var label = p.kind === "matrix" ? fig(c) : esc(c);
      return '<button class="choice" type="button" data-act="pick" data-n="' + i + '">' + label + "</button>";
    }).join("");
    html(head((view.level + 1) + " из " + levelCount("pattern")) + helpBtn("pattern") + tools() + body + '<p class="msg">' + esc(view.clue || "") + "</p>" + choices);
  }
  function leafs() {
    var s = "";
    for (var i = 0; i < 14; i++) s += "<i></i>";
    return s;
  }
  function renderWin() {
    var best = state.best[bestKey()];
    html(head("Верно") + '<div class="burst" aria-hidden="true">' + leafs() + '</div><div class="card win"><h2>' + NAMES[view.id] + ", ступень " + (view.level + 1) + "</h2>" +
      '<p class="why">' + esc(view.why || "Решение сходится.") + "</p>" +
      "<p>Время: " + fmt(view.spent || 0) + (best ? ". Лучшее: " + fmt(best) : "") + ".</p>" +
      '<p id="lg-reward">' + esc(view.reward || "") + "</p>" +
      shareButton() +
      '<button class="btn gold" type="button" data-act="next">Дальше</button></div>');
  }

  function act(name, node) {
    if (name === "sound") { state.sound = !state.sound; persist(); render(); return; }
    if (name === "time") { state.showTime = !state.showTime; persist(); render(); return; }
    if (name === "errors") { state.errors = !state.errors; persist(); render(); return; }
    if (name === "notes") { view.notes = !view.notes; render(); return; }
    if (name === "back") {
      if (view.name === "tutor-offer") { view = { name: "hub" }; render(); return; }
      if (view.name === "tutor") {
        var pendingBack = view.pending;
        if (tutorSeen()) { leaveTutor(null); return; }
        view = { name: "tutor-offer", pending: pendingBack };
        if (L() && L().current && L().current() !== "logic-intro") L().go("logic-intro");
        else render();
        return;
      }
      if (view.name === "levels") { view = { name: "hub" }; render(); return; }
      if (view.name === "hub") { if (L()) L().go("brain"); return; }
      var backId = view.id;
      view = { name: "levels", id: backId };
      if (L() && L().current && L().current() !== "logic-intro") L().go("logic-intro");
      else render();
      return;
    }
    if (name === "help") { view.help = node.getAttribute("data-id") || view.id || "logic"; render(); return; }
    if (name === "help-close") { view.help = null; render(); return; }
    if (name === "tutor-go") { startTutorFromHere(); return; }
    if (name === "tutor-start") { var pendingStart = view.pending; openTutor(pendingStart); return; }
    if (name === "tutor-skip") { leaveTutor("skip"); return; }
    if (name === "tutor-next") { tutorNext(); return; }
    if (name === "tutor-cell") { tapTutor(node); return; }
    if (name === "book") { view.book = !view.book; view.pick = null; render(); return; }
    if (name === "slot") { openSlot(+node.getAttribute("data-c"), +node.getAttribute("data-h")); return; }
    if (name === "pick-val") { chooseChip(+node.getAttribute("data-v")); return; }
    if (name === "slot-no") { if (view.pick) { view.pick.noMode = !view.pick.noMode; render(); } return; }
    if (name === "slot-clear") { if (view.pick) { clearSlot(view.pick.ci, view.pick.h); view.pick = null; } render(); return; }
    if (name === "picker-close") { view.pick = null; render(); return; }
    if (name === "clue-seen") {
      var idx = node.getAttribute("data-n");
      view.seen = view.seen || {};
      view.seen[idx] = !view.seen[idx];
      render();
      return;
    }
    if (name === "open") {
      var openId = node.getAttribute("data-id");
      if (openId === "logic" && gateLogic({ kind: "levels", id: openId })) return;
      view = { name: "levels", id: openId }; render(); return;
    }
    if (name === "daily") {
      var d = dailyRef();
      if (d.id === "logic" && gateLogic({ kind: "start", id: d.id, level: d.level })) return;
      start(d.id, d.level); return;
    }
    if (name === "level") { start(view.id, +node.getAttribute("data-n")); return; }
    if (name === "undo") return undo();
    if (name === "hint") return hint();
    if (name === "logic") return tapLogic(node);
    if (name === "cell") { view.sel = +node.getAttribute("data-n"); render(); return; }
    if (name === "digit") return putDigit(+node.getAttribute("data-n"));
    if (name === "kcell") { view.sel = +node.getAttribute("data-n"); render(); return; }
    if (name === "kdigit") return putKakuro(+node.getAttribute("data-n"));
    if (name === "check") return check();
    if (name === "pick") return pick(+node.getAttribute("data-n"));
    if (name === "next") {
      if (view.level < levelCount(view.id) - 1) start(view.id, view.level + 1);
      else { var id = view.id; view = { name: "levels", id: id }; if (L()) L().go("logic-intro"); else render(); }
      return;
    }
    if (name === "share") share();
  }
  function undo() {
    if (!view.undo || !view.undo.length) return;
    var prev = JSON.parse(view.undo.pop());
    ["mark", "no", "seen", "grid", "pencil", "sel", "hidden"].forEach(function (k) { if (prev[k] != null) view[k] = prev[k]; });
    render();
  }
  function tapLogic(node) {
    snapshot();
    var ci = +node.getAttribute("data-c"), vi = +node.getAttribute("data-v"), h = +node.getAttribute("data-h");
    if (view.mark[ci][vi] === h) { view.mark[ci][vi] = -1; view.no[ci][vi][h] = true; }
    else if (view.no[ci][vi][h]) view.no[ci][vi][h] = false;
    else {
      view.mark[ci][vi] = h;
      for (var v = 0; v < view.mark[ci].length; v++) if (v !== vi && view.mark[ci][v] === h) view.mark[ci][v] = -1;
    }
    render();
  }
  function putDigit(n) {
    if (view.given[view.sel]) return;
    snapshot();
    if (view.notes && n) {
      view.pencil[view.sel][n] = !view.pencil[view.sel][n];
      view.grid[view.sel] = 0;
    } else {
      view.grid[view.sel] = n;
      view.pencil[view.sel] = {};
      if (n) { view.flash = view.sel; moveSel(); }
    }
    if (n && view.grid.every(function (v, i) { return view.given[i] || v; }) && view.grid.every(Boolean)) {
      var sol = DATA.sudoku[view.level].solution;
      if (view.grid.join("") === sol) return win("Все цифры встали по правилам поля.");
    }
    render();
  }
  function moveSel() {
    var n = view.grid.length, i = view.sel;
    for (var k = 0; k < n; k++) {
      i = (i + 1) % n;
      if (!view.given[i] && !view.grid[i]) { view.sel = i; return; }
    }
  }
  function putKakuro(n) {
    snapshot();
    view.grid[view.sel] = n;
    render();
  }
  function check() {
    if (view.id === "logic") {
      var p = DATA.logic[view.level];
      for (var ci = 0; ci < p.cats.length; ci++) {
        for (var vi = 0; vi < p.cats[ci].values.length; vi++) {
          if (view.mark[ci][vi] !== p.solution[ci][vi]) {
            view.clue = "Пока не сходится. Кто-то стоит не в том доме.";
            tone(false); render(); return;
          }
        }
      }
      return win("Каждое имя, дело, город и год стоят в своём доме.");
    }
    if (view.id === "kakuro") {
      var pk = DATA.kakuro[view.level];
      if (view.grid.join("") !== pk.solution) {
        view.clue = "Сумма или повтор цифры ещё не сходятся.";
        tone(false); render(); return;
      }
      return win("Суммы сошлись, цифры в рядах не повторяются.");
    }
  }
  function hint() {
    if (!view.hintsLeft) { toast("Подсказки на этой ступени кончились"); return; }
    snapshot();
    view.hintsLeft--;
    if (view.id === "logic") {
      var p = DATA.logic[view.level];
      for (var ci = 0; ci < p.cats.length; ci++) for (var vi = 0; vi < p.n; vi++) {
        if (view.mark[ci][vi] !== p.solution[ci][vi]) {
          view.mark[ci][vi] = p.solution[ci][vi];
          var hh = view.mark[ci][vi];
          for (var vv = 0; vv < view.mark[ci].length; vv++) if (vv !== vi && view.mark[ci][vv] === hh) view.mark[ci][vv] = -1;
          view.clue = "Один слот заполнен. Это бесплатно для счёта.";
          tone(true); render(); return;
        }
      }
    } else if (view.id === "sudoku") {
      var sol = DATA.sudoku[view.level].solution.split("").map(Number);
      for (var i = 0; i < sol.length; i++) if (view.grid[i] !== sol[i]) {
        view.grid[i] = sol[i];
        view.given[i] = true;
        view.pencil[i] = {};
        view.clue = "Одна цифра открыта.";
        tone(true); render(); return;
      }
    } else if (view.id === "kakuro") {
      var ks = DATA.kakuro[view.level].solution.split("").map(Number);
      for (var j = 0; j < ks.length; j++) if (view.grid[j] !== ks[j]) {
        view.grid[j] = ks[j];
        view.clue = "Одна цифра открыта.";
        tone(true); render(); return;
      }
    } else if (view.id === "pattern") {
      var choices = DATA.pattern[view.level].choices;
      var ans = DATA.pattern[view.level].answer;
      for (var c = 0; c < choices.length; c++) if (c !== ans && !view.hidden[c]) {
        view.hidden[c] = true;
        view.clue = "Один неверный ответ убран.";
        tone(true); render(); return;
      }
    }
    render();
  }
  function pick(n) {
    var p = DATA.pattern[view.level];
    if (n === p.answer) win(p.why);
    else { tone(false); view.clue = "Не то. Очки не снимаются."; render(); }
  }
  function variantOf(id, level) {
    if (id === "logic") return level < 8 ? "lg4" : "lg5";
    if (id === "sudoku") return level < 6 ? "sd6" : "sd9";
    if (id === "kakuro") return "kak";
    return level < 8 ? "pat" : "pth";
  }
  function xpWord(n) {
    return n + " " + (L() ? L().plural(n, "опыт", "опыта", "опыта") : "опыта");
  }
  function win(why) {
    tone(true);
    var spent = elapsed();
    var daily = dailyRef();
    var isDaily = daily.id === view.id && daily.level === view.level;
    view.spent = spent;
    view.why = why;
    view.wasDaily = isDaily;
    state.done[view.id][view.level] = true;
    var key = bestKey();
    if (!state.best[key] || spent < state.best[key]) state.best[key] = spent;
    if (isDaily) {
      state.daily = dayStamp();
      state.dailyId = daily.id + ":" + daily.level;
    }
    persist();
    var reward = { coins: 0, xp: 0, daily: 0, streak: 1, already: false };
    if (window.LZFarm && LZFarm.onLogic) reward = LZFarm.onLogic(variantOf(view.id, view.level), isDaily) || reward;
    var bits = [];
    if (reward.coins && L()) bits.push("+" + reward.coins + " " + L().plural(reward.coins, "монета", "монеты", "монет"));
    if (reward.xp) bits.push("+" + xpWord(reward.xp));
    if (reward.daily && L()) bits.push("задача дня +" + reward.daily + " " + L().plural(reward.daily, "монета", "монеты", "монет"));
    var streak = "Серия " + reward.streak + " " + (L() ? L().plural(reward.streak, "день", "дня", "дней") : "дн.");
    view.reward = bits.length ? "В огород: " + bits.join(", ") + ". " + streak : "Бонус этого вида сегодня уже получен. " + streak;
    toast(view.reward);
    view.name = "win";
    reveal();
  }
  function dayStamp() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function shareButton() {
    if (!view.wasDaily || !window.Platform || !Platform.offerNow) return "";
    var offer = Platform.offerNow();
    if (!offer || offer.mode === "hidden") return "";
    var label = offer.mode === "copy" ? "Скопировать задачу" : "Поделиться задачей дня";
    return '<button class="btn gold" type="button" data-act="share">' + label + "</button>";
  }
  function share() {
    var text = "Задача дня в «Лаборатории здоровья»: " + (NAMES[view.id] || "логическая задача") + ", ступень " + ((view.level || 0) + 1) + ".";
    var offer = (window.Platform && Platform.offerNow) ? Platform.offerNow() : { mode: "system" };
    if (!offer || offer.mode === "hidden" || !(window.Platform && Platform.share)) {
      toast("Здесь поделиться не получится.");
      return;
    }
    toast(offer.mode === "copy" ? "Копируем текст…" : "Открываем окно, чтобы поделиться…");
    Platform.share(text).then(function (r) {
      if (r === "shared") toast("Готово. Можно отправить друзьям.");
      else if (r === "copied") toast("Скопировано");
      else if (r === "cancelled") toast("Окно закрыто. Поделиться можно позже.");
      else toast("Не получилось поделиться. Попробуйте ещё раз.");
    });
  }

  function tutorSeen() { return state.tutorLogic === "done" || state.tutorLogic === "skip"; }
  function isPuzzle(v) {
    return v && !v.tutor && (v.name === "logic" || v.name === "sudoku" || v.name === "kakuro" || v.name === "pattern");
  }
  function gateLogic(pending) {
    if (tutorSeen()) return false;
    view = { name: "tutor-offer", pending: pending };
    reveal();
    return true;
  }
  function blankGrid(p) {
    return {
      mark: p.cats.map(function (cat) { return cat.values.map(function () { return -1; }); }),
      no: p.cats.map(function (cat) { return cat.values.map(function () { return {}; }); })
    };
  }
  function openTutor(pending) {
    var p = DATA.tutorial;
    var grids = blankGrid(p);
    view = {
      name: "tutor", id: "logic", tutor: true, step: 0, note: "", help: null,
      pending: pending || { kind: "levels", id: "logic" },
      mark: grids.mark, no: grids.no, seen: {}, pick: null, book: false, undo: []
    };
    reveal();
  }
  function startTutorFromHere() {
    var pending = view.pending || { kind: "levels", id: "logic" };
    if (isPuzzle(view)) {
      view.help = null;
      parked = view;
    }
    openTutor(pending);
  }
  function leaveTutor(flag) {
    if (flag) { state.tutorLogic = flag; persist(); }
    var pending = view.pending;
    var back = parked;
    parked = null;
    if (back) { view = back; reveal(); return; }
    if (pending && pending.kind === "start") { start(pending.id, pending.level); return; }
    view = { name: "levels", id: (pending && pending.id) || "logic" };
    if (L() && L().current && L().current() !== "logic-intro") L().go("logic-intro");
    else render();
  }
  function tutorAction() {
    var steps = DATA.tutorial.steps;
    if (view.step <= 0 || view.step > steps.length) return null;
    return steps[view.step - 1];
  }
  function cellReady(step) {
    if (!step || step.ci == null) return true;
    if (step.kind === "yes") return view.mark[step.ci][step.vi] === step.h;
    if (step.kind === "no") return !!view.no[step.ci][step.vi][step.h];
    return false;
  }
  function tutorSay(step) {
    if (!step) return TUTOR_INTRO;
    var base = TUTOR_SAY[DATA.tutorial.steps.indexOf(step)] || "";
    if (cellReady(step)) {
      return step.kind === "no" ? "Пометка «точно нет» стоит. Нажмите «Дальше»." : "Жилец на месте. Нажмите «Дальше».";
    }
    return base;
  }
  function tutorLeaveLabel() {
    if (parked) return "Вернуться к задаче";
    if (view.pending && view.pending.kind === "start") return "К задаче";
    return "К ступеням";
  }
  function tutorNext() {
    var steps = DATA.tutorial.steps;
    if (view.step > steps.length) { leaveTutor("done"); return; }
    var step = tutorAction();
    if (step && !cellReady(step)) {
      view.note = step.kind === "no"
        ? "Откройте подсвеченный слот, включите «Точно не здесь» и выберите фишку."
        : "Откройте подсвеченный слот и выберите фишку.";
      tone(false);
      render();
      return;
    }
    view.note = "";
    view.pick = null;
    view.step++;
    if (view.step > steps.length) tone(true);
    render();
  }
  function tapTutor(node) {
    var step = tutorAction();
    if (!step) {
      view.note = "Прочитайте шаг и нажмите «Дальше».";
      render();
      return;
    }
    var ci = +node.getAttribute("data-c"), vi = +node.getAttribute("data-v"), h = +node.getAttribute("data-h");
    if (ci !== step.ci || vi !== step.vi || h !== step.h) {
      view.note = "Сейчас нужна подсвеченная клетка.";
      tone(false);
      render();
      return;
    }
    if (view.mark[ci][vi] === h) { view.mark[ci][vi] = -1; view.no[ci][vi][h] = true; }
    else if (view.no[ci][vi][h]) view.no[ci][vi][h] = false;
    else {
      view.mark[ci][vi] = h;
      for (var v = 0; v < view.mark[ci].length; v++) if (v !== vi && view.mark[ci][v] === h) view.mark[ci][v] = -1;
    }
    view.note = "";
    if (cellReady(step)) tone(true);
    render();
  }
  function renderOffer() {
    html('<h1>Как устроена улица</h1><div class="gold"></div>' +
      '<div class="card"><p>Три дома. Под каждым — имя и дело. За минуту можно разобрать короткий пример: как поселить жильца и как отметить «точно не здесь».</p>' +
      '<button class="btn gold" type="button" data-act="tutor-start">Пройти обучение (1 минута)</button>' +
      '<button class="btn help-wide" type="button" data-act="tutor-skip">Пропустить</button>' +
      '<button class="btn" type="button" data-act="back">← Назад</button></div>');
  }
  function renderTutor() {
    var p = DATA.tutorial;
    var steps = p.steps;
    var done = view.step > steps.length;
    var step = tutorAction();
    var say = done ? TUTOR_DONE : tutorSay(step);
    var progress = done ? "Готово" : (view.step === 0 ? "Короткий пример" : "Шаг " + view.step + " из " + steps.length);
    var aim = step && !done ? { ci: step.ci, h: step.h } : null;
    var ready = done || !step || cellReady(step);
    var label = done ? tutorLeaveLabel() : "Дальше";
    html('<div class="top"><button class="btn" type="button" data-act="back">← Назад</button><b>Обучение</b></div>' +
      '<p class="msg">' + progress + "</p>" +
      '<p class="aim-line">' + esc(goalLine(p.cats)) + "</p>" +
      streetHtml(p, aim) +
      clueCards(p, step) +
      '<div class="step">' + esc(say) + "</div>" +
      (view.note ? '<p class="msg">' + esc(view.note) + "</p>" : "") +
      '<button class="btn ' + (ready ? "gold" : "help-wide") + '" type="button" data-act="tutor-next">' + label + "</button>" +
      pickerHtml(p));
  }
  function openSlot(ci, h) {
    if (view.tutor) {
      var step = tutorAction();
      if (!step || step.ci !== ci || step.h !== h) {
        view.note = "Сейчас нужен подсвеченный слот.";
        tone(false);
        render();
        return;
      }
    }
    view.pick = { ci: ci, h: h, noMode: !!(view.tutor && tutorAction() && tutorAction().kind === "no") };
    view.note = "";
    render();
  }
  function chooseChip(vi) {
    if (!view.pick) return;
    var pick = view.pick;
    if (view.tutor) {
      var step = tutorAction();
      if (!step || step.vi !== vi || step.ci !== pick.ci || step.h !== pick.h) {
        view.note = "Сейчас нужна другая фишка.";
        tone(false);
        render();
        return;
      }
      if (step.kind === "no" && !pick.noMode) {
        view.note = "Сначала нажмите «Точно не здесь».";
        tone(false);
        render();
        return;
      }
    }
    if (pick.noMode) forbidAt(pick.ci, vi, pick.h);
    else placeAt(pick.ci, vi, pick.h);
    if (!view.tutor || cellReady(tutorAction())) view.pick = null;
    if (view.tutor && cellReady(tutorAction())) tone(true);
    render();
  }
  function exampleHtml(kind) {
    if (kind === "sudoku") {
      return '<div class="ex"><div class="ex-row" aria-hidden="true"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span class="gap">6</span></div>' +
        "<p class=\"ex-cap\">Строка из шести клеток. Пять цифр уже есть, шестая — та, которой не хватает.</p></div>";
    }
    if (kind === "kakuro") {
      return '<div class="ex"><div class="ex-kak" aria-hidden="true"><b>сумма 4</b><span>1</span><span>3</span></div>' +
        "<p class=\"ex-cap\">Две разные цифры дают 4. Здесь это 1 и 3.</p></div>";
    }
    return "";
  }
  function ruleBlock(key, first) {
    var rule = RULES[key];
    var lis = rule.points.map(function (point) { return "<li>" + esc(point) + "</li>"; }).join("");
    var title = first
      ? '<h2 id="help-title" tabindex="-1">' + esc(rule.title) + '</h2><div class="gold"></div>'
      : "<h2>" + esc(rule.title) + "</h2>";
    return "<section>" + title + '<ul class="rules">' + lis + "</ul>" + exampleHtml(rule.example) + "</section>";
  }
  function helpSheet() {
    var id = RULES[view.help] ? view.help : "logic";
    var order = [id].concat(["logic", "sudoku", "kakuro", "pattern"].filter(function (key) { return key !== id; }));
    var buttons = BUTTON_RULES.map(function (point) { return "<li>" + esc(point) + "</li>"; }).join("");
    return '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="help-title" data-act="help-close">' +
      '<div class="sheet-card"><div class="sheet-body">' + ruleBlock(order[0], true) +
      "<h2>Кнопки</h2>" + '<ul class="rules">' + buttons + "</ul>" +
      "<h2>Другие виды</h2>" + order.slice(1).map(function (key) { return ruleBlock(key, false); }).join("") +
      '</div><div class="sheet-foot">' +
      '<button class="btn gold" type="button" data-act="tutor-go">Пройти обучение (1 минута)</button>' +
      '<button class="btn help-wide" type="button" data-act="help-close">Закрыть</button></div></div></div>';
  }

  function onShow(name) {
    if (name !== "logic-intro" && name !== "logic" && name !== "logic-result") {
      document.body.classList.remove("lg-street", "lg-desk", "lg-play");
      return;
    }
    if (name === "logic-intro") {
      if (view.name === "win" && view.id) view = { name: "levels", id: view.id };
      else if (view.name === "tutor" && !tutorSeen()) view = { name: "tutor-offer", pending: view.pending || { kind: "levels", id: "logic" } };
      else if (view.name === "logic" || view.name === "sudoku" || view.name === "kakuro" || view.name === "pattern") view = { name: "levels", id: view.id || "logic" };
      else if (view.name !== "levels" && view.name !== "tutor-offer") view = { name: "hub" };
    }
    render();
  }
  function reloadProgress() { state = load(); }
  function closeSheet() {
    if (!view.help) return false;
    view.help = null;
    render();
    return true;
  }
  if (window.LZBrain) LZBrain.register({
    id: "logic",
    n: "Логические задачи",
    d: "Таблицы, судоку, какуро и ряды",
    screen: "logic-intro",
    status: function () {
      var n = 0;
      ["logic", "sudoku", "kakuro", "pattern"].forEach(function (id) { n += (state.done[id] || []).filter(Boolean).length; });
      var farm = window.LZFarm && LZFarm.brainStatus ? LZFarm.brainStatus("logic") : "";
      var all = levelCount("logic") + levelCount("sudoku") + levelCount("kakuro") + levelCount("pattern");
      return "Пройдено " + n + " из " + all + (farm ? ". " + farm : "");
    },
    title: function () { return null; },
    onShow: onShow
  });
  window.LZLogic = { reloadProgress: reloadProgress, closeSheet: closeSheet };
  pullCloud(function () {});
})();
