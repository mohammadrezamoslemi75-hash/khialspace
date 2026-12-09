/* =====================================================================
   فضای خیال — murmuration.js
   ---------------------------------------------------------------------
   پورت نیتیو (بدون React) کامپوننت MurmurationWordmark:
   دسته‌ای از سارها روی آسمانِ گرگ‌ومیش که با جریانِ curl-noise تا می‌پیچد،
   هر چند ثانیه پرنده‌به‌پرنده کلمه‌ی برند را می‌سازد، نگه می‌دارد و دوباره
   پراکنده می‌شود. نشانگر موس شاهین است: دسته دورش باز می‌شود و پشتش بسته.
   یک بوم ۲بعدی؛ هر پرنده دو خطِ بال است که در دو پاسِ عمق batch می‌شود.

   پیکربندی (اختیاری، پیش از بارگذاری): window.KH_MMW = { word, birds,
   preset, palette, flyFor, holdFor, reeds, interactive, fontFamily }
   پیش‌فرض: word = "KHIAL" با فونت Archivo Black (فونت لاتین سایت).
   ===================================================================== */
(function () {
  "use strict";

  window.KH_MMW_VER = 2; /* نشانگر نسخه — برای تشخیص JS کهنه در مرورگر داخلی */

  var CFG = {
    word: "KHIAL",
    birds: 4200,
    preset: "dusk",
    palette: null,
    flyFor: 7,
    holdFor: 6.2, /* درخواست کاربر: کلمه ~۳ ثانیه بیشتر ثابت بماند (۳٫۲ → ۶٫۲) */
    reeds: true,
    interactive: true,
    /* فونتِ لاتین سایت (حالت EN) — Archivo Black خودمیزبانی‌شده */
    fontFamily: '"Archivo Black", "Arial Black", "Helvetica Neue", Arial, sans-serif',
  };
  var OVR = window.KH_MMW || {};
  Object.keys(OVR).forEach(function (k) { if (k in CFG) CFG[k] = OVR[k]; });
  CFG.word = String(CFG.word || "KHIAL").toUpperCase(); /* کلمه‌ی برند همیشه کاپیتال */

  var PRESETS = {
    dusk: { skyTop: "#1d2b44", skyLow: "#e89a6a", sun: "#ffd2a0", ink: "#14100f" },
    dawn: { skyTop: "#9fb4c9", skyLow: "#f3d6c2", sun: "#fff3df", ink: "#1f2329" },
    paper: { skyTop: "#efe9dd", skyLow: "#e6ddcc", sun: "#ffffff", ink: "#1a1714" },
    night: { skyTop: "#05070d", skyLow: "#1a2236", sun: "#4a5d86", ink: "#dfe6f5" }
  };

  /* ---------- کمک‌تابع‌های خالص (همان‌قدِ کامپوننت اصلی) ---------- */

  /* PRNG کوچک دانه‌دار (mulberry32) */
  function mmwRandom(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* جریان بی‌واگرایی (curl) در نقطه‌ی (x, y) در فضای واحدی و زمان t:
     واگرا نیست، پس پرنده‌ها را نه در یک نقطه انبار می‌کند نه پاره می‌کند. */
  function mmwCurl(x, y, t) {
    var a = 1.7 * x + t;
    var b = 1.3 * y - 0.6 * t;
    var c = 2.9 * y + 1.1 * x - 0.8 * t;
    var d = 4.3 * x - 3.7 * y + 1.3 * t;
    var dpdx = 1.7 * Math.cos(a) * Math.cos(b) + 0.6 * 1.1 * Math.cos(c) - 0.35 * 4.3 * Math.sin(d);
    var dpdy = -1.3 * Math.sin(a) * Math.sin(b) + 0.6 * 2.9 * Math.cos(c) + 0.35 * 3.7 * Math.sin(d);
    return [dpdy, -dpdx];
  }

  /* مرکز سرگردان دسته در فضای واحدی */
  function mmwCentre(t) {
    return [0.42 * Math.sin(t * 0.21) + 0.12 * Math.sin(t * 0.53 + 1), 0.16 * Math.sin(t * 0.33 + 2) - 0.08];
  }

  /* smoothstep */
  function mmwEase(k) {
    var x = k < 0 ? 0 : k > 1 ? 1 : k;
    return x * x * (3 - 2 * x);
  }

  /* جفت‌کردن هر پرنده با یک نقطه‌ی کلمه؛ ترتیب شافل می‌شود تا کلمه از
     همه‌جا همزمان پر شود، نه حرف‌به‌حرف. */
  function mmwAssign(birds, points, seed) {
    var out = new Int32Array(birds);
    if (points <= 0) return out.fill(-1);
    var order = new Int32Array(points);
    for (var i = 0; i < points; i++) order[i] = i;
    var rand = mmwRandom(seed);
    for (var j = points - 1; j > 0; j--) {
      var k = Math.floor(rand() * (j + 1));
      var tmp = order[j]; order[j] = order[k]; order[k] = tmp;
    }
    for (var b = 0; b < birds; b++) out[b] = order[b % points];
    return out;
  }

  /* رنگ hex با آلفا؛ هر چیز دیگری دست‌نخورده برمی‌گردد */
  function mmwAlpha(hex, alpha) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return hex;
    var h = m[1].length === 3 ? m[1].split("").map(function (c) { return c + c; }).join("") : m[1];
    return "rgba(" + parseInt(h.slice(0, 2), 16) + "," + parseInt(h.slice(2, 4), 16) + "," + parseInt(h.slice(4, 6), 16) + "," + alpha + ")";
  }

  /* ---------- راه‌اندازی ---------- */
  var root = document.getElementById("skyHero");
  var canvas = document.getElementById("mmwCanvas");
  if (!root || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var colors = {};
  var pp = PRESETS[CFG.preset] || PRESETS.dusk;
  ["skyTop", "skyLow", "sun", "ink"].forEach(function (k) { colors[k] = (CFG.palette && CFG.palette[k]) || pp[k]; });
  root.style.setProperty("--mmw-sky", colors.skyTop);

  var reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  var w = 1, h = 1, dpr = 1, n = 0;
  var raf = 0, running = false, visible = true, alive = true;
  var sky = null; /* بوم پیش‌رندر آسمان: گرادیان، خورشید، دانه، نی‌زار */
  /* به‌ازای هر پرنده: مختصات، سرعت (px)، عمق، فاز بال، ایندکس هدف */
  var px, py, vx, vy, depth, phase, target;
  var tx = new Float32Array(0), ty = new Float32Array(0);
  var hx = -1e5, hy = -1e5; /* شاهین (نشانگر) */
  var last = 0, clock = 0;
  var rand = mmwRandom(11);

  function layout() {
    var rect = root.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    /* آسمان: گرادیان عمودی + هاله‌ی خورشید پایین افق + دانه‌ی فیلم */
    sky = document.createElement("canvas");
    sky.width = canvas.width;
    sky.height = canvas.height;
    var s = sky.getContext("2d");
    if (s) {
      s.setTransform(dpr, 0, 0, dpr, 0, 0);
      var g = s.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, colors.skyTop);
      g.addColorStop(0.78, colors.skyLow);
      g.addColorStop(1, colors.skyLow);
      s.fillStyle = g;
      s.fillRect(0, 0, w, h);
      var sun = s.createRadialGradient(w * 0.62, h * 0.86, 0, w * 0.62, h * 0.86, Math.max(w, h) * 0.55);
      sun.addColorStop(0, colors.sun);
      sun.addColorStop(0.25, mmwAlpha(colors.sun, 0.5));
      sun.addColorStop(1, mmwAlpha(colors.sun, 0));
      s.globalAlpha = 0.55;
      s.fillStyle = sun;
      s.fillRect(0, 0, w, h);
      s.globalAlpha = 1;
      var gr = mmwRandom(5);
      for (var i = 0; i < (w * h) / 10; i++) {
        s.fillStyle = gr() < 0.5 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.035)";
        s.fillRect(gr() * w, gr() * h, 1, 1);
      }
      if (CFG.reeds) {
        /* نی‌زار پایین کادر؛ ساقه‌ها با باد خم */
        s.strokeStyle = colors.ink;
        s.fillStyle = colors.ink;
        var base = h - Math.max(6, h * 0.012);
        s.fillRect(0, base, w, h - base);
        for (var x = -10; x < w + 10; x += 2 + gr() * 9) {
          if (gr() < 0.18) x += gr() * 30;
          var tall = Math.pow(gr(), 1.6) * Math.max(34, h * 0.13) + 6;
          var lean = (gr() - 0.3) * 10;
          s.lineWidth = 0.6 + gr() * 1.2;
          s.beginPath();
          s.moveTo(x, base + 2);
          s.quadraticCurveTo(x + lean * 0.3, base - tall * 0.6, x + lean, base - tall);
          s.stroke();
          if (gr() < 0.07) {
            s.beginPath();
            s.ellipse(x + lean, base - tall - 4, 1.8, 6, lean * 0.04, 0, Math.PI * 2);
            s.fill();
          }
        }
      }
    }

    /* کلمه: نمونه‌برداری به نقاط روی ماسک ۱× */
    var m = document.createElement("canvas");
    m.width = w;
    m.height = h;
    var mc = m.getContext("2d", { willReadFrequently: true });
    var pts = [];
    if (mc) {
      mc.font = "900 100px " + CFG.fontFamily;
      var wordW = mc.measureText(CFG.word || " ").width || 1;
      var size = Math.min(((w * 0.74) / wordW) * 100, (h * 0.4) / 0.72);
      mc.font = "900 " + size + "px " + CFG.fontFamily;
      mc.textAlign = "center";
      mc.textBaseline = "middle";
      mc.fillText(CFG.word || " ", w / 2, h * 0.44);
      var img = mc.getImageData(0, 0, w, h).data;
      var step = Math.max(2, Math.round(Math.sqrt((w * h) / 90000)));
      for (var y = 0; y < h; y += step) {
        for (var x2 = 0; x2 < w; x2 += step) {
          if (img[(y * w + x2) * 4 + 3] > 128) pts.push(x2 + (rand() - 0.5) * step, y + (rand() - 0.5) * step);
        }
      }
    }
    var txs = [], tys = [];
    for (var p = 0; p < pts.length; p += 2) { txs.push(pts[p]); tys.push(pts[p + 1]); }
    tx = new Float32Array(txs);
    ty = new Float32Array(tys);

    /* دسته را به اندازه‌ی صفحه مقیاس بده و مثل ابرِ شل بکار */
    var want = Math.round(Math.max(600, Math.min(9000, CFG.birds)) * Math.min(1, (w * h) / (1440 * 860)));
    if (want !== n) {
      n = Math.max(500, want);
      px = new Float32Array(n); py = new Float32Array(n);
      vx = new Float32Array(n); vy = new Float32Array(n);
      depth = new Float32Array(n); phase = new Float32Array(n);
      for (var b = 0; b < n; b++) {
        var a = rand() * Math.PI * 2;
        var r = Math.sqrt(rand());
        px[b] = w * 0.5 + Math.cos(a) * r * w * 0.22;
        py[b] = h * 0.4 + Math.sin(a) * r * h * 0.16;
        depth[b] = 0.55 + rand() * 0.45;
        phase[b] = rand() * Math.PI * 2;
      }
    }
    target = mmwAssign(n, tx.length, 23);
  }

  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (!visible) { last = now; return; }
    /* کاهش‌انیمیشن: دسته کشیده می‌شود ولی حرکت نمی‌کند */
    var dt = reduced ? 0 : Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;

    var fly = Math.max(1, CFG.flyFor);
    var cycle = fly + 2.4 + Math.max(0.5, CFG.holdFor) + 0.6;
    var tc = clock % cycle;
    /* pull: ۰→۱ هنگام شکل‌گیری، ۱ هنگام نگه‌داشتن، ۱→۰ هنگام رهاسازی */
    var pull = 0;
    if (tc > fly && tc <= fly + 2.4) pull = mmwEase((tc - fly) / 2.4);
    else if (tc > fly + 2.4 && tc <= fly + 2.4 + CFG.holdFor) pull = 1;
    else if (tc > fly + 2.4 + CFG.holdFor) pull = 1 - mmwEase((tc - fly - 2.4 - CFG.holdFor) / 0.6);

    var u = Math.min(w, h);
    var cen = mmwCentre(clock);
    var cxp = w / 2 + cen[0] * w * 0.5;
    var cyp = h * 0.42 + cen[1] * h;
    var t = clock * 0.35;
    var hawk = CFG.interactive && hx > -1e4;
    var hawkR = u * 0.16;

    for (var i = 0; i < n; i++) {
      var x = px[i], y = py[i];
      var ax = 0, ay = 0;
      /* پرواز آزاد: جریان دسته را می‌چرخاند، مرکز آن را نگه می‌دارد */
      var fx = (x - w / 2) / u;
      var fy = (y - h / 2) / u;
      var cv = mmwCurl(fx * 2.2 + depth[i] * 0.25, fy * 2.2, t);
      var free = 1 - pull;
      ax += cv[0] * 420 * free;
      ay += cv[1] * 420 * free;
      var dxC = cxp - x;
      var dyC = (cyp - y) * 1.6;
      var dC = Math.hypot(dxC, dyC) / u;
      var hold = dC < 0.14 ? 0.15 : 0.15 + (dC - 0.14) * 6;
      ax += dxC * hold * 2.2 * free;
      ay += dyC * hold * 1.6 * free;
      /* شکل‌گیری: فنر به نقطه‌ی پرنده در کلمه */
      var ti = target[i];
      if (pull > 0 && ti >= 0) {
        ax += (tx[ti] - x) * 9 * pull - vx[i] * 3.2 * pull;
        ay += (ty[ti] - y) * 9 * pull - vy[i] * 3.2 * pull;
      }
      /* شاهین: هلِ سخت به بیرونِ شعاعش */
      if (hawk) {
        var dx = x - hx, dy = y - hy;
        var d2 = dx * dx + dy * dy;
        if (d2 < hawkR * hawkR) {
          var d = Math.sqrt(d2) + 0.01;
          var f = (1 - d / hawkR) * 5200;
          ax += (dx / d) * f;
          ay += (dy / d) * f;
        }
      }
      var nvx = (vx[i] + ax * dt) * (1 - 1.1 * dt);
      var nvy = (vy[i] + ay * dt) * (1 - 1.1 * dt);
      var sp = Math.hypot(nvx, nvy);
      var cap = 520 + 380 * pull;
      if (sp > cap) { nvx = (nvx / sp) * cap; nvy = (nvy / sp) * cap; }
      vx[i] = nvx; vy[i] = nvy;
      px[i] = x + nvx * dt;
      py[i] = y + nvy * dt;
      phase[i] += dt * (9 + sp * 0.02);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (sky) ctx.drawImage(sky, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* دو پاسِ عمق: پرنده‌های نزدیک پررنگ‌تر و سنگین‌تر */
    for (var pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      for (var j = 0; j < n; j++) {
        var near = depth[j] > 0.78;
        if ((pass === 1) !== near) continue;
        var s2 = (1.6 + depth[j] * 2.2) * (1 - 0.35 * pull);
        var spj = Math.hypot(vx[j], vy[j]) + 0.001;
        var dxj = vx[j] / spj;
        var dyj = vy[j] / spj;
        var flap = 0.55 + 0.45 * Math.sin(phase[j]);
        var bx = px[j], by = py[j];
        /* یک «v»: دو بالِ به‌عقب از بدنه، باز و بسته */
        var wx = -dxj * s2, wy = -dyj * s2;
        var nx = -dyj * s2 * flap, ny = dxj * s2 * flap;
        ctx.moveTo(bx + wx + nx, by + wy + ny);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + wx - nx, by + wy - ny);
      }
      ctx.strokeStyle = colors.ink;
      ctx.globalAlpha = pass === 0 ? 0.55 : 0.92;
      ctx.lineWidth = pass === 0 ? 0.9 : 1.25;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function onMove(e) {
    var b = canvas.getBoundingClientRect();
    hx = e.clientX - b.left;
    hy = e.clientY - b.top;
  }
  function onLeave() { hx = -1e5; hy = -1e5; }

  layout();
  raf = requestAnimationFrame(frame);
  running = true;
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerleave", onLeave);

  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function () { layout(); });
    ro.observe(root);
  } else {
    window.addEventListener("resize", function () { layout(); });
  }
  if (window.IntersectionObserver) {
    var io = new IntersectionObserver(function (entries) {
      visible = entries[0] ? entries[0].isIntersecting : true;
    });
    io.observe(root);
  }
  /* فونت دیر لود شود، کلمه با فونت جایگزین نمونه نشده باشد */
  var relayout = function () { if (alive) layout(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout).catch(function () {});
  if (document.fonts && document.fonts.load) {
    document.fonts.load('900 100px "Archivo Black"').then(relayout).catch(function () {});
  }

  /* رابط تست/کنترل: توقف حلقه برای اسکرین‌شات در مرورگر داخلی */
  window.KH_MMW_API = {
    stop: function () { alive = false; cancelAnimationFrame(raf); running = false; },
    start: function () {
      if (running) return;
      alive = true; running = true; last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    relayout: relayout,
    state: function () { return { w: w, h: h, birds: n, points: tx.length, clock: clock, pullClock: clock % (Math.max(1, CFG.flyFor) + 2.4 + Math.max(0.5, CFG.holdFor) + 0.6) }; }
  };
})();
