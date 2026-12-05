/* Человеческие формулировки подсказок логической таблицы. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LZPhrases = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var FROM = {
    "Казань": "Казани", "Тверь": "Твери", "Псков": "Пскова", "Омск": "Омска",
    "Вологда": "Вологды", "Рязань": "Рязани", "Томск": "Томска", "Пермь": "Перми",
    "Муром": "Мурома", "Кострома": "Костромы", "Пенза": "Пензы", "Курск": "Курска",
    "Орёл": "Орла", "Тамбов": "Тамбова", "Брянск": "Брянска"
  };
  var HOUSE = ["первом", "втором", "третьем", "четвёртом", "пятом"];
  var FEM = { "Анна": 1, "Лариса": 1, "Вера": 1, "Полина": 1, "Дина": 1, "Софья": 1, "Нина": 1, "Инга": 1 };
  function settled(name) { return FEM[name] ? "поселилась" : "поселился"; }

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function pair(clue) {
    var a = { cat: clue.a[0], val: clue.a[1] };
    var b = clue.b ? { cat: clue.b[0], val: clue.b[1] } : null;
    return { a: a, b: b };
  }
  function ofCat(parts, cat) {
    for (var i = 0; i < parts.length; i++) if (parts[i] && parts[i].cat === cat) return parts[i];
    return null;
  }
  function subject(part) {
    if (!part) return "";
    if (part.cat === "name") return part.val;
    if (part.cat === "job") return cap(part.val);
    if (part.cat === "city") return "Человек из " + (FROM[part.val] || part.val);
    if (part.cat === "year") return "Человек, поселившийся в " + part.val + " году";
    return part.val;
  }
  function lowerSubject(part) {
    var s = subject(part);
    if (part && part.cat === "name") return s;
    return s.charAt(0).toLowerCase() + s.slice(1);
  }
  function lives(part) {
    if (!part) return "";
    if (part.cat === "name") return "живёт " + part.val;
    if (part.cat === "job") return "живёт " + part.val;
    if (part.cat === "city") return "живёт человек из " + (FROM[part.val] || part.val);
    if (part.cat === "year") return "человек поселился в " + part.val + " году";
    return "живёт " + part.val;
  }

  function phrase(clue) {
    if (!clue || !clue.a) return "";
    var p = pair(clue);
    var a = p.a, b = p.b;
    if (clue.k === "at") return subject(a) + " живёт в " + (HOUSE[clue.h] || (clue.h + 1)) + " доме.";
    if (clue.k === "same" && b) return samePhrase(a, b);
    if (clue.k === "imm" && b) return subject(a) + " живёт сразу слева от дома, где " + lives(b) + ".";
    if (clue.k === "next" && b) return subject(a) + " и " + lowerSubject(b) + " живут в соседних домах.";
    if (clue.k === "left" && b) return subject(a) + " живёт левее, чем " + lowerSubject(b) + ".";
    if (clue.k === "not" && b) return subject(a) + " живёт не там, где " + lives(b) + ".";
    return clue.text || "";
  }

  function samePhrase(a, b) {
    var parts = [a, b];
    var name = ofCat(parts, "name");
    var job = ofCat(parts, "job");
    var city = ofCat(parts, "city");
    var year = ofCat(parts, "year");
    if (name && job) return name.val + " — " + job.val + ".";
    if (name && city) return name.val + " родом из " + (FROM[city.val] || city.val) + ".";
    if (name && year) return name.val + " " + settled(name.val) + " в " + year.val + " году.";
    if (job && city) return cap(job.val) + " родом из " + (FROM[city.val] || city.val) + ".";
    if (job && year) return cap(job.val) + " поселился в " + year.val + " году.";
    if (city && year) return "Тот, кто из " + (FROM[city.val] || city.val) + ", поселился в " + year.val + " году.";
    return subject(a) + " живёт в одном доме с тем, где " + lives(b) + ".";
  }

  function goalText(cats) {
    var map = { name: "одно имя", job: "одно дело", city: "один город", year: "один год" };
    var parts = (cats || []).map(function (c) { return map[c.id] || c.title; }).filter(Boolean);
    if (!parts.length) return "Расселите жильцов по домам.";
    var last = parts.pop();
    var list = parts.length ? parts.join(", ") + " и " + last : last;
    return "Расселите жильцов: у каждого дома " + list + ".";
  }

  function houseOf(mark, cats, cat, val) {
    var ci = -1, vi, i;
    for (i = 0; i < cats.length; i++) if (cats[i].id === cat) ci = i;
    if (ci < 0 || !mark || !mark[ci]) return null;
    vi = cats[ci].values.indexOf(val);
    if (vi < 0) return null;
    var h = mark[ci][vi];
    return typeof h === "number" && h >= 0 ? h : null;
  }

  function clueBroken(mark, cats, clue) {
    if (!clue || !clue.a) return false;
    var ha = houseOf(mark, cats, clue.a[0], clue.a[1]);
    if (clue.k === "at") return ha != null && ha !== clue.h;
    if (!clue.b) return false;
    var hb = houseOf(mark, cats, clue.b[0], clue.b[1]);
    if (ha == null || hb == null) return false;
    if (clue.k === "same") return ha !== hb;
    if (clue.k === "not") return ha === hb;
    if (clue.k === "imm") return ha + 1 !== hb;
    if (clue.k === "left") return !(ha < hb);
    if (clue.k === "next") return Math.abs(ha - hb) !== 1;
    return false;
  }

  return { phrase: phrase, goalText: goalText, clueBroken: clueBroken, houseOf: houseOf };
});
