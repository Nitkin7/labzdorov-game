/* Стек экранов. «Назад» поднимается к родителю и не возвращает в уже закрытую игру. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LZNav = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function apply(stack, op) {
    var next = (stack && stack.length) ? stack.slice() : ["home"];
    var top = next[next.length - 1];
    if (op.type === "replace") {
      next[next.length - 1] = op.name;
      return { stack: next, move: { type: "replace", name: op.name } };
    }
    if (op.type === "push") {
      if (top === op.name) return { stack: next, move: { type: "stay", name: op.name } };
      var found = next.lastIndexOf(op.name);
      if (found >= 0 && found < next.length - 1) {
        return {
          stack: next.slice(0, found + 1),
          move: { type: "back", steps: next.length - 1 - found, name: op.name }
        };
      }
      next.push(op.name);
      return { stack: next, move: { type: "push", name: op.name } };
    }
    if (op.type === "ascend") {
      if (top === op.name) return { stack: next, move: { type: "stay", name: op.name } };
      var at = next.lastIndexOf(op.name);
      if (at >= 0) {
        return {
          stack: next.slice(0, at + 1),
          move: { type: "back", steps: next.length - 1 - at, name: op.name }
        };
      }
      next[next.length - 1] = op.name;
      return { stack: next, move: { type: "replace", name: op.name } };
    }
    if (op.type === "up") {
      var parent = backTarget(next, top);
      return apply(next, { type: "ascend", name: parent });
    }
    return { stack: next, move: { type: "stay", name: top } };
  }

  /* Куда ведёт «Назад» с экрана from. Из списка игр — домой или в усадьбу, не в последнюю задачу. */
  function backTarget(stack, from) {
    var list = (stack && stack.length) ? stack : ["home"];
    if (from === "brain") {
      var i;
      for (i = list.length - 2; i >= 0; i--) {
        if (list[i] === "farm" || list[i] === "home") return list[i];
      }
      return "home";
    }
    var parent = {
      logic: "logic-intro",
      "logic-result": "logic-intro",
      "logic-intro": "brain",
      schulte: "schulte-intro",
      "schulte-result": "schulte-intro",
      "schulte-intro": "brain",
      words: "words-intro",
      "words-result": "words-intro",
      "words-intro": "brain",
      mahjong: "mahjong-intro",
      "mahjong-result": "mahjong-intro",
      "mahjong-intro": "brain",
      quiz: "quiz-intro",
      "quiz-result": "home",
      "quiz-intro": "home",
      herbs: "herbs-intro",
      "herbs-result": "home",
      "herbs-intro": "home",
      tip: "home",
      settings: "home",
      plant: "farm",
      herbalist: "farm",
      workshop: "farm",
      square: "farm",
      farm: "home"
    };
    if (parent[from]) return parent[from];
    return list.length > 1 ? list[list.length - 2] : "home";
  }

  /* Системная «назад» не должна открывать задачу, которую уже закрыли. */
  function skipBack(from, dest) {
    if (from === "brain" && dest !== "home" && dest !== "farm") return { home: 1, farm: 1 };
    if (from === "logic-intro" && (dest === "logic" || dest === "logic-result")) return { brain: 1, home: 1, farm: 1 };
    return null;
  }

  return { apply: apply, backTarget: backTarget, skipBack: skipBack };
});
