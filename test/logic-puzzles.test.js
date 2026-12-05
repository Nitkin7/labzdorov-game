/* Каждый уровень прототипа: ровно одно решение, не сверка с сохранённым ответом вслепую. */
var assert = require("assert");
var engine = require("../prototype/engine.js");
var data = require("../js/logic-data.js");
var phrases = require("../js/logic-phrases.js");

assert.strictEqual(data.sudoku.length, 15);
assert.strictEqual(data.logic.length, 15);
assert.strictEqual(data.kakuro.length, 15);
assert.strictEqual(data.pattern.length, 15);

function regionDup(cells, label) {
  var seen = {};
  cells.forEach(function (v) {
    assert.ok(v >= 1, label + " empty");
    assert.ok(!seen[v], label + " dup " + v);
    seen[v] = 1;
  });
}
data.sudoku.forEach(function (p, i) {
  var n = p.size;
  var givens = p.givens.split("").map(Number);
  var solution = p.solution.split("").map(Number);
  if (n === 6) { assert.strictEqual(p.br, 2, "6x6 rows in a block"); assert.strictEqual(p.bc, 3, "6x6 cols in a block"); }
  if (n === 9) { assert.strictEqual(p.br, 3); assert.strictEqual(p.bc, 3); }
  assert.strictEqual(engine.countSudoku(givens, n, p.br, p.bc, 2), 1, "sudoku unique " + i);
  assert.strictEqual(engine.countSudoku(solution, n, p.br, p.bc, 2), 1, "sudoku full " + i);
  for (var k = 0; k < givens.length; k++) if (givens[k]) assert.strictEqual(givens[k], solution[k], "sudoku given " + i);
  var r, c, rr, cc;
  for (r = 0; r < n; r++) {
    var row = [];
    for (c = 0; c < n; c++) row.push(solution[r * n + c]);
    regionDup(row, "row " + i + ":" + r);
  }
  for (c = 0; c < n; c++) {
    var col = [];
    for (r = 0; r < n; r++) col.push(solution[r * n + c]);
    regionDup(col, "col " + i + ":" + c);
  }
  for (r = 0; r < n; r += p.br) for (c = 0; c < n; c += p.bc) {
    var block = [];
    for (rr = 0; rr < p.br; rr++) for (cc = 0; cc < p.bc; cc++) block.push(solution[(r + rr) * n + c + cc]);
    regionDup(block, "block " + i + " " + p.br + "x" + p.bc + " @" + r + "," + c);
  }
});

data.logic.forEach(function (p, i) {
  var lo = p.n === 3 ? 3 : 6;
  var hi = p.n === 3 ? 8 : 12;
  assert.ok(p.clues.length >= lo && p.clues.length <= hi, "clues " + i + " " + p.clues.length);
  assert.strictEqual(engine.countEinstein(p, 2), 1, "logic unique " + i);
  p.clues.forEach(function (c, k) {
    var text = phrases.phrase(c);
    assert.ok(text && text.length > 8, "phrase " + i + ":" + k);
    assert.ok(text.indexOf("в одном доме") < 0, text);
    assert.strictEqual(phrases.clueBroken(p.solution, p.cats, c), false, "holds " + i + ":" + k);
  });
  p.cats.forEach(function (cat, ci) {
    var houses = {};
    cat.values.forEach(function (_, vi) {
      var h = p.solution[ci][vi];
      assert.ok(h >= 0 && h < p.n);
      assert.ok(!houses[h], "dup house " + i);
      houses[h] = 1;
    });
  });
});

data.kakuro.forEach(function (p, i) {
  var runs = p.runs.map(function (run) { return { idx: run.idx, sum: run.sum }; });
  assert.strictEqual(engine.countKakuro({ runs: runs, cells: p.solution.split("").map(function () { return 0; }) }, 2), 1, "kakuro unique " + i);
  p.runs.forEach(function (run) {
    var sum = 0, seen = {};
    run.idx.forEach(function (ix) {
      var v = Number(p.solution[ix]);
      assert.ok(v >= 1 && v <= 9);
      assert.ok(!seen[v], "kakuro repeat " + i);
      seen[v] = 1;
      sum += v;
    });
    assert.strictEqual(sum, run.sum, "kakuro sum " + i);
  });
});

data.pattern.forEach(function (p, i) {
  var hits = engine.patternMatches(p);
  assert.deepStrictEqual(hits, [p.answer], "pattern " + i + " " + p.kind);
});

var tutor = data.tutorial;
assert.ok(tutor, "tutorial puzzle");
assert.strictEqual(tutor.n, 3, "tutorial houses");
assert.ok(tutor.clues.length >= 3 && tutor.clues.length <= 4, "tutorial clues");
assert.strictEqual(engine.countEinstein(tutor, 2), 1, "tutorial unique");
tutor.clues.forEach(function (c) {
  assert.ok(phrases.phrase(c).indexOf("в одном доме") < 0);
});
assert.strictEqual(phrases.phrase({ k: "same", a: ["city", "Рязань"], b: ["year", "2010"] }), "Тот, кто из Рязани, поселился в 2010 году.");
assert.strictEqual(phrases.phrase({ k: "same", a: ["job", "юрист"], b: ["city", "Орёл"] }), "Юрист родом из Орла.");
assert.strictEqual(phrases.phrase({ k: "imm", a: ["job", "врач"], b: ["name", "Борис"] }), "Врач живёт сразу слева от дома, где живёт Борис.");
tutor.cats.forEach(function (cat, ci) {
  var houses = {};
  cat.values.forEach(function (_, vi) {
    var h = tutor.solution[ci][vi];
    assert.ok(h >= 0 && h < tutor.n, "tutorial house");
    assert.ok(!houses[h], "tutorial dup");
    houses[h] = 1;
  });
});
assert.ok(tutor.steps && tutor.steps.length >= 4, "tutorial steps");
tutor.steps.forEach(function (step, i) {
  var house = tutor.solution[step.ci][step.vi];
  if (step.kind === "yes") assert.strictEqual(house, step.h, "tutorial yes " + i);
  if (step.kind === "no") assert.notStrictEqual(house, step.h, "tutorial no " + i);
});

var mark = tutor.cats.map(function (cat) { return cat.values.map(function () { return -1; }); });
var absent = tutor.cats.map(function (cat) { return cat.values.map(function () { return {}; }); });
function tapTutorCell(step) {
  var ci = step.ci, vi = step.vi, h = step.h;
  if (mark[ci][vi] === h) { mark[ci][vi] = -1; absent[ci][vi][h] = true; }
  else if (absent[ci][vi][h]) absent[ci][vi][h] = false;
  else {
    mark[ci][vi] = h;
    for (var v = 0; v < mark[ci].length; v++) if (v !== vi && mark[ci][v] === h) mark[ci][v] = -1;
  }
}
tutor.steps.forEach(function (step, i) {
  tapTutorCell(step);
  if (step.kind === "no") tapTutorCell(step);
  tutor.steps.slice(0, i).forEach(function (prev) {
    if (prev.kind === "yes") assert.strictEqual(mark[prev.ci][prev.vi], prev.h, "tutorial keeps check " + i);
    if (prev.kind === "no") assert.strictEqual(!!absent[prev.ci][prev.vi][prev.h], true, "tutorial keeps cross " + i);
  });
  if (step.kind === "yes") assert.strictEqual(mark[step.ci][step.vi], step.h, "tutorial placed " + i);
  if (step.kind === "no") assert.strictEqual(!!absent[step.ci][step.vi][step.h], true, "tutorial crossed " + i);
});

console.log("logic-puzzles tests ok");
