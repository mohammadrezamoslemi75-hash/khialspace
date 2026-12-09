/* =====================================================================
   فضای خیال — main.js
   پیش‌بارگذار، نویگیشن چسبان، ظهور تدریجی بخش‌ها، پارالاکس گالری،
   تیکر برند و توابع کمکی فارسی.
   (سبد خرید، دیوار و میز در shop.js است)
   ===================================================================== */
(function () {
  "use strict";

  /* ---------- توابع کمکی ---------- */
  /* ---------- زبان (fa | en) ---------- */
  var LANG = "fa";
  try { if (localStorage.getItem("khial-lang") === "en") LANG = "en"; } catch (e) {}

  var FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
  function fa(input) {
    if (isEn()) return String(input); /* در انگلیسی ارقام لاتین می‌مانند */
    return String(input).replace(/\d/g, function (d) { return FA_DIGITS[+d]; });
  }
  /* جداکننده هزارگان فارسی: 4800000 → «۴٬۸۰۰٬۰۰۰» */
  function money(n) {
    var sep = isEn() ? "," : "٬";
    var s = String(Math.round(n));
    var out = "";
    while (s.length > 3) {
      out = sep + s.slice(-3) + out;
      s = s.slice(0, -3);
    }
    return fa(s + out);
  }
  /* قیمت فشرده به هزار تومان برای فلپ‌برد: 4800000 → «۴٬۸۰۰» */
  function moneyK(n) {
    return money(Math.round(n / 1000));
  }
  function reduced() {
    return !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  window.KH = { lang: LANG, fa: fa, money: money, moneyK: moneyK, reduced: reduced };
  var KH = window.KH;
  function isEn() { return KH.lang === "en"; }

  /* ---------- محصولات از بکند (در دسترس بود) ----------
     site-v2 استاتیک است؛ اگر سرور Express بالا باشد قیمت‌ها/موجودی تازه از
     دیتابیس می‌آیند. shop.js قبل از ساخت دیوار روی همین پرامیس صبر می‌کند و
     آرایه را درجا تعویض می‌کند؛ با file:// یا سرور خاموش، همان داده‌ی
     استاتیک products.js می‌ماند. */
  function apiGet(url) {
    return fetch(url, { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  window.KH_PRODUCTS_READY =
    location.protocol !== "file:" && window.fetch
      ? Promise.all([apiGet("/api/products"), apiGet("/api/health")]).then(function (res) {
          /* درگاه پرداخت فعال است یا نه — متن تسویه بر همان اساس انتخاب می‌شود */
          if (res[1]) window.KH_GATEWAY = !!res[1].gateway;
          return res[0] && res[0].length ? res[0] : null;
        })
      : Promise.resolve(null);

  /* ---------- نویگیشن و بخش‌ها ---------- */
  var root = document.getElementById("root");
  var hero = document.getElementById("hero");
  var nav = document.getElementById("nav");

  var shop = null; /* توسط shop.js ثبت می‌شود */
  window.KH_registerShop = function (api) {
    shop = api;
    window.KH_shop = api; /* برای account.js: بستنِ کارتِ دیوار پیش از بازکردن پنجره‌ی حساب */
  };

  document.getElementById("navHome").addEventListener("click", function () {
    if (shop) shop.goHome(); else window.scrollTo({ top: 0 });
  });
  Array.prototype.forEach.call(document.querySelectorAll(".sk-link"), function (btn) {
    btn.addEventListener("click", function () {
      if (shop) shop.goSection(btn.getAttribute("data-go"));
    });
  });

  /* نویگیشن پس از خروج دیوار، شیشه‌ای می‌شود */
  var skyHero = document.getElementById("skyHero");
  function onScroll() {
    var limit = hero ? hero.offsetHeight - 90 : 600;
    nav.classList.toggle("sk-nav--solid", window.scrollY > limit);
    /* روی هیروی آسمان (گرگ‌ومیشِ تیره) متن ناوبری روشن می‌شود */
    var skyH = skyHero ? skyHero.offsetHeight : 0;
    nav.classList.toggle("sk-nav--sky", !!skyH && window.scrollY < skyH - 40);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- دارک مود ---------- */
  var darkBtn = document.getElementById("darkToggle");
  darkBtn.setAttribute("aria-pressed", document.documentElement.classList.contains("kh-dark") ? "true" : "false");
  darkBtn.addEventListener("click", function () {
    var dark = document.documentElement.classList.toggle("kh-dark");
    try { localStorage.setItem("khial-theme", dark ? "dark" : "light"); } catch (e) {}
    darkBtn.setAttribute("aria-pressed", dark ? "true" : "false");
  });

  /* ---------- زبان: سوییچ فارسی / English ---------- */
  var langBtn = document.getElementById("langToggle");
  /* متن اصلی فارسی یک بار از DOM نگه داشته می‌شود تا بازگشت به فارسی دقیق باشد؛
     متن‌های پویا (سبد، کارت، فلپ‌برد) در shop.js با همان KH.lang ساخته می‌شوند */
  var I18N = [];
  function collectI18N() {
    var q = function (s) { return document.querySelector(s); };
    var qa = function (s) { return document.querySelectorAll(s); };
    function txt(el, enText) { if (el) I18N.push({ el: el, prop: "textContent", fa: el.textContent, en: enText }); }
    function node(n, enText) { if (n) I18N.push({ el: n, prop: "nodeValue", fa: n.nodeValue, en: enText }); }
    function at(el, name, enText) { if (el) I18N.push({ el: el, prop: "attr:" + name, fa: el.getAttribute(name), en: enText }); }
    function rows(sel, list) {
      Array.prototype.forEach.call(qa(sel), function (el, i) { if (list[i]) txt(el, list[i]); });
    }
    I18N.push({ el: document, prop: "title", fa: document.title, en: "Khial Space \u2014 Collection 2024 | Demo Store" });
    txt(q(".sk-pre-meta > span:first-child"), "Preparing the gallery");
    at(q("#pre"), "aria-label", "Loading");
    at(q("#hero"), "aria-label", "The Khial shop");
    at(q("#navHome"), "aria-label", "Khial Space \u2014 home");
    at(q(".sk-links"), "aria-label", "Sections");
    at(langBtn, "aria-label", "\u062a\u063a\u06cc\u06cc\u0631 \u0628\u0647 \u0641\u0627\u0631\u0633\u06cc");
    rows(".sk-link", ["Decks", "Workshop", "Lookbook", "About"]);
    var eyebrow = q("#kh-decks .sk-eyebrow");
    node(eyebrow && eyebrow.firstChild, "Collection 2024 \u00b7 ");
    txt(q("#kh-decks .sk-h2"), "Eight works. Cut from script, built by hand.");
    txt(q("#kh-decks .sk-lede"), "Every piece is cut from metal and wood and carries Persian calligraphy; from cylinder pen holders to cube candle holders. Pick one and let it share a story with your home.");
    txt(q("#kh-workshop .sk-eyebrow"), "Our workshop");
    txt(q("#kh-workshop .sk-h2"), "From script to light, under one roof.");
    txt(q("#kh-workshop .sk-lede"), "No outsourcing; everything from design and calligraphy to cutting, making and assembly happens in this one workshop. Have a specific design or size in mind? We run custom orders with an experienced, flexible team.");
    var STEPS = [
      ["Design & calligraphy", "Every piece starts with a text and a script; the verse and its layout on paper become the final composition of the body."],
      ["Cutting & making", "Patterns are cut into metal and wood; the edges are filed and finished by hand until they feel soft under a finger."],
      ["Finishing & plating", "Parts are polished and plated; every piece is reviewed once more under the workshop light before it leaves."],
    ];
    Array.prototype.forEach.call(qa("#kh-workshop .sk-step"), function (el, i) {
      if (!STEPS[i]) return;
      txt(el.querySelector("h3"), STEPS[i][0]);
      txt(el.querySelector("p"), STEPS[i][1]);
    });
    rows(".sk-stats dt", ["8", "4", "2", "3"]);
    rows(".sk-stats dd", ["pieces in the 2024 collection", "metal finishes: gold, olive, silver, shadow", "uses: pen & candle holders", "works carrying Hafez verses"]);
    txt(q("#kh-lookbook .sk-eyebrow"), "Gallery \u00b7 Khial Space");
    txt(q("#kh-lookbook .sk-h2"), "See light like calligraphy.");
    txt(q("#kh-lookbook .sk-lede"), "At Khial Space every line is a work on its own, and together they tell one story. The shadow of the cut-outs on the wall is the second artwork.");
    txt(q("#kh-about .sk-eyebrow"), "Our story");
    txt(q("#kh-about .sk-h2"), "Our story began with script.");
    rows("#kh-about .sk-lede", [
      "Khial Space is where Eastern art meets the design and making of modern decor; pen holders and candle holders inspired by Persian calligraphy. In every piece, script and Persian design meet metal and wood, so each one brings light and memory home with it.",
      "From choosing the text and verse to size, material and colour; you share the idea, and we turn it into a product with script and light.",
    ]);
    txt(q("#kh-about .sk-quote"), "\u201cBehind every piece lies a story of Persian script and calligraphy.\u201d");
    txt(q("#kh-about .sk-mail span"), "\u2192");
    txt(q("#kh-about .sk-clients"), "Tehran \u00b7 Azadi St. \u00b7 Ashrafi Esfahani Blvd. \u00b7 No. 79");
    rows(".sk-foot-row span", ["Products \u00b7 Workshop \u00b7 Gallery \u00b7 About us", "\u00a9 2025 Khial Space \u2014 All rights reserved."]);
    txt(q("#toastGo"), "Checkout \u2192");
    txt(q("#cheadBack"), "\u2190 Back to the wall");
    txt(q("#cheadGo b"), "Checkout \u2192");
  }
  function applyStaticLang() {
    if (!I18N.length) collectI18N();
    var en_ = isEn();
    I18N.forEach(function (t) {
      var v = en_ ? t.en : t.fa;
      if (v == null) return;
      if (t.prop === "textContent") t.el.textContent = v;
      else if (t.prop === "nodeValue") t.el.nodeValue = v;
      else if (t.prop === "title") document.title = v;
      else t.el.setAttribute(t.prop.slice(5), v);
    });
  }
  function setLangDir() {
    var de = document.documentElement;
    de.lang = isEn() ? "en" : "fa";
    de.dir = isEn() ? "ltr" : "rtl";
    de.classList.toggle("lang-en", isEn());
  }
  setLangDir();
  if (langBtn) langBtn.addEventListener("click", function () {
    KH.lang = isEn() ? "fa" : "en";
    try { localStorage.setItem("khial-lang", KH.lang); } catch (e) {}
    setLangDir();
    langBtn.textContent = isEn() ? "\u0641\u0627" : "EN";
    applyStaticLang();
    if (window.KH_refreshLang) window.KH_refreshLang();
  });
  if (langBtn) langBtn.textContent = isEn() ? "\u0641\u0627" : "EN";
  applyStaticLang();

  /* ---------- ظهور تدریجی ---------- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) {
        e.target.classList.add("sk-seen");
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });
  Array.prototype.forEach.call(document.querySelectorAll(".sk-rv"), function (el) { io.observe(el); });
  /* کاشی‌های کالکشن که بعداً با shop.js ساخته می‌شوند */
  window.KH_observeReveal = function (scope) {
    Array.prototype.forEach.call(scope.querySelectorAll(".sk-rv"), function (el) { io.observe(el); });
  };

  /* ---------- پارالاکس گالری ---------- */
  (function () {
    if (reduced()) return;
    var frame = document.getElementById("lookFrame");
    var par = document.getElementById("lookPar");
    if (!frame || !par) return;
    var cur = 0;
    function loop() {
      var r = frame.getBoundingClientRect();
      var vh = window.innerHeight;
      if (r.bottom > -200 && r.top < vh + 200) {
        var target = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / vh)) * -48;
        cur += (target - cur) * 0.1;
        par.style.transform = "translate3d(0," + cur.toFixed(2) + "px,0)";
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  })();

  /* ---------- پیش‌بارگذار: وردمارک مایع (پورت MorphingText) ---------- */
  (function preloader() {
    var pre = document.getElementById("pre");
    var liquid = document.getElementById("preLiquid");
    var morphs = liquid ? liquid.querySelectorAll(".sk-pre-morph") : [];
    var t1 = morphs[0], t2 = morphs[1];
    var R = reduced();

    /* مورف مایع: لایه‌ی فعلی با بلور محو می‌شود و لایه‌ی بعدی از دل بلور
       می‌جنبد؛ آستانه‌ی SVG (feColorMatrix روی آلفا) لبه‌ها را سخت می‌بُرد و
       ظاهر «مایع» می‌سازد. اول «فضای خیال» می‌نشیند، بعد «KHIAL SPACE».
       (وفادار به الگوریتم MorphingText: تعویض محتوا در اولین فریم مورفِ
       بعدی رخ می‌دهد تا با چرخش شفافیت هم‌زمان و بدون پرش باشد) */
    var morphTime = 1.5, cooldownTime = 0.5, holdFirst = 1.2;
    var morph = 0, cooldown = 0, idx = 0, cooling = false;
    function showIn(sp, i) {
      var want = i === 0 ? "fa" : "en";
      Array.prototype.forEach.call(sp.querySelectorAll("img"), function (im) {
        im.style.display = im.getAttribute("data-w") === want ? "" : "none";
      });
    }
    function setStyles(fraction) {
      var inv = 1 - fraction;
      t2.style.filter = "blur(" + Math.min(8 / fraction - 8, 100).toFixed(2) + "px)";
      t2.style.opacity = String(Math.pow(fraction, 0.4));
      t1.style.filter = "blur(" + Math.min(8 / inv - 8, 100).toFixed(2) + "px)";
      t1.style.opacity = String(Math.pow(inv, 0.4));
    }
    function doMorph() {
      if (cooling) {
        /* ابتدای چرخه‌ی تازه: لایه‌ی بیرون‌رونده همان کلمه‌ی روی پرده می‌گیرد
           و لایه‌ی ورودی کلمه‌ی بعدی را — هم‌زمان با چرخش شفافیت، بی‌پرش */
        showIn(t1, idx % 2); showIn(t2, (idx + 1) % 2); cooling = false;
      }
      morph -= cooldown;
      cooldown = 0;
      var fraction = morph / morphTime;
      if (fraction > 1) { cooldown = cooldownTime; fraction = 1; }
      setStyles(fraction);
      if (fraction === 1) idx++;
    }
    function doCooldown() {
      morph = 0;
      cooling = true;
      t2.style.filter = "none"; t2.style.opacity = "1";
      t1.style.filter = "none"; t1.style.opacity = "0";
    }
    function morphStep(dt) {
      cooldown -= dt;
      if (cooldown <= 0) doMorph(); else doCooldown();
    }
    if (t1 && t2) {
      showIn(t1, 0); showIn(t2, 1);
      t1.style.opacity = "1"; t2.style.opacity = "0"; /* «فضای خیال» اول دیده می‌شود */
    }

    var products = window.KHIAL_PRODUCTS || [];
    /* واقعی: بارگذاری عکس‌های دیوار */
    var urls = products.filter(function (p) { return p.wall; }).map(function (p) { return p.image; });
    var target = 0, loaded = 0;
    urls.forEach(function (u) {
      var im = new Image();
      var done = function () { loaded++; target = loaded / urls.length; };
      im.onload = done; im.onerror = done; im.src = u;
    });

    var t0 = performance.now();
    var MIN = R ? 250 : 2100; /* شمارنده کمی زودتر از نشستن «KHIAL SPACE» تمام می‌شود تا خروج همان‌جا بیفتد */
    var shownP = 0, finishing = false, stopped = false, raf = 0, last = t0, readyAt = 0, enReadyAt = 0, heldFrom = 0;
    var timers = [];

    function frame(now) {
      if (stopped) return;
      /* عکسِ کند نباید فروشگاه را بسته نگه دارد: پس از ۶ ثانیه شمارنده بی‌منت تمام می‌شود */
      var goal = Math.min(now - t0 > 6000 ? 1 : target, Math.min(1, (now - t0) / MIN));
      var dt = Math.min(1000, Math.max(0, now - last));
      last = now;
      shownP += (goal - shownP) * (R ? 1 : 1 - Math.pow(0.86, dt / 16.67));
      if (goal >= 1 && shownP > 0.996) shownP = 1;
      /* مکثِ تنها ماندن «فضای خیال» از «اولین رندر واقعی» (heldFrom) شمارش
         می‌شود، نه از راه‌اندازی اسکریپت — وگرنه مورف پیش از دیده‌شدنِ
         پیش‌بارگذار آغاز می‌شد و هر دو وردمارک از ابتدا باهم دیده
         می‌شدند. dt کامل (نه سقف‌دار): اگر فریم‌ها کم‌بازده شوند مورف با
         زمان واقعی جلو می‌رود، نه اینکه در کندی گیر کند. */
      if (!R && t1 && t2 && heldFrom && now - heldFrom >= holdFirst) morphStep(dt / 1000);
      if (idx === 1 && !enReadyAt) enReadyAt = now; /* لحظه‌ی نشستن «KHIAL SPACE» */
      if (shownP === 1 && !finishing) { finishing = true; readyAt = now; }
      /* خروج در لحظه‌ی درست: «KHIAL SPACE» ~۰٫۵۵ ثانیه خوانا نشسته (پنجره‌ی
         cooldown بعد از شکل‌گیری) یا بعد از سقف انتظار */
      if (finishing && (R || (cooldown > 0 && enReadyAt && now - enReadyAt > 550) || now - readyAt > 3400)) {
        finish();
        return;
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function finish() {
      stopped = true;
      window.clearInterval(watchdog);
      pre.classList.add("sk-pre--leave");
      timers.push(window.setTimeout(function () {
        root.classList.remove("sk-root--lock");
        root.classList.add("sk-intro-on");
        if (hero) hero.classList.add("sk-intro");
      }, R ? 0 : 420));
      timers.push(window.setTimeout(function () {
        if (pre && pre.parentNode) pre.parentNode.removeChild(pre);
      }, R ? 300 : 1040));
    }

    raf = requestAnimationFrame(frame);
    /* نقطه‌ی صفرِ مکثِ «فضای خیال»: پس از رویداد load، دو قاب rAF بعد —
       یعنی دقیقاً وقتی پیش‌بارگذار برای چشم کاربر رندر شده است. */
    function markVisible() {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { heldFrom = performance.now(); });
      });
    }
    if (document.readyState === "complete") markVisible();
    else window.addEventListener("load", markVisible, { once: true });
    /* rAF در تب پس‌زمینه متوقف می‌شود؛ شمارنده جدا از آن ادامه پیدا می‌کند */
    var watchdog = window.setInterval(function () {
      var now = performance.now();
      if (now - last > 250) frame(now);
    }, 250);
  })();
})();
