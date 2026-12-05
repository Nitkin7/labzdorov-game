/* «Назад» идёт вверх по экранам и не возвращает в последнюю задачу. */
var assert = require("assert");
var nav = require("../js/nav-stack.js");

function play(steps) {
  var stack = ["home"];
  steps.forEach(function (op) {
    var res = nav.apply(stack, op);
    stack = res.stack;
  });
  return stack;
}

var stack = play([
  { type: "push", name: "brain" },
  { type: "push", name: "logic-intro" },
  { type: "push", name: "logic" }
]);
assert.deepStrictEqual(stack, ["home", "brain", "logic-intro", "logic"]);

var backToList = nav.apply(stack, { type: "ascend", name: "logic-intro" });
assert.deepStrictEqual(backToList.stack, ["home", "brain", "logic-intro"]);
assert.strictEqual(backToList.move.type, "back");
assert.strictEqual(backToList.move.steps, 1);
assert.notStrictEqual(backToList.stack[backToList.stack.length - 1], "logic");

var toGames = nav.apply(backToList.stack, { type: "up" });
assert.deepStrictEqual(toGames.stack, ["home", "brain"]);
assert.strictEqual(toGames.stack[toGames.stack.length - 1], "brain");

var home = nav.apply(toGames.stack, { type: "up" });
assert.deepStrictEqual(home.stack, ["home"]);

/* Грязный стек, как раньше: «Назад» с витрины игр толкал Какуро снова. */
var dirty = ["home", "brain", "logic-intro", "logic", "logic-intro"];
var leaveTypes = nav.apply(dirty, { type: "ascend", name: "brain" });
assert.deepStrictEqual(leaveTypes.stack, ["home", "brain"]);
assert.ok(leaveTypes.stack.indexOf("logic") < 0);

var buried = ["home", "brain", "logic-intro", "logic", "brain"];
assert.strictEqual(nav.backTarget(buried, "brain"), "home");
var out = nav.apply(buried, { type: "up" });
assert.deepStrictEqual(out.stack, ["home"]);
assert.notStrictEqual(out.stack[out.stack.length - 1], "logic");

var fromFarm = ["home", "farm", "brain"];
assert.strictEqual(nav.backTarget(fromFarm, "brain"), "farm");
assert.deepStrictEqual(nav.apply(fromFarm, { type: "up" }).stack, ["home", "farm"]);

assert.deepStrictEqual(nav.skipBack("brain", "logic"), { home: 1, farm: 1 });
assert.strictEqual(nav.skipBack("brain", "home"), null);
assert.strictEqual(nav.skipBack("brain", "farm"), null);
assert.deepStrictEqual(nav.skipBack("logic-intro", "logic"), { brain: 1, home: 1, farm: 1 });
assert.strictEqual(nav.skipBack("logic", "logic-intro"), null);

/* Повторный заход в уже открытый экран не кладёт его вторым слоем. */
var again = nav.apply(["home", "brain", "logic-intro", "logic"], { type: "push", name: "logic-intro" });
assert.deepStrictEqual(again.stack, ["home", "brain", "logic-intro"]);
assert.strictEqual(again.move.type, "back");

console.log("nav-stack tests ok");
