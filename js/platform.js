/* Лаборатория здоровья — слой платформ.
   Определяет, где запущена игра: ОК (Одноклассники), ВК (VK Mini App) или обычный браузер.
   SDK платформ здесь НЕ загружаются и приложения НЕ регистрируются —
   это точки подключения на будущее. */
(function () {
  "use strict";

  var params = new URLSearchParams(window.location.search);

  function hostOf(value) {
    return String(value || "").toLowerCase();
  }
  function isOkHost(value) {
    return /(^|\/\/|\.)ok\.ru($|[\/:?#])/.test(hostOf(value));
  }
  function isVkHost(value) {
    return /(^|\/\/|\.)vk\.(ru|com)($|[\/:?#])/.test(hostOf(value));
  }
  function detect() {
    // Принудительно: ?platform=ok | vk | web (удобно для тестов и скриншотов).
    var forced = params.get("platform");
    if (forced === "ok" || forced === "vk" || forced === "web") return forced;
    /* ОК на общей платформе тоже присылает vk_user_id и sign.
       vk_client=ok и суффикс _ok важнее этих полей, иначе игра решит, что она во ВК. */
    var client = hostOf(params.get("vk_client"));
    var vkPlatform = hostOf(params.get("vk_platform"));
    var host = "";
    var ref = "";
    try { host = hostOf(window.location.hostname); } catch (e) {}
    try { ref = hostOf(document.referrer); } catch (e2) {}
    if (client === "ok" || /_ok$/.test(vkPlatform) || params.has("vk_ok_app_id") || params.has("vk_ok_ref")) return "ok";
    if (isOkHost(host) || isOkHost(ref) || params.get("ok") === "1") return "ok";
    if (params.has("api_server") || params.has("apiconnection") || params.has("application_key") || params.has("logged_user_id")) return "ok";
    if (params.get("vk") === "1" || params.has("vk_app_id") || params.has("vk_platform") || params.has("vk_user_id")) return "vk";
    if (isVkHost(host) || isVkHost(ref)) return "vk";
    return "web";
  }

  var name = detect();

  function cleanName(s) {
    return String(s || "").replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  }
  function safePhoto(url, allowLocal) {
    if (typeof url !== "string" || url.length > 800) return "";
    if (/^https:\/\/[^\s<>"']+$/i.test(url)) return url;
    if (allowLocal && /^icons\/[a-z0-9._-]+\.svg$/i.test(url)) return url;
    return "";
  }
  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error("timeout")); }, ms);
      Promise.resolve(promise).then(function (v) { clearTimeout(timer); resolve(v); }, function (e) { clearTimeout(timer); reject(e); });
    });
  }
  function emptyUser(status) {
    return { status: status, source: "", firstName: "", lastName: "", photo: "" };
  }
  /* VKWebAppGetUserInfo есть и в ВК, и в единой платформе ОК (документация VK Bridge).
     Без user_id возвращается текущий пользователь. Для ОК нужен use_local: true,
     для ВК параметр не передаём. Токен, почта и телефон не запрашиваются. */
  function bridgeReady(ms) {
    if (window.vkBridge && typeof window.vkBridge.send === "function") return Promise.resolve(window.vkBridge);
    return new Promise(function (resolve) {
      var left = ms;
      var timer = setInterval(function () {
        left -= 40;
        if (window.vkBridge && typeof window.vkBridge.send === "function") { clearInterval(timer); resolve(window.vkBridge); }
        else if (left <= 0) { clearInterval(timer); resolve(null); }
      }, 40);
    });
  }
  function fromBridgeUser(u, source) {
    if (!u || typeof u !== "object") return emptyUser("denied");
    return {
      status: "ok",
      source: source,
      firstName: cleanName(u.first_name),
      lastName: cleanName(u.last_name),
      photo: safePhoto(u.photo_200 || u.photo_100 || "")
    };
  }
  function userInfo() {
    var mock = window.__LZ_PROFILE_MOCK;
    if (mock && typeof mock === "object") {
      if (mock.mode === "fail") return Promise.resolve(emptyUser("denied"));
      if (mock.mode === "timeout") return withTimeout(new Promise(function () {}), 1200).then(function () { return emptyUser("timeout"); }, function () { return emptyUser("timeout"); });
      if (mock.mode === "ok" || mock.mode === "badphoto") {
        return Promise.resolve({
          status: "ok",
          source: "mock",
          firstName: cleanName(mock.first_name),
          lastName: cleanName(mock.last_name),
          photo: mock.mode === "badphoto" ? safePhoto("https://127.0.0.1:9/no-photo.png") : safePhoto(mock.photo || "", true)
        });
      }
    }
    if (name === "web") return Promise.resolve(emptyUser("none"));
    var payload = name === "ok" ? { use_local: true } : {};
    return bridgeReady(700).then(function (bridge) {
      if (!bridge) return emptyUser("unavailable");
      return withTimeout(bridge.send("VKWebAppGetUserInfo", payload), 1200).then(function (u) {
        return fromBridgeUser(u, name);
      }, function (err) {
        return emptyUser(err && err.message === "timeout" ? "timeout" : "denied");
      });
    }).catch(function () { return emptyUser("denied"); });
  }

  /* v13: проверка подписки убрана — игра открыта для всех. */
  var VK_APP_ID = 54875478;
  var LINKS = {
    vk: { app: "https://vk.ru/app54875478", group: "https://vk.ru/labzdorovia" },
    ok: { app: "https://ok.ru/app/512005682357", group: "https://ok.ru/labzdorov" },
    web: { app: "https://igra.orkestr.online/", group: "" }
  };
  /* Постинг на стену и VKWebAppShare больше не вызываем: модерация 10.12.2026
     считает стену снятой с поддержки, а Share в веб-версии ВК не срабатывает. */
  var BANNED = { VKWebAppShowWallPostBox: 1, VKWebAppShare: 1 };
  /* Поддержка по документации VK Bridge (декабрь 2026).
     Истории: Android, iOS, Mobile Web, Web; на iPad события нет.
     Копирование: те же площадки, включая iPad. Свайп назад — только iOS. */
  var SUPPORT = {
    VKWebAppShowStoryBox: {
      vk: { mobile_android: 1, mobile_iphone: 1, mobile_ipad: 0, mobile_web: 1, desktop_web: 1 },
      ok: { mobile_android: 1, mobile_iphone: 1, mobile_ipad: 0, mobile_web: 1, desktop_web: 1 }
    },
    VKWebAppCopyText: {
      vk: { mobile_android: 1, mobile_iphone: 1, mobile_ipad: 1, mobile_web: 1, desktop_web: 1 },
      ok: { mobile_android: 1, mobile_iphone: 1, mobile_ipad: 1, mobile_web: 1, desktop_web: 1 }
    },
    VKWebAppSetSwipeSettings: {
      vk: { mobile_android: 0, mobile_iphone: 1, mobile_ipad: 1, mobile_web: 0, desktop_web: 0 },
      ok: { mobile_android: 0, mobile_iphone: 1, mobile_ipad: 1, mobile_web: 0, desktop_web: 0 }
    }
  };

  /* Отмена — только явный отказ. «closed» и «access denied» на m.vk.ru
     означают, что метод недоступен, а не что человек закрыл окно. */
  function isUserCancel(err) {
    if (!err) return false;
    if (err.name === "AbortError") return true;
    var data = err.error_data || {};
    var type = String(err.error_type || "");
    if (type !== "client_error") return false;
    var code = data.error_code != null ? data.error_code : err.error_code;
    if (Number(code) === 4) return true;
    var reason = String(data.error_reason || err.error_reason || "");
    return /user[ _-]?denied|cancelled|canceled|отмен/i.test(reason);
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok ? "copied" : "failed";
    } catch (e) { return "failed"; }
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return "copied"; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function launchPlatform() {
    var raw = hostOf(params.get("vk_platform"));
    if (raw) return raw;
    if (name === "vk" || name === "ok") return "mobile_android";
    return "web";
  }
  function family() {
    var raw = launchPlatform();
    if (raw.indexOf("mobile_web") >= 0) return "mobile_web";
    if (raw.indexOf("desktop") >= 0) return "desktop_web";
    if (raw.indexOf("ipad") >= 0) return "mobile_ipad";
    if (raw.indexOf("iphone") >= 0 || raw.indexOf("ios") >= 0) return "mobile_iphone";
    if (raw.indexOf("android") >= 0) return "mobile_android";
    return name === "web" ? "web" : "desktop_web";
  }
  function methodAllowed(method) {
    if (BANNED[method]) return false;
    var table = SUPPORT[method];
    if (!table) return true;
    var row = table[name === "ok" ? "ok" : "vk"] || {};
    return !!row[family()];
  }
  function appUrl() { return LINKS[name].app; }
  function scrub(text) {
    var banned = name === "ok" ? /https?:\/\/(?:[\w.-]+\.)?vk\.(?:ru|com)\S*/gi
      : name === "vk" ? /https?:\/\/(?:[\w.-]+\.)?ok\.ru\S*/gi : null;
    var out = String(text || "");
    if (banned) out = out.replace(banned, " ");
    return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  }
  function bridgeSend(method, payload) {
    if (BANNED[method] || (name !== "web" && !methodAllowed(method) && method !== "VKWebAppSupports")) {
      return Promise.reject({ error_type: "client_error", error_data: { error_code: 6, error_reason: "Unsupported" } });
    }
    return bridgeReady(1500).then(function (bridge) {
      if (!bridge) return Promise.reject(new Error("no-bridge"));
      return bridge.send(method, payload);
    });
  }
  /* false — метода нет, его не вызываем. true — можно вызывать
     (проверка подтвердила или сама не ответила). */
  function bridgeSupports(method) {
    if (BANNED[method] || !methodAllowed(method)) return Promise.resolve(false);
    return bridgeReady(1200).then(function (bridge) {
      if (!bridge || typeof bridge.send !== "function") return false;
      var check;
      if (typeof bridge.supportsAsync === "function") {
        check = Promise.resolve().then(function () { return bridge.supportsAsync(method); });
      } else {
        check = Promise.resolve(bridge.send("VKWebAppSupports", { method: method })).then(function (res) {
          if (res && typeof res.supported === "boolean") return res.supported;
          if (res && typeof res.result === "boolean") return res.result;
          return true;
        }, function () { return true; });
      }
      return withTimeout(check, 800).then(function (value) { return value !== false; }, function () { return true; });
    });
  }
  function shareOutside(text, full, url) {
    if (navigator.share) {
      return navigator.share({ title: "Лаборатория здоровья", text: text, url: url }).then(function () { return "shared"; }, function (err) {
        if (isUserCancel(err)) return "cancelled";
        return copyText(full);
      });
    }
    return copyText(full);
  }
  function copySmart(full) {
    if (name === "web") return copyText(full);
    return bridgeSupports("VKWebAppCopyText").then(function (ok) {
      if (!ok) return copyText(full);
      return bridgeSend("VKWebAppCopyText", { text: full }).then(function () { return "copied"; }, function () { return copyText(full); });
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function wrapLines(ctx, text, max) {
    var words = String(text || "").split(/\s+/).filter(Boolean);
    var lines = [];
    var line = "";
    words.forEach(function (word) {
      var next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > max) { lines.push(line); line = word; }
      else line = next;
    });
    if (line) lines.push(line);
    return lines;
  }
  function leaf(ctx, x, y, scale, flip) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip ? -scale : scale, scale);
    ctx.beginPath();
    ctx.moveTo(0, 46);
    ctx.bezierCurveTo(18, 20, 36, 8, 58, 0);
    ctx.bezierCurveTo(34, 18, 18, 36, 8, 58);
    ctx.closePath();
    ctx.fillStyle = "#4f7d2e";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, 40);
    ctx.bezierCurveTo(16, 22, 28, 12, 46, 6);
    ctx.strokeStyle = "#c49a3c";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  /* Плашка уже говорит «Совет дня», поэтому тот же префикс из текста убираем. */
  function cardAdvice(text) {
    var body = scrub(text);
    body = body.replace(/^Совет дня от «Лаборатории здоровья»:\s*/i, "");
    body = body.replace(/^Совет дня:\s*/i, "");
    if (!body) return "Полезное о здоровье каждый день";
    return body.charAt(0).toUpperCase() + body.slice(1);
  }
  /* Карточка истории 1080×1920, фон «Летняя усадьба»:
     акварельный пейзаж сверху, ромашки и травы снизу, текст на бумаге.
     Плашка зависит от содержания: совет дня, задача дня или результат.
     На самой картинке нет адресов площадок — только подпись «Лаборатория здоровья». */
  var gardenImg = null;
  var gardenWaiters = [];
  function gardenImageReady() {
    return !!(gardenImg && gardenImg.complete && gardenImg.naturalWidth);
  }
  function loadGardenImage() {
    if (gardenImg || typeof Image !== "function") return;
    gardenImg = new Image();
    gardenImg.onload = function () {
      var waiters = gardenWaiters.splice(0);
      waiters.forEach(function (fn) { fn(); });
    };
    gardenImg.onerror = function () {
      var waiters = gardenWaiters.splice(0);
      waiters.forEach(function (fn) { fn(); });
    };
    var ps = document.querySelector('script[src*="js/platform.js"]');
    gardenImg.src = ps ? ps.src.replace(/js\/platform\.js.*$/, "") + "assets/logic/street_bg.webp" : "assets/logic/street_bg.webp";
  }
  function whenGardenImage() {
    loadGardenImage();
    if (gardenImageReady() || !gardenImg) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false;
      function fin() { if (!done) { done = true; resolve(); } }
      gardenWaiters.push(fin);
      setTimeout(fin, 2500);
    });
  }
  loadGardenImage();

  function gardenRng(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function gardenWrap(ctx, text, max) {
    var words = String(text || "").split(/[ \\t\\n\\r\\f]+/).filter(Boolean);
    var lines = [], line = "";
    words.forEach(function (word) {
      var next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > max) { lines.push(line); line = word; }
      else line = next;
    });
    if (line) lines.push(line);
    return lines;
  }
  function gardenLeaf(ctx, x, y, len, ang, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.25, -len * 0.34, len * 0.75, -len * 0.30, len, 0);
    ctx.bezierCurveTo(len * 0.75, len * 0.30, len * 0.25, len * 0.34, 0, 0);
    ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    ctx.beginPath(); ctx.moveTo(len * 0.08, 0); ctx.quadraticCurveTo(len * 0.5, -len * 0.03, len * 0.9, 0);
    ctx.strokeStyle = "rgba(255,250,230,0.45)"; ctx.lineWidth = Math.max(1.5, len * 0.025); ctx.stroke();
    ctx.restore();
  }
  function gardenPaperNoise(ctx) {
    var R = gardenRng(3);
    ctx.save();
    for (var i = 0; i < 2600; i++) {
      ctx.globalAlpha = 0.06 * (0.3 + R() * 0.7);
      ctx.fillStyle = R() < 0.5 ? "#6b5a3a" : "#ffffff";
      ctx.fillRect(R() * 1080, R() * 1920, 1 + R() * 2, 1 + R() * 2);
    }
    ctx.restore();
  }
  function gardenTracked(ctx, label, cx, cy, gap) {
    var chars = label.split(""), total = 0;
    chars.forEach(function (c) { total += ctx.measureText(c).width + gap; });
    total -= gap;
    var x = cx - total / 2, prev = ctx.textAlign;
    ctx.textAlign = "left";
    chars.forEach(function (c) { ctx.fillText(c, x, cy); x += ctx.measureText(c).width + gap; });
    ctx.textAlign = prev;
    return total;
  }
  function cardKind(text) {
    var t = scrub(text);
    if (/^Задача дня/i.test(t)) return "task";
    if (/^Мой результат/i.test(t)) return "result";
    return "tip";
  }
  var GARDEN_BADGE = { tip: "СОВЕТ ДНЯ", task: "ЗАДАЧА ДНЯ", result: "МОЙ РЕЗУЛЬТАТ" };
  function cardBody(text, kind) {
    var body = scrub(text);
    if (kind === "tip") {
      body = body.replace(/^Совет дня от «Лаборатории здоровья»:\s*/i, "").replace(/^Совет дня:\s*/i, "");
      if (!body) return "Полезное о здоровье каждый день";
    } else if (kind === "task") {
      body = body.replace(/^Задача дня в «Лаборатории здоровья»:\s*/i, "").replace(/^Задача дня:\s*/i, "");
    } else if (kind === "result") {
      body = body.replace(/^Мой результат в игре\s*/i, "В игре ").replace(/\s*от «Лаборатории здоровья»/i, "");
    }
    body = body.replace(/(ступень) (\d+)/gi, "$1\u00a0$2").replace(/(\d+) из (\d+)/gi, "$1\u00a0из\u00a0$2");
    return body.charAt(0).toUpperCase() + body.slice(1);
  }
  function bgGarden(ctx) {
    var W = 1080, H = 1920;
    ctx.fillStyle = "#f7f0de"; ctx.fillRect(0, 0, W, H);
    var img = gardenImg;
    if (img && img.complete && img.naturalWidth) {
      var s = W / img.naturalWidth;
      var srcY = 230, srcH = 560;
      ctx.drawImage(img, 0, srcY, img.naturalWidth, srcH, 0, 0, W, srcH * s);
      var fadeTop = srcH * s - 150;
      var f = ctx.createLinearGradient(0, fadeTop, 0, srcH * s);
      f.addColorStop(0, "rgba(247,240,222,0)"); f.addColorStop(1, "rgba(247,240,222,1)");
      ctx.fillStyle = f; ctx.fillRect(0, fadeTop, W, 160);
      var bH = 220;
      ctx.drawImage(img, 0, img.naturalHeight - bH, img.naturalWidth, bH, 0, H - bH * s, W, bH * s);
      var bt = H - bH * s;
      var f2 = ctx.createLinearGradient(0, bt, 0, bt + 120);
      f2.addColorStop(0, "rgba(247,240,222,1)"); f2.addColorStop(1, "rgba(247,240,222,0)");
      ctx.fillStyle = f2; ctx.fillRect(0, bt, W, 130);
    }
    gardenPaperNoise(ctx);
  }
  function drawGardenText(ctx, kind, body) {
    var label = GARDEN_BADGE[kind];
    var badgeY = 760, top = 860, bottom = 1340, maxW = 820, reserve = 70;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#1f3d20";
    ctx.font = "800 52px Nunito, Segoe UI, sans-serif";
    var tw = gardenTracked(ctx, label, 540, badgeY, 12);
    ctx.strokeStyle = "#b8862f"; ctx.lineWidth = 6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(540 - tw / 2, badgeY + 54); ctx.lineTo(540 + tw / 2, badgeY + 54); ctx.stroke();

    var size = kind === "task" ? 92 : 74, lines = [], lh;
    while (true) {
      ctx.font = "600 " + size + "px Lora, Georgia, serif";
      lines = gardenWrap(ctx, body, maxW);
      lh = Math.round(size * 1.3);
      if (lines.length * lh <= bottom - top - reserve || size <= 42) break;
      size -= 2;
    }
    var block = lines.length * lh;
    var area = bottom - top - reserve;
    var y = top + Math.max(0, (area - block) / 2);
    ctx.fillStyle = "#1f3d20"; ctx.textAlign = "center"; ctx.textBaseline = "top";
    lines.forEach(function (line) {
      ctx.fillText(line, 540, y); y += lh;
    });
    var oy = y + 56;
    ctx.strokeStyle = "#c49a3c"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(360, oy); ctx.lineTo(500, oy); ctx.moveTo(580, oy); ctx.lineTo(720, oy); ctx.stroke();
    gardenLeaf(ctx, 540, oy, 34, Math.PI, "#4f7d2e");
    gardenLeaf(ctx, 540, oy, 34, 0, "#4f7d2e");
    ctx.beginPath(); ctx.arc(540, oy, 7, 0, Math.PI * 2); ctx.fillStyle = "#c49a3c"; ctx.fill();

    ctx.textBaseline = "middle";
    ctx.fillStyle = "#8a6a1f"; ctx.font = "700 48px Nunito, Segoe UI, sans-serif";
    ctx.fillText("Лаборатория здоровья", 540, 1420);
    ctx.fillStyle = "#4f4e45"; ctx.font = "600 30px Nunito, Segoe UI, sans-serif";
    ctx.fillText("Перед применением посоветуйтесь с врачом.", 540, 1486);
  }
  function drawCard(text) {
    var canvas = document.createElement("canvas");
    if (!canvas || typeof canvas.getContext !== "function") return "";
    var ctx = canvas.getContext("2d");
    if (!ctx || typeof ctx.measureText !== "function") return "";
    canvas.width = 1080;
    canvas.height = 1920;
    loadGardenImage();
    bgGarden(ctx);
    var kind = cardKind(text);
    drawGardenText(ctx, kind, cardBody(text, kind));
    try { return canvas.toDataURL("image/jpeg", 0.92); }
    catch (e) { return ""; }
  }
  function drawChip() {
    var canvas = document.createElement("canvas");
    if (!canvas || typeof canvas.getContext !== "function") return "";
    var ctx = canvas.getContext("2d");
    if (!ctx) return "";
    canvas.width = 900;
    canvas.height = 180;
    ctx.clearRect(0, 0, 900, 180);
    ctx.fillStyle = "#c49a3c";
    roundRect(ctx, 20, 20, 860, 140, 70);
    ctx.fill();
    ctx.fillStyle = "#1f3d20";
    ctx.font = "800 64px Nunito, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Открыть игру", 450, 90);
    try { return canvas.toDataURL("image/png"); }
    catch (e) { return ""; }
  }
  function storyPayload(card, withSticker) {
    var link = appUrl();
    var payload = {
      background_type: "image",
      blob: card,
      locked: true,
      attachment: { text: "open", type: "url", url: link }
    };
    /* Стикер-ссылка (action_type: link) есть в историях ВК.
       В Одноклассниках clickable_zones не поддерживаются — там только кнопка attachment. */
    if (withSticker && name === "vk") {
      var chip = drawChip();
      if (chip) {
        payload.stickers = [{
          sticker_type: "renderable",
          sticker: {
            content_type: "image",
            blob: chip,
            can_delete: true,
            transform: { gravity: "center_bottom", relation_width: 0.72 },
            clickable_zones: [{
              action_type: "link",
              action: { link: link, tooltip_text_key: "tooltip_open_default" },
              clickable_area: [{ x: 0, y: 0 }, { x: 900, y: 0 }, { x: 900, y: 180 }, { x: 0, y: 180 }]
            }]
          }
        }];
      }
    }
    return payload;
  }
  function fontsReady() {
    try {
      if (document.fonts && document.fonts.ready) return Promise.resolve(document.fonts.ready).catch(function () {});
    } catch (e) {}
    return Promise.resolve();
  }
  function publishStory(text) {
    return Promise.all([fontsReady(), whenGardenImage()]).then(function () {
      var card = drawCard(text);
      if (!card || card.indexOf("data:image/") !== 0) return "failed";
      var payload = storyPayload(card, true);
      return bridgeSend("VKWebAppShowStoryBox", payload).then(function () { return "shared"; }, function (err) {
        if (isUserCancel(err)) return "cancelled";
        if (!payload.stickers) return "failed";
        delete payload.stickers;
        return bridgeSend("VKWebAppShowStoryBox", payload).then(function () { return "shared"; }, function (err2) {
          if (isUserCancel(err2)) return "cancelled";
          return "failed";
        });
      });
    });
  }

  var offerCache = { mode: "hidden", label: "", copy: false };
  var offerPromise = null;
  function refreshOffer() {
    if (offerPromise) return offerPromise;
    offerPromise = new Promise(function (resolve) {
      if (name === "web") {
        var system = !!(navigator.share);
        offerCache = system
          ? { mode: "system", label: "Поделиться", copy: true }
          : { mode: "copy", label: "Скопировать", copy: true };
        resolve(offerCache);
        return;
      }
      Promise.all([
        bridgeSupports("VKWebAppShowStoryBox"),
        bridgeSupports("VKWebAppCopyText")
      ]).then(function (pair) {
        if (pair[0]) offerCache = { mode: "story", label: "Поделиться", copy: !!pair[1] };
        else if (pair[1]) offerCache = { mode: "copy", label: "Скопировать", copy: true };
        else offerCache = { mode: "hidden", label: "", copy: false };
        resolve(offerCache);
      }, function () {
        offerCache = { mode: "hidden", label: "", copy: false };
        resolve(offerCache);
      });
    });
    return offerPromise;
  }
  function share(text) {
    var clean = scrub(text);
    var url = appUrl();
    var full = clean + "\n" + url;
    return refreshOffer().then(function (offer) {
      if (offer.mode === "hidden") return "failed";
      if (offer.mode === "system") return shareOutside(clean, full, url);
      if (offer.mode === "copy") return copySmart(full);
      return publishStory(clean).then(function (result) {
        if (result === "shared" || result === "cancelled") return result;
        return offer.copy ? copySmart(full) : "failed";
      });
    });
  }
  function cloudInit() {
    return (window.LZCloud && LZCloud.start) ? LZCloud.start() : Promise.resolve();
  }
  function applyCommunities() {
    if (!document || typeof document.querySelectorAll !== "function") return;
    var nodes = document.querySelectorAll("[data-community]");
    for (var i = nodes.length - 1; i >= 0; i--) {
      var el = nodes[i];
      var which = el.getAttribute("data-community");
      if (name !== "web" && name !== which) {
        if (el.parentNode) el.parentNode.removeChild(el);
        continue;
      }
      var href = LINKS[which] && LINKS[which].group;
      if (!href) {
        if (el.parentNode) el.parentNode.removeChild(el);
        continue;
      }
      el.hidden = false;
      if (el.removeAttribute) el.removeAttribute("hidden");
      el.href = href;
      if (el.setAttribute) {
        el.setAttribute("href", href);
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener");
      }
    }
  }
  function applyConfig(data) {
    data = data || {};
    var dark = data.appearance === "dark" || data.scheme === "space_gray" || data.scheme === "vkcom_dark";
    if (data.appearance || data.scheme) document.documentElement.setAttribute("data-scheme", dark ? "dark" : "light");
    var insets = data.insets || {};
    var style = document.documentElement.style;
    if (!style || !style.setProperty) return;
    ["top", "right", "bottom", "left"].forEach(function (side) {
      var n = Number(insets[side]);
      if (isFinite(n) && n >= 0) style.setProperty("--vk-inset-" + side, Math.round(n) + "px");
    });
  }
  function listenBridge() {
    bridgeReady(2000).then(function (bridge) {
      if (!bridge || typeof bridge.subscribe !== "function") return;
      bridge.subscribe(function (event) {
        var detail = event && event.detail;
        if (!detail) return;
        if (detail.type === "VKWebAppUpdateConfig") applyConfig(detail.data || {});
        if (detail.type === "VKWebAppViewHide") {
          document.documentElement.setAttribute("data-view", "hidden");
          try { if (window.__lzAudio && window.__lzAudio.suspend) window.__lzAudio.suspend(); } catch (e) {}
        }
        if (detail.type === "VKWebAppViewRestore") {
          document.documentElement.setAttribute("data-view", "visible");
          try { if (window.__lzAudio && window.__lzAudio.resume) window.__lzAudio.resume(); } catch (e2) {}
        }
      });
    });
  }
  var adapters = {
    web: {
      init: function () { return Promise.resolve(); },
      saveProgress: function () { return Promise.resolve(); },
      showAd: function () { return Promise.resolve(false); }
    },
    vk: {
      init: cloudInit,
      saveProgress: function () { return (window.LZCloud && LZCloud.flush) ? LZCloud.flush() : Promise.resolve(); },
      showAd: function () { return Promise.resolve(false); }
    },
    ok: {
      init: cloudInit,
      saveProgress: function () { return (window.LZCloud && LZCloud.flush) ? LZCloud.flush() : Promise.resolve(); },
      showAd: function () { return Promise.resolve(false); }
    }
  };

  window.Platform = {
    name: name,
    isEmbedded: name !== "web",
    launch: launchPlatform(),
    family: family(),
    appUrl: appUrl(),
    groupUrl: name === "web" ? "" : LINKS[name].group,
    methodAllowed: methodAllowed,
    offerNow: function () { return offerCache; },
    offer: function () { return refreshOffer(); },
    storyCard: function (text) { return drawCard(text); },
    init: function () { return adapters[name].init().catch(function () {}); },
    share: function (text) { return share(text).catch(function () { return "failed"; }); },
    saveProgress: function (state) { return adapters[name].saveProgress(state).catch(function () {}); },
    showAd: function () { return adapters[name].showAd(); },
    userInfo: userInfo,
    /* Таблица рекордов выключена: нет VKWebAppShowLeaderBoardBox и нет сети. */
    vk: { appId: VK_APP_ID || Number(params.get("vk_app_id")) || 0 },
    leaderboard: {
      enabled: false,
      submit: function () { return Promise.resolve(false); },
      top: function () { return Promise.resolve([]); }
    }
  };
  document.documentElement.setAttribute("data-platform", name);
  try {
    if (name !== "web" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      document.documentElement.setAttribute("data-scheme", "dark");
    }
  } catch (e) {}
  applyCommunities();
  listenBridge();
  refreshOffer();
})();
