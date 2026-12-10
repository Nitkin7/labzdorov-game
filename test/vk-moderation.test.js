/* Проверка шаринга и синхронизации прогресса без сети и без секретов.
   node test/vk-moderation.test.js */
var fs = require("fs");
var vm = require("vm");
var path = require("path");
var assert = require("assert");

function loadCloud() {
  var ctx = { console: console };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.setTimeout = function () { return 0; };
  ctx.clearTimeout = function () {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/cloud-sync.js"), "utf8"), ctx);
  return ctx.LZCloudCore;
}

function memStore(initial) {
  var data = Object.assign({}, initial || {});
  return {
    data: data,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); },
    removeItem: function (k) { delete data[k]; }
  };
}
function bridgeStore() {
  var box = {};
  return {
    box: box,
    send: function (method, params) {
      if (method === "VKWebAppStorageSet") {
        if (!params || String(params.key).length > 100 || String(params.value).length > 4096) {
          return Promise.reject(new Error("storage-limit"));
        }
        box[params.key] = String(params.value);
        return Promise.resolve({ result: true });
      }
      if (method === "VKWebAppStorageGet") {
        return Promise.resolve({
          keys: (params.keys || []).map(function (k) { return { key: k, value: box[k] || "" }; })
        });
      }
      return Promise.reject(new Error("unknown"));
    }
  };
}

var Core = loadCloud();
var packed = Core.pack({
  at: 50,
  values: { lz_farm_v1: JSON.stringify({ coins: 7 }), lz_game_v1: null, lz_brain_v1: JSON.stringify({ v: 1 }) }
});
var round = Core.unpack(packed);
assert.strictEqual(round.at, 50);
assert.strictEqual(JSON.parse(round.values.lz_farm_v1).coins, 7);
assert.strictEqual(round.values.lz_game_v1, null);
assert.ok(Core.chunk("x".repeat(9000)).length === 3);
assert.ok(Core.chunk("x".repeat(9000)).every(function (p) { return p.length <= Core.CHUNK; }));
assert.strictEqual(Core.decide(0, true, 0, false, false), "upload");
assert.strictEqual(Core.decide(0, false, 10, true, false), "download");
assert.strictEqual(Core.decide(0, true, 10, true, false), "upload");
assert.strictEqual(Core.decide(5, true, 10, true, false), "download");
assert.strictEqual(Core.decide(12, true, 10, true, false), "upload");
assert.strictEqual(Core.decide(1, true, 99, true, true), "upload");

function device(bridge, nowBox) {
  var store = memStore();
  var engine = Core.create({
    getItem: store.getItem,
    setItem: store.setItem,
    removeItem: store.removeItem,
    send: bridge.send,
    now: function () { return nowBox.t; }
  });
  return { store: store, engine: engine };
}

function bootDoesNotWipeCloud() {
  var box = bridgeStore();
  var seeded = Core.pack({
    at: 9000,
    values: {
      lz_farm_v1: JSON.stringify({ coins: 777, tut: 1 }),
      lz_game_v1: JSON.stringify({ points: 480 }),
      lz_brain_v1: JSON.stringify({ v: 1, games: { schulte: { plays: 2 } } })
    }
  });
  Object.keys(seeded).forEach(function (k) { box.box[k] = seeded[k]; });
  var store = memStore();
  var engine = Core.create({
    getItem: store.getItem,
    setItem: store.setItem,
    removeItem: store.removeItem,
    send: box.send,
    now: function () { return 5000; },
    baseline: { at: 0, values: { lz_farm_v1: null, lz_game_v1: null, lz_brain_v1: null } }
  });
  store.setItem("lz_farm_v1", JSON.stringify({ coins: 30, tut: 0 }));
  return engine.start().then(function (action) {
    assert.strictEqual(action, "download");
    assert.strictEqual(JSON.parse(store.data.lz_game_v1).points, 480);
    assert.strictEqual(JSON.parse(store.data.lz_farm_v1).coins, 777);
    assert.strictEqual(box.box.lzm.indexOf("9000") >= 0, true);
  });
}

var clock = { t: 1000 };
var bridge = bridgeStore();
var phone = device(bridge, clock);
var tablet = device(bridge, clock);

phone.store.setItem("lz_farm_v1", JSON.stringify({ coins: 15, beds: [null] }));
phone.store.setItem("lz_game_v1", JSON.stringify({ points: 40, seen: [1] }));
phone.store.setItem("lz_brain_v1", JSON.stringify({ v: 1, games: { schulte: { plays: 2 } } }));
phone.engine.start().then(function (action) {
  assert.strictEqual(action, "migrate");
  clock.t = 2000;
  return tablet.engine.start();
}).then(function (action) {
  assert.strictEqual(action, "download");
  assert.strictEqual(JSON.parse(tablet.store.data.lz_farm_v1).coins, 15);
  assert.strictEqual(JSON.parse(tablet.store.data.lz_game_v1).points, 40);
  clock.t = 3000;
  tablet.store.setItem("lz_farm_v1", JSON.stringify({ coins: 80, beds: [null, null] }));
  tablet.store.setItem("lz_game_v1", JSON.stringify({ points: 90, seen: [1, 2] }));
  tablet.engine.note();
  return tablet.engine.sync();
}).then(function () {
  return phone.engine.sync();
}).then(function (action) {
  assert.strictEqual(action, "download");
  assert.strictEqual(JSON.parse(phone.store.data.lz_farm_v1).coins, 80);
  assert.strictEqual(JSON.parse(phone.store.data.lz_game_v1).points, 90);
  assert.strictEqual(JSON.parse(phone.store.data.lz_brain_v1).games.schulte.plays, 2);
  return bootDoesNotWipeCloud();
}).then(function () {
  return shareTests();
}).then(function () {
  console.log("vk-moderation tests ok");
}).catch(function (err) {
  console.error(err);
  process.exit(1);
});

function canvas2d(lines) {
  return {
    measureText: function (t) { return { width: String(t).length * 28 }; },
    fillRect: function () {}, strokeRect: function () {},
    fillText: function (t) { if (lines) lines.push(String(t)); },
    beginPath: function () {}, moveTo: function () {}, lineTo: function () {},
    bezierCurveTo: function () {}, arcTo: function () {}, closePath: function () {},
    fill: function () {}, stroke: function () {}, save: function () {}, restore: function () {},
    translate: function () {}, scale: function () {}, clearRect: function () {},
    createLinearGradient: function () { return { addColorStop: function () {} }; }
  };
}
function canvasEl() {
  var lines = [];
  var ctx = canvas2d(lines);
  return {
    width: 0, height: 0, lines: lines,
    getContext: function () { return ctx; },
    toDataURL: function (type) { return "data:" + (type || "image/png") + ";base64,QQ=="; }
  };
}
function communityDom() {
  var nodes = [];
  function make(which, label) {
    var node = {
      hidden: true,
      href: "",
      text: label,
      attrs: { "data-community": which },
      getAttribute: function (k) { return node.attrs[k] || null; },
      setAttribute: function (k, v) { node.attrs[k] = String(v); if (k === "href") node.href = String(v); },
      removeAttribute: function (k) { delete node.attrs[k]; if (k === "hidden") node.hidden = false; }
    };
    node.parentNode = { removeChild: function (child) {
      var i = nodes.indexOf(child);
      if (i >= 0) nodes.splice(i, 1);
    } };
    nodes.push(node);
    return node;
  }
  make("ok", "Мы в Одноклассниках");
  make("vk", "Мы ВКонтакте");
  var attrs = {};
  return {
    nodes: nodes,
    referrer: "",
    documentElement: {
      setAttribute: function (k, v) { attrs[k] = v; },
      getAttribute: function (k) { return attrs[k] || null; },
      style: { setProperty: function (k, v) { attrs[k] = v; } },
      attrs: attrs
    },
    canvases: [],
    querySelectorAll: function (sel) { return sel === "[data-community]" ? nodes.slice() : []; },
    createElement: function (tag) {
      if (tag === "canvas") {
        var el = canvasEl();
        this.canvases.push(el);
        return el;
      }
      return { style: {}, value: "", setAttribute: function () {}, select: function () {} };
    },
    body: { appendChild: function () {}, removeChild: function () {} },
    execCommand: function () { return true; },
    fonts: { ready: Promise.resolve() }
  };
}
function loadPlatform(search, extras) {
  extras = extras || {};
  var calls = [];
  var doc = extras.document || communityDom();
  if (extras.referrer) doc.referrer = extras.referrer;
  var ctx = {
    console: console,
    URLSearchParams: URLSearchParams,
    Promise: Promise,
    setInterval: setInterval,
    clearInterval: clearInterval,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    document: doc,
    navigator: extras.navigator || {},
    vkBridge: extras.vkBridge || null,
    location: { search: search, protocol: "https:", hostname: extras.hostname || "" },
    isSecureContext: true,
    matchMedia: extras.matchMedia || function () { return { matches: false }; }
  };
  ctx.window = ctx;
  ctx.document.execCommand = function () { return false; };
  if (extras.vkBridge) {
    var orig = extras.vkBridge.send;
    extras.vkBridge.send = function (method, params) {
      calls.push({ method: method, params: params });
      return orig(method, params);
    };
    ctx.vkBridge = extras.vkBridge;
  }
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/platform.js"), "utf8"), ctx);
  ctx.__calls = calls;
  return ctx;
}

function methodsOf(ctx) {
  return ctx.__calls.map(function (c) { return c.method; });
}
function callOf(ctx, method) {
  for (var i = 0; i < ctx.__calls.length; i++) if (ctx.__calls[i].method === method) return ctx.__calls[i];
  return null;
}

function bridgeFor(story, opts) {
  opts = opts || {};
  return {
    supportsAsync: function (method) {
      if (opts.supports) return Promise.resolve(opts.supports(method));
      if (method === "VKWebAppShowStoryBox") return Promise.resolve(!!story);
      if (method === "VKWebAppCopyText") return Promise.resolve(opts.copy !== false);
      return Promise.resolve(false);
    },
    send: function (method) {
      if (method === "VKWebAppShowWallPostBox" || method === "VKWebAppShare") {
        return Promise.reject(new Error("banned-" + method));
      }
      if (opts.deny && opts.deny(method)) {
        return Promise.reject({ error_type: "client_error", error_data: { error_code: 4, error_reason: "User denied" } });
      }
      if (method === "VKWebAppShowStoryBox" && !story) {
        return Promise.reject({ error_type: "client_error", error_data: { error_code: 6, error_reason: "Unsupported" } });
      }
      if (opts.fail && opts.fail(method)) return Promise.reject(new Error("fail-" + method));
      return Promise.resolve({ result: true });
    },
    subscribe: opts.subscribe || function () {}
  };
}
function noBanned(ctx) {
  assert.strictEqual(callOf(ctx, "VKWebAppShowWallPostBox"), null);
  assert.strictEqual(callOf(ctx, "VKWebAppShare"), null);
}
function hrefDump(ctx) {
  return (ctx.document.nodes || []).map(function (n) { return (n.href || "") + " " + (n.text || ""); }).join("\n");
}

function shareTests() {
  var html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  var sw = fs.readFileSync(path.join(__dirname, "../sw.js"), "utf8");
  var src = fs.readFileSync(path.join(__dirname, "../js/platform.js"), "utf8");
  assert.ok(html.indexOf(">12+</p>") >= 0);
  assert.ok(!/href="https:\/\/(?:vk\.(?:ru|com)|ok\.ru)/.test(html));
  assert.ok(html.indexOf('data-community="ok"') >= 0);
  assert.ok(html.indexOf('data-community="vk"') >= 0);
  assert.ok(html.indexOf("#EE8208") >= 0 || fs.readFileSync(path.join(__dirname, "../css/style.css"), "utf8").indexOf("#EE8208") >= 0);
  assert.ok(fs.readFileSync(path.join(__dirname, "../css/style.css"), "utf8").indexOf("#0077FF") >= 0);
  assert.ok(html.indexOf("Мы в Одноклассниках") >= 0);
  assert.ok(html.indexOf("Мы ВКонтакте") >= 0);
  assert.ok(html.indexOf("if (embedded) return") >= 0);
  assert.ok(html.indexOf("?v=32") >= 0);
  assert.ok(sw.indexOf('lz-game-v32') >= 0);
  assert.ok(!/bridgeSend\("VKWebAppShowWallPostBox"/.test(src));
  assert.ok(!/bridgeSend\("VKWebAppShare"/.test(src));

  var envs = [
    { id: "vk-android", search: "?vk_user_id=1&vk_app_id=54875478&vk_platform=mobile_android&sign=a", name: "vk", story: true, foreign: /ok\.ru/, swipe: false },
    { id: "vk-iphone", search: "?vk_user_id=1&vk_app_id=54875478&vk_platform=mobile_iphone&sign=a", name: "vk", story: true, foreign: /ok\.ru/, swipe: true },
    { id: "vk-desktop", search: "?vk_user_id=1&vk_app_id=54875478&vk_platform=desktop_web&sign=a", name: "vk", story: true, foreign: /ok\.ru/, swipe: false },
    { id: "vk-mweb", search: "?vk_user_id=1&vk_app_id=54875478&vk_platform=mobile_web&sign=a", name: "vk", story: true, foreign: /ok\.ru/, swipe: false },
    { id: "vk-ipad", search: "?vk_user_id=1&vk_app_id=54875478&vk_platform=mobile_ipad&sign=a", name: "vk", story: false, foreign: /ok\.ru/, swipe: true },
    { id: "ok-desktop", search: "?vk_user_id=2&vk_app_id=54875478&vk_client=ok&vk_platform=desktop_web_ok&vk_ok_app_id=512005682357&sign=b", name: "ok", story: true, foreign: /vk\.(?:ru|com)/, swipe: false },
    { id: "ok-mweb", search: "?vk_user_id=2&vk_client=ok&vk_platform=mobile_web_ok&sign=b", name: "ok", story: true, foreign: /vk\.(?:ru|com)/, swipe: false },
    { id: "ok-android", search: "?vk_user_id=2&vk_client=ok&vk_platform=mobile_android_ok&sign=b", name: "ok", story: true, foreign: /vk\.(?:ru|com)/, swipe: false },
    { id: "ok-iphone", search: "?vk_user_id=2&vk_client=ok&vk_platform=mobile_iphone_ok&sign=b", name: "ok", story: true, foreign: /vk\.(?:ru|com)/, swipe: true }
  ];

  function checkEnv(env) {
    var ctx = loadPlatform(env.search, { vkBridge: bridgeFor(env.story) });
    assert.strictEqual(ctx.Platform.name, env.name, env.id);
    assert.strictEqual(ctx.Platform.methodAllowed("VKWebAppShowWallPostBox"), false, env.id);
    assert.strictEqual(ctx.Platform.methodAllowed("VKWebAppShare"), false, env.id);
    assert.strictEqual(ctx.Platform.methodAllowed("VKWebAppSetSwipeSettings"), env.swipe, env.id);
    assert.ok(!env.foreign.test(hrefDump(ctx)), env.id + " " + hrefDump(ctx));
    if (env.name === "vk") assert.ok(hrefDump(ctx).indexOf("https://vk.ru/labzdorovia") >= 0);
    if (env.name === "ok") assert.ok(hrefDump(ctx).indexOf("https://ok.ru/labzdorov") >= 0);
    return ctx.Platform.offer().then(function (offer) {
      assert.notStrictEqual(offer.mode, "hidden", env.id);
      assert.strictEqual(offer.mode, env.story ? "story" : "copy", env.id);
      return ctx.Platform.share("Совет дня: пейте тёплую воду https://vk.ru/app1 https://ok.ru/app/1");
    }).then(function (result) {
      assert.ok(result === "shared" || result === "copied", env.id + " " + result);
      noBanned(ctx);
      var dumped = JSON.stringify(ctx.__calls);
      assert.ok(!env.foreign.test(dumped), env.id + " " + dumped);
      if (env.story) {
        var story = callOf(ctx, "VKWebAppShowStoryBox");
        assert.ok(story, env.id);
        assert.strictEqual(story.params.background_type, "image");
        assert.ok(String(story.params.blob).indexOf("data:image/") === 0);
        assert.strictEqual(story.params.attachment.type, "url");
        var expected = env.name === "ok" ? "https://ok.ru/app/512005682357" : "https://vk.ru/app54875478";
        assert.strictEqual(story.params.attachment.url, expected);
        if (env.name === "vk") assert.strictEqual(story.params.stickers[0].sticker.clickable_zones[0].action_type, "link");
        else assert.ok(!story.params.stickers);
      } else {
        assert.strictEqual(callOf(ctx, "VKWebAppShowStoryBox"), null, env.id);
        var copy = callOf(ctx, "VKWebAppCopyText");
        assert.ok(copy, env.id);
        assert.ok(copy.params.text.indexOf("тёплую воду") >= 0);
      }
    });
  }

  var chain = Promise.resolve();
  envs.forEach(function (env) { chain = chain.then(function () { return checkEnv(env); }); });
  return chain.then(function () {
    var denied = loadPlatform("?vk_user_id=1&vk_platform=mobile_android&sign=a", {
      vkBridge: bridgeFor(true, { deny: function (method) { return method === "VKWebAppShowStoryBox"; } })
    });
    return denied.Platform.share("Совет");
  }).then(function (r) {
    assert.strictEqual(r, "cancelled");
    var desktop = loadPlatform("?vk_user_id=1&vk_platform=desktop_web&sign=a", {
      vkBridge: bridgeFor(false, { supports: function (method) { return method === "VKWebAppCopyText"; } })
    });
    return desktop.Platform.offer().then(function (offer) {
      assert.strictEqual(offer.mode, "copy");
      return desktop.Platform.share("Совет дня: мята");
    }).then(function (copied) {
      assert.strictEqual(copied, "copied");
      noBanned(desktop);
      assert.strictEqual(callOf(desktop, "VKWebAppShowStoryBox"), null);
      assert.ok(callOf(desktop, "VKWebAppCopyText").params.text.indexOf("https://vk.ru/app54875478") >= 0);
      assert.ok(callOf(desktop, "VKWebAppCopyText").params.text.indexOf("ok.ru") < 0);
      var hidden = loadPlatform("?vk_user_id=1&vk_platform=mobile_web&sign=a", {
        vkBridge: bridgeFor(false, { supports: function () { return false; }, copy: false })
      });
      return hidden.Platform.offer().then(function (offer) {
        assert.strictEqual(offer.mode, "hidden");
        return hidden.Platform.share("Совет");
      }).then(function (hiddenResult) {
        assert.strictEqual(hiddenResult, "failed");
        noBanned(hidden);
        assert.deepStrictEqual(methodsOf(hidden), []);
        var fromOk = loadPlatform("?vk_user_id=9&vk_app_id=1&sign=z", { hostname: "ok.ru", vkBridge: bridgeFor(true) });
        assert.strictEqual(fromOk.Platform.name, "ok");
        var fromRef = loadPlatform("", { referrer: "https://ok.ru/game/512005682357", vkBridge: bridgeFor(true) });
        assert.strictEqual(fromRef.Platform.name, "ok");
        assert.ok(!/vk\.(?:ru|com)/.test(hrefDump(fromRef)));
        var webCopied = "";
        var web = loadPlatform("?platform=web", {
          navigator: {
            share: function () { return Promise.reject({ name: "NotAllowedError", message: "denied" }); },
            clipboard: { writeText: function (t) { webCopied = t; return Promise.resolve(); } }
          }
        });
        assert.ok(hrefDump(web).indexOf("https://ok.ru/labzdorov") >= 0);
        assert.ok(hrefDump(web).indexOf("https://vk.ru/labzdorovia") >= 0);
        return web.Platform.share("Совет дня: мята").then(function (webResult) {
          assert.strictEqual(webResult, "copied");
          assert.ok(webCopied.indexOf("https://igra.orkestr.online/") >= 0);
          assert.ok(webCopied.indexOf("мята") >= 0);
          var seen = null;
          var phone = loadPlatform("?vk_user_id=1&vk_platform=mobile_iphone&sign=a", {
            matchMedia: function () { return { matches: true }; },
            vkBridge: bridgeFor(true, { subscribe: function (fn) { seen = fn; } })
          });
          assert.strictEqual(phone.document.documentElement.getAttribute("data-scheme"), "dark");
          return Promise.resolve().then(function () {
            assert.strictEqual(typeof seen, "function");
            seen({ detail: { type: "VKWebAppUpdateConfig", data: { appearance: "light", scheme: "bright_light", insets: { top: 47, bottom: 34, left: 0, right: 0 } } } });
            assert.strictEqual(phone.document.documentElement.getAttribute("data-scheme"), "light");
            assert.strictEqual(phone.document.documentElement.attrs["--vk-inset-top"], "47px");
            assert.strictEqual(phone.document.documentElement.attrs["--vk-inset-bottom"], "34px");
            seen({ detail: { type: "VKWebAppViewHide" } });
            assert.strictEqual(phone.document.documentElement.getAttribute("data-view"), "hidden");
            var card = phone.Platform.storyCard("Совет дня: мята и тёплый чай");
            assert.ok(card.indexOf("data:image/") === 0);
            var drawn = phone.document.canvases[phone.document.canvases.length - 1].lines.join("\n");
            assert.ok(drawn.indexOf("СОВЕТ ДНЯ") >= 0);
            assert.ok(drawn.indexOf("Мята и тёплый чай") >= 0);
            assert.ok(drawn.indexOf("Совет дня") < 0);
            phone.Platform.storyCard("Совет дня от «Лаборатории здоровья»: пейте тёплую воду");
            var drawnLong = phone.document.canvases[phone.document.canvases.length - 1].lines.join("\n");
            assert.ok(drawnLong.indexOf("Пейте тёплую воду") >= 0);
            assert.ok(drawnLong.indexOf("Совет дня") < 0);
          });
        });
      });
    });
  });
}
