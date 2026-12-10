/* =====================================================================
   فضای خیال — shop.js
   پورت استاتیک منطق قالب: دیوار محصولات، کارت مشخصات، دکمه فلپ،
   سبد خرید، انیمیشن پرواز، دوربین دیوار↔میز، فلپ‌برد مکانیکی فارسی،
   تُمبل حذف از میز و کشوی پرداخت نمایشی.
   ---------------------------------------------------------------------
   نکته فارسی: سلول‌های فلپ‌برد هر کدام یک نویسه‌اند. متن فارسی در جریان
   RTL خودش درست می‌نشیند، اما اعداد راست‌به‌چپ خوانده می‌شوند؛ پس هر
   «قطعه عدد» هنگام پخش‌کردن در سلول‌ها وارونه می‌شود (splitCells).
   ===================================================================== */
(function () {
  "use strict";

  window.KH_JS_VER = 44; /* نشانگر نسخه‌ی در حال اجرا — برای تشخیص JS کهنه در مرورگر داخلی */

  var P = window.KHIAL_PRODUCTS || [];
  var T = window.KHIAL_TEXT;
  var KH = window.KH;
  var fa = KH.fa, money = KH.money, moneyK = KH.moneyK, reduced = KH.reduced;

  var wallProducts = P.filter(function (p) { return p.wall; });
  var prices = {};
  P.forEach(function (p) { prices[p.id] = p.price; });

  /* ---------- وضعیت سراسری ---------- */
  var lines = [];            // [{id, qty}]
  var shown = 0;             // شمارنده نویگیشن (صعودش منتظر فرودِ تخته می‌ماند)
  var view = "wall";         // 'wall' | 'cart'
  var pan = 0;
  var live = false;          // میز فقط در نمای سبد زنده است
  var ordered = false;
  var drawer = false;
  var toastTimer = 0;
  var toastOn = false;
  var busy = false;

  /* دیوار */
  var sel = null, card = null, openCard = false;
  var cardTimer = 0;

  /* میز */
  var slots = {};
  var ghosts = [];
  var counterTimers = [];
  var done = null, paid = false, go = "", bad = [];
  var counterMounted = false;
  var details = {
    name: T.demo.name, phone: T.demo.phone,
    email: T.demo.email, address: KH.lang === "en" ? T.demo.addressEn : T.demo.address,
    province: T.demo.province, city: T.demo.city, postalCode: T.demo.postalCode,
    card: T.demo.card, expiry: T.demo.expiry, cvc: T.demo.cvc,
  };

  /* ---------- عناصر ---------- */
  var root = document.getElementById("root");
  var hero = document.getElementById("hero");
  var cam = document.getElementById("cam");
  var wallSlot = document.getElementById("wallSlot");
  var counterSlot = document.getElementById("counterSlot");
  var below = document.getElementById("below");
  var cartBtn = document.getElementById("cartBtn");
  var cartLabel = document.getElementById("cartLabel");
  var navCountEl = document.getElementById("navCount");
  var toast = document.getElementById("toast");
  var toastImg = document.getElementById("toastImg");
  var toastTitle = document.getElementById("toastTitle");
  var toastMeta = document.getElementById("toastMeta");
  var toastGo = document.getElementById("toastGo");
  var cheadBack = document.getElementById("cheadBack");
  var cheadGo = document.getElementById("cheadGo");
  var cheadGoText = document.getElementById("cheadGoText");
  var cheadNote = document.getElementById("cheadNote");

  /* ---------- ابزارها ---------- */
  function latin(s) { return String(s).replace(/[۰-۹]/g, function (d) { return String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)); }); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, reduced() ? 0 : ms); }); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function scrollToTop(ms) {
    return new Promise(function (res) {
      var y0 = window.scrollY;
      if (y0 <= 1 || ms <= 0 || reduced()) { window.scrollTo(0, 0); res(0); return; }
      var t0 = performance.now();
      (function step(now) {
        var p = Math.min(1, (now - t0) / ms);
        window.scrollTo(0, y0 * (1 - easeInOut(p)));
        if (p < 1) requestAnimationFrame(step); else res(0);
      })(t0);
    });
  }
  /* ---------- رنگ‌بندی: id خط سبد به شکل «محصول:رنگ» است ----------
     variant(id) → {p, v} | null؛ id بدون رنگ خودِ محصول را برمی‌گرداند */
  function product(id) { return P.find(function (p) { return p.id === id; }); }
  /* اسکرول نرم به عمق هدف؛ مثل scrollToTop ولی به‌جای صفر، هر عمقی */
  function scrollToY(target, ms) {
    return new Promise(function (res) {
      var y0 = window.scrollY;
      if (Math.abs(y0 - target) <= 1 || ms <= 0 || reduced()) { window.scrollTo(0, target); panWall(); res(0); return; }
      var t0 = performance.now();
      (function step(now) {
        var p = Math.min(1, (now - t0) / ms);
        window.scrollTo(0, y0 + (target - y0) * easeInOut(p));
        panWall(); /* رویداد scroll در همه محیط‌ها تضمین نیست؛ مستقیم همگام می‌کنیم */
        if (p < 1) requestAnimationFrame(step); else res(0);
      })(t0);
    });
  }
  function variant(id) {
    var i = String(id).indexOf(":");
    if (i < 0) return null;
    var p = product(String(id).slice(0, i));
    if (!p || !p.variants) return null;
    var v = p.variants.find(function (x) { return x.key === String(id).slice(i + 1); });
    return v ? { p: p, v: v } : null;
  }
  function anyVariant(p, key) { return p.variants && p.variants.some(function (x) { return x.key === key; }); }
  /* خط سبد فقط با کلید کامل (با رنگ) ساخته می‌شود */
  function lineKey(p, vKey) { return p.variants ? p.id + ":" + vKey : p.id; }
  function vName(v) { return en() && v.en ? v.en : v.fa; }
  function vImage(p, vKey) {
    if (!p.variants) return p.image;
    var v = p.variants.find(function (x) { return x.key === vKey; });
    return v && v.image ? v.image : p.image;
  }
  function lineCount(ls) { return ls.reduce(function (s, l) { return s + l.qty; }, 0); }
  function lineTotal(ls) { return ls.reduce(function (s, l) { return s + l.qty * (prices[l.id.split(":")[0]] || 0); }, 0); }
  /* موجودی صفر (از بکند): محصول ناموجود است — دکمه‌ی افزودن ساخته نمی‌شود و
     سرور هم سفارشش را رد می‌کند. بدون بکند (حالت نمایشی) موجودی‌ای وجود ندارد */
  function soldOut(p) { return !!window.KH_BACKEND_ON && typeof p.stock === "number" && p.stock <= 0; }
  /* ---------- زبان: فیلد انگلیسی محصول و متن‌های دو زبانه ---------- */
  function en() { return KH.lang === "en"; }
  function L(faText, enText) { return en() ? enText : faText; }
  function pName(p) { return en() && p.en ? p.en.name : p.name; }
  function pTag(p) { return en() && p.en ? p.en.tagline : p.tagline; }
  function pSpecs(p) { return en() && p.en ? p.en.specs : p.specs; }
  /* «۲ کالا · ۵٬۸۰۰٬۰۰۰ تومان» / "2 items · 5,800,000 Toman" */
  function countText(count, total) {
    return en()
      ? count + (count === 1 ? " item · " : " items · ") + money(total) + " Toman"
      : fa(count) + " کالا · " + money(total) + " تومان";
  }
  function priceText(p) { return money(p.price) + L(" تومان", " Toman"); }

  /* شکل‌های اتصالی حروف فارسی برای سلول‌های جدا: [جداشده، پایانی، آغازین، میانی]
     حروفِ فقط-راست‌پیوند (ا د ذ ...) فقط دو شکل دارند: جداشده و پایانی */
  var FA_FORMS = {
    "ا": ["\uFE8D", "\uFE8E"], "آ": ["\uFE81", "\uFE82"], "أ": ["\uFE83", "\uFE84"],
    "إ": ["\uFE87", "\uFE88"], "ء": ["\uFE80"],
    "ب": ["\uFE8F", "\uFE90", "\uFE91", "\uFE92"], "پ": ["\uFB56", "\uFB57", "\uFB58", "\uFB59"],
    "ت": ["\uFE95", "\uFE96", "\uFE97", "\uFE98"], "ث": ["\uFE99", "\uFE9A", "\uFE9B", "\uFE9C"],
    "ج": ["\uFE9D", "\uFE9E", "\uFE9F", "\uFEA0"], "چ": ["\uFB7A", "\uFB7B", "\uFB7C", "\uFB7D"],
    "ح": ["\uFEA1", "\uFEA2", "\uFEA3", "\uFEA4"], "خ": ["\uFEA5", "\uFEA6", "\uFEA7", "\uFEA8"],
    "د": ["\uFEA9", "\uFEAA"], "ذ": ["\uFEAB", "\uFEAC"],
    "ر": ["\uFEAD", "\uFEAE"], "ز": ["\uFEAF", "\uFEB0"], "ژ": ["\uFB8A", "\uFB8B"],
    "س": ["\uFEB1", "\uFEB2", "\uFEB3", "\uFEB4"], "ش": ["\uFEB5", "\uFEB6", "\uFEB7", "\uFEB8"],
    "ص": ["\uFEB9", "\uFEBA", "\uFEBB", "\uFEBC"], "ض": ["\uFEBD", "\uFEBE", "\uFEBF", "\uFEC0"],
    "ط": ["\uFEC1", "\uFEC2", "\uFEC3", "\uFEC4"], "ظ": ["\uFEC5", "\uFEC6", "\uFEC7", "\uFEC8"],
    "ع": ["\uFEC9", "\uFECA", "\uFECB", "\uFECC"], "غ": ["\uFECD", "\uFECE", "\uFECF", "\uFED0"],
    "ف": ["\uFED1", "\uFED2", "\uFED3", "\uFED4"], "ق": ["\uFED5", "\uFED6", "\uFED7", "\uFED8"],
    "ک": ["\uFB8E", "\uFB8F", "\uFB90", "\uFB91"], "گ": ["\uFB92", "\uFB93", "\uFB94", "\uFB95"],
    "ل": ["\uFEDD", "\uFEDE", "\uFEDF", "\uFEE0"], "م": ["\uFEE1", "\uFEE2", "\uFEE3", "\uFEE4"],
    "ن": ["\uFEE5", "\uFEE6", "\uFEE7", "\uFEE8"], "و": ["\uFEED", "\uFEEE"],
    "ه": ["\uFEE9", "\uFEEA", "\uFEEB", "\uFEEC"], "ی": ["\uFBFC", "\uFBFD", "\uFBFE", "\uFBFF"],
    "ي": ["\uFEF1", "\uFEF2", "\uFEF3", "\uFEF4"], "ة": ["\uFE93", "\uFE94"]
  };
  var FA_LAM_ALEF = "\uFEFB"; /* لغاته لا */

  /* متن به دنباله‌ای از گلیف‌های زمینه‌ای: هر سلول شکل درست اتصال را نشان می‌دهد */
  function faShape(s) {
    var chars = String(s).split("");
    var n = chars.length, out = [];
    var joinable = new Array(n), zwnj = new Array(n);
    for (var i = 0; i < n; i++) {
      zwnj[i] = chars[i] === "\u200C";
      joinable[i] = Object.prototype.hasOwnProperty.call(FA_FORMS, chars[i]);
    }
    for (var i = 0; i < n; i++) {
      var c = chars[i];
      if (!joinable[i] || zwnj[i]) { out.push(c); continue; }
      /* پیوند به حرف قبل: حرفِ قبلی دوجانبه باشد و بین‌شان نیم‌فاصله/فاصله نباشد */
      var prevJoin = false, nextJoin = false;
      if (i > 0 && joinable[i - 1] && FA_FORMS[chars[i - 1]].length === 4 && !zwnj[i - 1] && chars[i - 1] !== " ") prevJoin = true;
      if (i + 1 < n && FA_FORMS[c].length === 4 && joinable[i + 1] && !zwnj[i + 1] && chars[i + 1] !== " ") nextJoin = true;
      /* لغات لا */
      if (c === "ل" && nextJoin && chars[i + 1] === "ا") { out.push(FA_LAM_ALEF); i++; continue; }
      var f = FA_FORMS[c];
      var idx = prevJoin && nextJoin ? 3 : prevJoin ? 1 : nextJoin ? 2 : 0;
      out.push(f[Math.min(idx, f.length - 1)]);
    }
    return out;
  }

  /* پخش متن در سلول‌ها: اعداد (و جداکننده‌ها) برای جریان RTL وارونه می‌شوند */
  function splitCells(s) {
    var out = [];
    String(s).split(/([\d۰-۹٬.\-/]+)/).forEach(function (part) {
      if (!part) return;
      if (/^[\d۰-۹٬.\-/]+$/.test(part)) {
        /* وارونه‌سازی فقط برای جریان RTL است؛ در انگلیسی (LTR) اعداد خودشان درست می‌نشینند */
        var cs = part.split("");
        out = out.concat(en() ? cs : cs.reverse());
      } else {
        out = out.concat(faShape(part));
      }
    });
    return out;
  }

  /* =====================================================================
     دیوار محصولات
     ===================================================================== */
  var BOARD_H = 22;
  var BOARD_RATIO = 0.55; /* نسبت تخته دیوار — حالت قبلی (بدون قاب DXF) */
  var PER_ROW = 5;          /* حداکثر محصول در هر ردیف دیوار */
  var ROW_STEP = 26;        /* فاصله‌ی عمودی ردیف‌ها به واحد صحنه (تخته ۲۲ + خلوت ۴) */
  var drScene, drPan, drBoards = [], drCard, drAddBtn, wallCountEl, wallPill;
  var pxPerUnit = 0, extraPx = 0; /* مقیاس صحنه و ارتفاع اضافه‌ی هیرو برحسب پیکسل */
  function wallRowOf(i) { return Math.floor(i / PER_ROW); }

  /* اندازه‌گیری صحنه و ست‌کردن ارتفاع اضافه‌ی هیرو (بعد از ساخت دیوار و در resize).
     ارتفاع computed تخته از transform صحنه (زومِ حالت استراحت scale=1/k) اثر نمی‌پذیرد؛
     گام بصری هر واحد در حالت استراحت برابر u است: u = hCss / (BOARD_H × k) */
  function measureWall() {
    var b = drBoards[0];
    if (!b) { pxPerUnit = 0; extraPx = 0; }
    else {
      var k = parseFloat(getComputedStyle(drScene).getPropertyValue("--skr-k")) || 1.95;
      var hCss = parseFloat(getComputedStyle(b).height) || 0;
      pxPerUnit = hCss / (BOARD_H * k);
      extraPx = wallRowOf(wallProducts.length - 1) * ROW_STEP * pxPerUnit;
    }
    hero.style.setProperty("--sk-wall-extra", extraPx.toFixed(0) + "px");
    panWall();
  }

  /* اسکرولِ صفحه → ردیف‌های پایین دیوار بالا می‌آیند (فقط در نمای دیوار).
     دیوار دیگر اول سند نیست (هیروی آسمان بالایش نشسته)، پس عمق پن نسبت
     به ابتدای خودِ دیوار سنجیده می‌شود، نه scrollY مطلق. */
  function heroTop() { return hero.getBoundingClientRect().top + window.scrollY; }
  function panWall() {
    if (!drPan) return;
    var s = view === "wall" ? Math.max(0, Math.min(window.scrollY - heroTop(), extraPx)) : 0;
    drPan.style.transform = "translate3d(0," + (-s).toFixed(1) + "px,0)";
  }

  function buildWall() {
    var deckW = BOARD_H * BOARD_RATIO;
    /* ردیف‌بندی: هر ردیف حداکثر PER_ROW تخته؛ x ها وسط‌چین، y بر اساس شماره ردیف */
    var rows = [];
    wallProducts.forEach(function (p, i) {
      var r = wallRowOf(i);
      (rows[r] = rows[r] || []).push(p);
    });
    wallSlot.innerHTML =
      '<div class="skr-root" style="height:100%">' +
      /* پن والدِ صحنه است تا scale زوم کارت روی جابه‌جایی اسکرول اثر نگذارد */
      '<div class="skr-pan" id="drPan">' +
      '<div class="skr-scene" id="drScene">' +
      '<div class="skr-at skr-arch" style="--x:0;--y:-27;--w:84;--h:80"></div>' +
      rows.map(function (row, r) {
        return row.map(function (p, c) {
          var x = (c - (row.length - 1) / 2) * 18; /* فاصله ۱۸ واحدی مثل چیدمان ۵تایی اصلی */
          p._wx = x; /* دوربینِ کارت از همین x می‌خواند، نه x داده‌ی خام */
          return '<button type="button" class="skr-at skr-board" data-i="' + wallProducts.indexOf(p) + '" style="--x:' + x + ';--y:' + (r * ROW_STEP) + ';--w:' + deckW.toFixed(2) + ';--h:' + BOARD_H + '" aria-label="' + pName(p) + (soldOut(p) ? L(" — ناموجود", " — sold out") : L("، ", ", ") + priceText(p) + L(" — نمایش محصول", " — view product")) + '" aria-expanded="false">' +
            '<span class="skr-rod"></span><span class="skr-knob"></span>' +
            '<span class="skr-sway' + (p.soft ? " skr-sway--soft" : "") + '"><span class="skr-shade"></span><img src="' + vImage(p, varSel[p.id]) + '" alt="" draggable="false"></span>' +
            '<span class="skr-clip skr-clip-l"></span><span class="skr-clip skr-clip-r"></span>' +
            "</button>";
        }).join("");
      }).join("") +
      "</div></div>" +
      '<div class="skr-top">' +
      '<span class="skr-brand">' + L(T.shop, T.enShop) + "</span>" +
      '<span class="skr-cartpill" id="wallPill"><span>' + L("سبد", "Cart") + '</span><span class="skr-count"><span id="wallCount">' + fa(0) + '</span></span></span>' +
      "</div>" +
      '<p class="skr-hint" aria-hidden="true">' + L("یک اثر را از دیوار بردارید", "Pick a piece off the wall") + "</p>" +
      '<div class="skr-card" id="drCard" role="dialog" aria-hidden="true" inert></div>' +
      "</div>";

    drScene = document.getElementById("drScene");
    drPan = document.getElementById("drPan");
    wallPill = document.getElementById("wallPill");
    wallCountEl = document.getElementById("wallCount");
    drCard = document.getElementById("drCard");
    drBoards = Array.prototype.slice.call(drScene.querySelectorAll(".skr-board"));
    measureWall();

    drScene.addEventListener("click", function () { closeCard(); });
    drBoards.forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        focusBoard(+btn.getAttribute("data-i"));
      });
    });
  }

  function fillCard(p, i) {
    drCard.innerHTML =
      '<p class="skr-eyebrow skr-st" style="--i:0">' + L(T.shop, T.enShop) + L(" · قطعه ", " · Piece ") + fa(String(i + 1).padStart(2, "0")) + "</p>" +
      '<h2 class="skr-name skr-st" style="--i:1">' + pName(p) + "</h2>" +
      '<p class="skr-tag skr-st" style="--i:2">' + pTag(p) + "</p>" +
      '<dl class="skr-specs skr-st" style="--i:3">' +
      pSpecs(p).map(function (kv) { return "<div><dt>" + kv[0] + "</dt><dd>" + kv[1] + "</dd></div>"; }).join("") +
      "</dl>" +
      (p.variants ? '<div class="skr-vars skr-st" style="--i:4" id="drVars"></div>' : "") +
      '<div class="skr-buy skr-st" style="--i:5" id="drAdd">' +
      '<span class="skr-price">' + priceText(p) + "</span>" +
      "</div>" +
      '<button type="button" class="skr-back skr-st" style="--i:6">' + L("بازگشت به دیوار", "Back to the wall") + "</button>" +
      (lines.some(function (l) { return l.id === p.id || (p.variants && l.id.indexOf(p.id + ":") === 0); })
        ? '<button type="button" class="skr-go skr-st" style="--i:7">' + L("تسویه ←", "Checkout →") + "</button>"
        : "");
    drCard.querySelector(".skr-back").addEventListener("click", function (e) { e.stopPropagation(); closeCard(); });
    var goBtn = drCard.querySelector(".skr-go");
    if (goBtn) goBtn.addEventListener("click", function (e) { e.stopPropagation(); openCheckout(); });
    drAddBtn = drCard.querySelector("#drAdd");
    makeFlipButton(p, drAddBtn);
    /* چیپ‌های رنگ: انتخاب رنگ، عکس دیوار/کارت و برچسب دکمه را همان لحظه به‌روز می‌کند */
    var varsBox = drCard.querySelector("#drVars");
    if (varsBox && p.variants) {
      if (!varSel[p.id]) varSel[p.id] = p.variants[0].key; /* رنگ پیش‌فرض = اولین رنگ */
      varsBox.innerHTML =
        '<span class="skr-vars-label">' + L("رنگ:", "Finish:") + "</span>" +
        p.variants.map(function (v) {
          var inCartV = lines.some(function (l) { return l.id === lineKey(p, v.key); });
          return '<button type="button" class="skr-var' + (inCartV ? " skr-var--in" : "") + '" data-k="' + v.key + '" style="--sw:' + v.swatch + '" aria-label="' + vName(v) + '" aria-pressed="' + (varSel[p.id] === v.key) + '">' + vName(v) + "</button>";
        }).join("");
      Array.prototype.forEach.call(varsBox.querySelectorAll(".skr-var"), function (chip) {
        chip.addEventListener("click", function (e) {
          e.stopPropagation();
          selectVariant(p, chip.getAttribute("data-k"));
        });
      });
    }
  }

  /* انتخاب رنگ: عکسِ تخته روی دیوار، کاشی گرید و گلی‌های میز از همین تصویر می‌خوانند */
  var varSel = {};
  function selectVariant(p, key) {
    varSel[p.id] = key;
    var img = vImage(p, key);
    var board = drBoards[wallProducts.indexOf(p)];
    if (board) board.querySelector(".skr-sway img").src = img;
    /* کاشی کالکشن «نمای دیگر» (زاویه) را نشان می‌دهد و با تعویض رنگ عوض نمی‌شود */
    var box = drCard.querySelector("#drVars");
    if (box) Array.prototype.forEach.call(box.querySelectorAll(".skr-var"), function (c) {
      c.setAttribute("aria-pressed", c.getAttribute("data-k") === key ? "true" : "false");
    });
    refreshFlips();
  }

  function focusBoard(i) {
    if (i === sel && openCard) return;
    window.clearTimeout(cardTimer);
    var go = function () {
      sel = i; card = i; openCard = true;
      var p = wallProducts[i];
      drScene.style.setProperty("--skr-cx", p._wx != null ? p._wx : p.x);
      drScene.setAttribute("data-on", "");
      drScene.closest(".skr-root").setAttribute("data-on", "");
      drCard.setAttribute("data-open", "");
      drCard.setAttribute("aria-hidden", "false");
      drCard.removeAttribute("inert");
      drBoards.forEach(function (b, bi) {
        if (bi === i) b.setAttribute("data-sel", ""); else b.removeAttribute("data-sel");
        b.setAttribute("aria-expanded", bi === i ? "true" : "false");
      });
      fillCard(p, i);
      window.setTimeout(function () {
        var b = drAddBtn && drAddBtn.querySelector("button");
        if (b && openCard) b.focus({ preventScroll: true });
      }, reduced() ? 0 : 700);
    };
    if (openCard) {
      openCard = false;
      drCard.removeAttribute("data-open");
      drCard.setAttribute("aria-hidden", "true");
      drCard.setAttribute("inert", "");
      cardTimer = window.setTimeout(go, reduced() ? 0 : 300);
    } else go();
  }

  function closeCard() {
    if (sel === null) return;
    window.clearTimeout(cardTimer);
    var was = sel;
    openCard = false;
    drCard.removeAttribute("data-open");
    drCard.setAttribute("aria-hidden", "true");
    drCard.setAttribute("inert", "");
    drBoards.forEach(function (b) { b.removeAttribute("data-sel"); b.setAttribute("aria-expanded", "false"); });
    cardTimer = window.setTimeout(function () {
      sel = null;
      drScene.removeAttribute("data-on");
      var wr = drScene.closest(".skr-root");
      if (wr) wr.removeAttribute("data-on");
      drScene.style.setProperty("--skr-cx", 0);
      var b = drBoards[was];
      if (b) b.focus({ preventScroll: true });
    }, reduced() ? 0 : 260);
  }

  /* =====================================================================
     دکمه فلپ (افزودن به سبد)
     ===================================================================== */
  function makeFlipButton(p, host) {
    /* ناموجود: دکمه ساخته نمی‌شود و نشانِ ناموجودی کنار قیمت جایش را می‌گیرد */
    if (soldOut(p)) {
      var oos = document.createElement("span");
      oos.className = "sk-oos";
      oos.textContent = L("ناموجود", "Sold out");
      host.appendChild(oos);
      return null;
    }
    /* محصولِ رنگ‌دار: خط سبدش فقط با رنگِ انتخاب‌شده ساخته/حذف می‌شود */
    var lineId = function () { return lineKey(p, p.variants ? varSel[p.id] || p.variants[0].key : ""); };
    var inCart = function () { return lines.some(function (l) { return l.id === lineId(); }); };
    var state = { go: "", label: inCart() };
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "skr-flip";
    btn.setAttribute("aria-pressed", inCart() ? "true" : "false");
    btn.innerHTML =
      '<span class="skr-shadow"></span>' +
      '<span class="skr-air"><span class="skr-deck3d">' +
      '<span class="skr-face skr-face-top"></span>' +
      '<span class="skr-face skr-face-bot" aria-hidden="true"></span>' +
      "</span></span>";
    var face = btn.querySelector(".skr-face-top");
    function paint() {
      face.textContent = state.label ? L("در سبد شما", "In your cart") : L("افزودن به سبد", "Add to cart");
      btn.setAttribute("aria-pressed", state.label ? "true" : "false");
    }
    paint();
    var timers = [];
    btn.addEventListener("click", function () {
      if (state.go) return;
      var from = btn.getBoundingClientRect();
      var wasIn = inCart(); /* وضعیت پیش از تغییر */
      toggleDeck(lineId(), from);
      if (reduced()) { state.label = !wasIn; paint(); refreshFlips(); return; }
      state.go = wasIn ? "off" : "on";
      btn.setAttribute("data-go", state.go);
      timers.push(window.setTimeout(function () { state.label = !wasIn; paint(); refreshFlips(); }, 400));
      timers.push(window.setTimeout(function () { state.go = ""; btn.removeAttribute("data-go"); }, 820));
    });
    host.appendChild(btn);
    flipInstances.push({
      refresh: function () {
        if (!btn.isConnected) return;
        if (!state.go) { state.label = inCart(); paint(); }
      },
    });
    return btn;
  }
  var flipInstances = [];
  function refreshFlips() { flipInstances.forEach(function (f) { f.refresh(); }); }

  /* =====================================================================
     کاشی‌های کالکشن
     ===================================================================== */
  function buildLineup() {
    var grid = document.getElementById("deckGrid");
    document.getElementById("deckCount").textContent = fa(P.length) + L(" قطعه", " pieces");
    grid.innerHTML = "";
    P.forEach(function (p, i) {
      var art = document.createElement("article");
      art.className = "sk-tile sk-rv";
      art.setAttribute("data-pid", p.id);
      art.style.transitionDelay = i * 70 + "ms";
      var onWall = !!p.wall;
      art.innerHTML =
        (onWall ? '<button type="button" class="sk-tile-art" aria-label="' + L("دیدن ", "View ") + pName(p) + L(" روی دیوار", " on the wall") + '">' : '<div class="sk-tile-art" aria-hidden="true">') +
        '<span class="sk-tile-deck' + (p.soft ? " sk-tile-deck--soft" : "") + '"><img src="' + (p.grid || p.image) + '" alt="" loading="lazy" draggable="false"></span>' +
        (onWall ? '<span class="sk-tile-see">' + L("دیدن روی دیوار", "View on the wall") + "</span>" : "") +
        (onWall ? "</button>" : "</div>") +
        '<div class="sk-tile-top"><h3 class="sk-tile-name">' + pName(p) + "</h3>" +
        '<span class="sk-tile-price">' + priceText(p) + "</span></div>" +
        '<p class="sk-tile-note">' + pTag(p) + "</p>" +
        '<div class="sk-tile-buy"></div>';
      if (onWall) {
        art.querySelector(".sk-tile-art").addEventListener("click", function () { viewOnWall(wallProducts.indexOf(p)); });
      }
      grid.appendChild(art);
      makeFlipButton(p, art.querySelector(".sk-tile-buy"));
    });
    /* کاشی‌های تازه‌ساخته به ناظر ظهور سپرده می‌شوند */
    if (window.KH_observeReveal) window.KH_observeReveal(grid);
  }

  function viewOnWall(i) {
    return Promise.resolve().then(function () {
      if (view === "cart") return closeCart();
    }).then(function () {
      /* اسکرول تا ردیفِ محصول روی دیوار (عمق نسبت به ابتدای دیوار) */
      var target = heroTop() + Math.min(extraPx, wallRowOf(i) * ROW_STEP * pxPerUnit);
      return scrollToY(target, 750).then(function () { return wait(240); });
    }).then(function () {
      if (i >= 0) focusBoard(i);
    }).catch(function (e) { try { window.__vwErr = String((e && e.stack) || e); } catch (_) {} });
  }

  /* =====================================================================
     سبد، پرواز و توست
     ===================================================================== */
  function toggleDeck(id, fromRect) {
    var adding = !lines.some(function (l) { return l.id === id; });
    if (ordered) {
      ordered = false;
      rebuildCounter();
      lines = adding ? [{ id: id, qty: 1 }] : [];
    } else {
      lines = adding
        ? lines.concat([{ id: id, qty: 1 }])
        : lines.filter(function (l) { return l.id !== id; });
    }
    updateCounterUI();
    refreshFlips();
    updateCartUI();
    if (!adding) return;

    var land = function () {
      shown += 1;
      updateCartUI();
      showToast(id);
    };
    var to = cartBtn.getBoundingClientRect();
    var vr = variant(id);
    var p = vr ? vr.p : product(id);
    if (reduced() || !fromRect) { land(); return; }
    var fly = document.createElement("img");
    fly.src = vr ? vr.v.image : p.image;
    fly.alt = "";
    fly.className = "sk-fly";
    root.appendChild(fly);
    var x0 = fromRect.left + fromRect.width / 2, y0 = fromRect.top + fromRect.height / 2;
    var x1 = to.left + 22, y1 = to.top + to.height / 2; /* دکمه سبد در RTL سمت چپ است */
    var lift = Math.min(y0, y1) - 150;
    var at = function (x, y, r, s) { return "translate(" + (x - 23).toFixed(1) + "px," + (y - 29).toFixed(1) + "px) rotate(" + r + "deg) scale(" + s + ")"; };
    var anim = fly.animate(
      [
        { transform: at(x0, y0, 90, 1.3), opacity: 0 },
        { offset: 0.12, opacity: 1 },
        { offset: 0.55, transform: at(x0 + (x1 - x0) * 0.55, lift, 380, 1.1) },
        { transform: at(x1, y1, 720, 0.4), opacity: 0.35 },
      ],
      { duration: 780, easing: "cubic-bezier(.45,0,.3,1)", fill: "forwards" }
    );
    anim.onfinish = function () { fly.remove(); land(); };
  }

  /* دکمه‌ی توست دو کار دارد: «تسویه» (توستِ افزودن به سبد) و «پرداخت مجدد»
     (سفارشی که در انتظار پرداخت است). toastGoHome = متن پیش‌فرض در زبان فعلی */
  var toastGoHome = toastGo.textContent, toastPay = "";
  function toastPayFor(code) {
    toastPay = code || "";
    toastGo.textContent = toastPay ? L("پرداخت مجدد", "Pay again") : toastGoHome;
  }

  function showToast(id) {
    var vr = variant(id);
    var p = vr ? vr.p : product(id);
    toastImg.src = vr ? vr.v.image : p.image;
    toastTitle.textContent = pName(p) + (vr ? L(" · ", " · ") + vName(vr.v) : "") + L(" به سبد شما اضافه شد", " added to your cart");
    toastMeta.textContent = countText(lineCount(lines), lineTotal(lines));
    toastGo.style.display = "";
    toastPayFor("");
    toastOn = true;
    syncToast();
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(hideToast, 4200);
  }
  function hideToast() {
    toastOn = false;
    window.clearTimeout(toastTimer);
    if (toastPay) {
      toastGo.style.display = "";
      toastPayFor("");
    }
    syncToast();
  }
  function syncToast() {
    /* توستِ «پرداخت مجدد» روی نمای میز (سبد خرید) هم می‌ماند؛ توست‌های دیگر نه */
    var visible = toastOn && (view !== "cart" || !!toastPay);
    toast.classList.toggle("sk-toast--in", visible);
    toast.setAttribute("aria-hidden", visible ? "false" : "true");
    toastGo.tabIndex = visible ? 0 : -1;
  }

  function updateCartUI() {
    var count = lineCount(lines);
    if (count < shown) shown = count;
    var navCount = ordered ? 0 : shown;
    navCountEl.textContent = fa(navCount);
    cartBtn.classList.toggle("sk-cartbtn--full", !!navCount);
    cartLabel.textContent = view === "cart" ? L("دیوار", "Wall") : L("سبد", "Cart");
    cartBtn.setAttribute("aria-label", view === "cart" ? "بازگشت به دیوار" : L("سبد، ", "Cart, ") + fa(count) + L(" کالا", count === 1 ? " item" : " items"));
    if (wallCountEl) wallCountEl.textContent = fa(lines.length);
    updateChead();
  }

  function updateChead() {
    var count = lineCount(lines);
    var total = lineTotal(lines);
    var showGo = count && !ordered;
    cheadGo.hidden = !showGo;
    cheadNote.hidden = !!showGo;
    if (showGo) cheadGoText.textContent = countText(count, total);
    /* یادداشت میز فقط چیزی را می‌گوید که واقعاً رخ داده: بدون درگاهِ فعال، سفارش
       ثبت شده ولی پرداخت نشده است */
    cheadNote.textContent = !ordered
      ? L("هنوز چیزی اینجا نیست", "Nothing here yet")
      : window.KH_BACKEND_ON && !window.KH_GATEWAY
      ? L("سفارش ثبت شد؛ سپاسگزاریم", "Order saved. Thank you")
      : L("پرداخت شد؛ سپاسگزاریم", "Paid. Thank you");
    cheadGo.classList.toggle("sk-go--off", drawer);
    var tab = view === "cart";
    cheadBack.tabIndex = tab ? 0 : -1;
    cheadGo.tabIndex = tab && !drawer ? 0 : -1;
  }

  /* =====================================================================
     دوربین دیوار ↔ میز
     ===================================================================== */
  function setView(v) {
    view = v;
    hero.classList.toggle("sk-hero--cart", v === "cart");
    hero.classList.toggle("sk-hero--wall", v === "wall");
    cam.classList.remove("sk-cam--a", "sk-cam--b");
    if (pan % 2) cam.classList.add("sk-cam--a");
    else if (pan) cam.classList.add("sk-cam--b");
    wallSlot.inert = v === "cart";
    wallSlot.setAttribute("aria-hidden", v === "cart" ? "true" : "false");
    counterSlot.inert = v !== "cart";
    counterSlot.setAttribute("aria-hidden", v !== "cart" ? "true" : "false");
    panWall();
    syncToast();
    updateCartUI();
  }

  function openCart() {
    if (busy || view === "cart") return Promise.resolve();
    busy = true;
    hideToast();
    closeCard();
    /* دوربین (دیوار/میز) چسبنده است و زیرِ هیروی آسمان نشسته؛ برای دیدنِ میز باید
       به ابتدای خودِ دیوار اسکرول شود، نه به بالای سند (که آسمان است) */
    var wallTop = heroTop();
    var scrollPart = Math.abs(window.scrollY - wallTop) > 2 ? scrollToY(wallTop, 650) : Promise.resolve();
    return Promise.all([scrollPart, wait(480)]).then(function () {
      live = false;
      pan += 1;
      setView("cart");
      return wait(820);
    }).then(function () {
      live = true;
      updateCounterUI();
      return wait(480);
    }).then(function () {
      below.hidden = true;
      busy = false;
    });
  }

  function closeCart() {
    if (busy || view !== "cart") return Promise.resolve();
    busy = true;
    below.hidden = false;
    pan += 1;
    setView("wall");
    return wait(1250).then(function () {
      live = false;
      busy = false;
    });
  }

  function openCheckout() {
    hideToast();
    var pre = view !== "cart" ? openCart().then(function () { return wait(650); }) : Promise.resolve();
    return pre.then(function () { setDrawer(true); });
  }

  function newOrder() {
    lines = [];
    ordered = false;
    return closeCart().then(function () {
      rebuildCounter();
      updateCartUI();
    });
  }

  function goSection(id) {
    var pre = view === "cart" ? closeCart().then(function () { return wait(60); }) : Promise.resolve();
    return pre.then(function () {
      var el = document.getElementById("kh-" + id);
      if (el) el.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
    });
  }
  function goHome() { return view === "cart" ? closeCart() : scrollToTop(700); }

  /* =====================================================================
     میز سفارش و فلپ‌برد
     ===================================================================== */
  var LEFT = 32, RIGHT = 7, TOTAL_CELLS = 7, ROWS = 5; /* LEFT برای نام کامل + رنگ (بلندترین: «جاقلمی طرح قلم‌نی زیتونی مات» + «×۳») */
  var KH_GLYPHS_FA = "ابپتثجچحخدذرزسشصضطظعغفقکگلمنوهی۰۱۲۳۴۵۶۷۸۹×٬";
  var KH_GLYPHS_EN = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789X,";
  function glyphs() { return en() ? KH_GLYPHS_EN : KH_GLYPHS_FA; }
  var skcRowsEl, skcTotalEl, skcPlaque, skcDrawer, skcScene, skcTop, skcSum, skcPay, payFace, skcLive;

  var rowCells = [];   // [{left:[cell], right:[cell], keyMinus, keyPlus, row}]
  var totalCells = [];

  function makeCell() {
    var cell = document.createElement("span");
    cell.className = "skc-cell";
    var i = document.createElement("i");
    i.textContent = " ";
    cell.appendChild(i);
    var cur = " ";
    return {
      el: cell,
      set: function (ch, delay) {
        if (ch === cur) return;
        if (reduced()) { cur = ch; swap(ch); return; }
        window.setTimeout(function () {
          if (ch === cur) return;
          var step = 0, steps = 2 + Math.floor(Math.random() * 3);
          (function tick() {
            step += 1;
            if (step > steps) { cur = ch; swap(ch); return; }
            var g = glyphs(); swap(g[Math.floor(Math.random() * g.length)]);
            window.setTimeout(tick, 52);
          })();
        }, reduced() ? 0 : delay);
      },
    };
    function swap(c) {
      var ni = document.createElement("i");
      ni.textContent = c === " " ? " " : c;
      cell.replaceChild(ni, cell.firstChild);
    }
  }

  function makeFlaps(n, cls) {
    var wrap = document.createElement("span");
    wrap.className = "skc-flaps";
    if (cls) wrap.classList.add(cls);
    var cells = [];
    for (var i = 0; i < n; i++) { var c = makeCell(); wrap.appendChild(c.el); cells.push(c); }
    /* سلول پنهانِ اندازه‌گیری: عرض طبیعی هر گلیف را با همان فونت/اندازه‌ی سلول می‌سنجد */
    var meas = makeCell();
    meas.el.classList.add("skc-meas");
    meas.el.setAttribute("aria-hidden", "true");
    wrap.appendChild(meas.el);
    return { el: wrap, cells: cells, measEl: meas.el };
  }

  /* عرض سلول‌های نام = عرض خودِ گلیف؛ حروف فارسی مثل متن پیوسته به هم
     می‌رسند (سلول ثابت ۱ واحدی بین حروف فاصله می‌انداخت). گلیف تصادفیِ
     حین چرخش با overflow سلول بریده می‌شود. */
  function fitNameCells(flaps, chars) {
    var measEl = flaps.measEl, mi = measEl && measEl.querySelector("i");
    if (!mi) return;
    var du = measEl.getBoundingClientRect().width || 0;
    chars.forEach(function (ch, i) {
      mi.textContent = ch;
      var w = mi.getBoundingClientRect().width;
      if (!w || !du) w = (du || 12) * .8;
      flaps.cells[i].el.style.width = (Math.max(w + .6, du * .28)).toFixed(2) + "px";
    });
  }

  function renderFlaps(flaps, text, delay) {
    /* text: رشته (با splitCells قطعه می‌شود) یا آرایه‌ی خانه‌های آماده */
    var chars = Array.isArray(text) ? text.slice() : splitCells(text);
    if (chars.length > flaps.cells.length) chars = chars.slice(-flaps.cells.length);
    while (chars.length < flaps.cells.length) chars.push(" ");
    if (flaps.el.classList.contains("skc-flaps--name")) fitNameCells(flaps, chars);
    flaps.cells.forEach(function (c, i) { c.set(chars[i], delay + i * 26); });
  }

  function rowText(p, qty) {
    /* نام کامل محصول (بدون برش) + نشان تعداد؛ انگلیسی رقم لاتین می‌خواهد */
    var left = String(pName(p)) + (qty > 1 ? " " + (en() ? "X" + qty : "×" + fa(qty)) : "");
    var right = moneyK(qty * (prices[String(p.id).split(":")[0]] || 0));
    return { left: left, right: right.padStart(RIGHT, " ") };
  }
  /* کد سفارش در فلپ‌برد: ستون قیمت فقط ۷ خانه دارد و کد واقعی را می‌بُرد، پس کد
     همراه با برچسب در ستونِ نام می‌نشیند. خانه‌های این ردیف مستقیم ساخته می‌شوند
     (نه با splitCells): در فارسی خانه‌ها راست‌به‌چپ آرایش می‌شوند و splitCells
     خط‌تیره را با دسته‌ی ارقام یکجا وارونه می‌کند؛ این‌طور نویسه‌های کد وارونه
     داده می‌شوند تا بلوکِ کد چپ‌به‌راست درست خوانده شود (KH-261207-7449).
     ارقام اینجا به زبانِ فعلی برده می‌شوند؛ خودِ کد لاتین نگه داشته می‌شود */
  function orderCodeRow(no) {
    var label = splitCells(L("کد سفارش ", "Order "));
    var code = fa(no).split("");
    return label.concat(en() ? code : code.reverse());
  }
  function pair(a, b) {
    return { left: Array.isArray(a) ? a : a.slice(0, LEFT).padEnd(LEFT, " "), right: (b || "").padStart(RIGHT, " ") };
  }

  function buildCounter() {
    counterSlot.innerHTML =
      '<div class="skc-root" style="height:100%">' +
      '<div class="skc-top-ui"><span>' + L(T.shop, T.enShop) + '</span><span aria-live="polite" id="skcLive"></span></div>' +
      '<div class="skc-scene" id="skcScene">' +
      '<div class="skc-floor"></div>' +
      '<div class="skc-shadow"></div>' +
      '<div class="skc-front" aria-hidden="true">' +
      '<div class="skc-flute"></div>' +
      '<div class="skc-plate"><b>' + T.wordmark + '</b><span>' + L("کالکشن ۲۰۲۴ · ادغام هنر شرقی", "Collection 2024") + '</span><span>' + L("ساخت دست · برش خوشنویسی", "Handmade · Calligraphy") + "</span></div>" +
      '<div class="skc-flute"></div>' +
      "</div>" +
      '<div class="skc-lip"></div>' +
      '<div class="skc-top" id="skcTop"></div>' +
      '<div class="skc-board" role="group" aria-label="' + L("سبد شما", "Your cart") + '">' +
      '<span class="skc-board-label">' + L("سبد شما", "Your cart") + "</span>" +
      '<div class="skc-rows" id="skcRows"></div>' +
      '<div class="skc-total"><span class="skc-board-label">' + L("مجموع", "Total") + '</span><span class="skc-totalflaps" id="skcTotalWrap"></span></div>' +
      "</div>" +
      '<button type="button" class="skc-plaque" id="skcPlaque" disabled>' + L("تسویه", "Checkout") + "</button>" +
      '<form class="skc-drawer" id="skcDrawer" aria-hidden="true" novalidate>' +
      "<div>" +
      '<p class="skc-eyebrow">' + L(T.shop, T.enShop) + "</p>" +
      '<h2 class="skc-h">' + L("تسویه حساب", "Checkout") + "</h2>" +
      /* متن تسویه فقط چیزی را می‌گویند که واقعاً رخ می‌دهد: با درگاه، پرداخت آنلاین؛
         بدون درگاه، ثبت سفارش و تماس برای پرداخت؛ بدون بکند، حالت نمایشی */
      '<p class="skc-note">' +
      (window.KH_BACKEND_ON
        ? window.KH_GATEWAY
          ? L("پرداخت امن از طریق درگاه بانکی.<br>ارسال در ۴۸ ساعت · مرجوعی ۳۰ روزه.", "Secure payment via bank gateway.<br>Ships in 48 h · 30-day returns.")
          : L("سفارش شما ثبت می‌شود و برای پرداخت و هماهنگی ارسال با شما تماس می‌گیریم.", "Your order is registered and we will contact you for payment and delivery.")
        : L("پرداخت نمایشی است و سفارش واقعی ثبت نمی‌شود.<br>ارسال در ۴۸ ساعت · مرجوعی ۳۰ روزه · پرداخت امن.", "This is a demo checkout; no real order is placed.<br>Ships in 48 h · 30-day returns · Secure payment.")) +
      "</p>" +
      /* خط «خرید با حساب» (account.js محتوایش را می‌گذارد) — فقط با بکند */
      (window.KH_BACKEND_ON ? '<p class="skc-acct" id="skcAcct"></p>' : "") +
      '<p class="skc-sum" id="skcSum"></p>' +
      '<button type="button" class="skc-back" id="skcBackBtn" tabindex="-1">' + L("بازگشت به میز", "Back to the counter") + "</button>" +
      "</div>" +
      '<div class="skc-form">' +
      /* آدرس ارسال ساخت‌یافته و اجباری (کد پستی اختیاری): استان از فهرست، شهر،
         آدرس دقیق منزل. دو فیلد در هر ردیف تا ارتفاع فرم تغییری نکند */
      fField("name", L("نام و نام خانوادگی", "Full name"), L("مثلاً: آرش خیالی", "e.g. Arash Khiali"), false, "c1") +
      fField("phone", L("شماره تماس", "Phone"), "۰۹۱۲ ۳۴۵ ۶۷۸۹", true, "c2") +
      sField("province", L("استان", "Province"), "c1") +
      fField("city", L("شهر", "City"), L("مثلاً: تهران", "e.g. Tehran"), false, "c2") +
      fField("postalCode", L("کد پستی (اختیاری)", "Postal code (optional)"), L("۱۰ رقم", "10 digits"), true, "c1") +
      fField("email", L("ایمیل", "Email"), "shoma@example.com", false, "c2") +
      fField("address", L("آدرس دقیق", "Exact address"), L("خیابان، کوچه، پلاک، واحد", "Street, alley, no., unit"), false, "full") +
      /* فیلدهای کارت فقط در حالت نمایشی‌اند. با بکند، پرداخت روی صفحه‌ی خودِ درگاه
         انجام می‌شود و سایت هیچ داده‌ی کارتی نمی‌گیرد و نمی‌فرستد. */
      (window.KH_BACKEND_ON
        ? ""
        : fField("card", L("شماره کارت", "Card number"), "6037 9912 3456 7890", true, "full") +
          fField("expiry", "MM / YY", "08 / 29", true, "c1") +
          fField("cvc", "CVV2", "123", true, "c2")) +
      '<p class="skc-err" id="skcErr" role="alert"></p>' +
      '<div class="skc-form-foot">' +
      '<button type="submit" class="skc-flip" id="skcPay" tabindex="-1">' +
      '<span class="skc-fshadow"></span>' +
      '<span class="skc-air"><span class="skc-spin">' +
      '<span class="skc-face skc-face-top" id="payLabel">' + L("پرداخت", "Pay") + "</span>" +
      '<span class="skc-face skc-face-bot" aria-hidden="true"></span>' +
      "</span></span>" +
      "</button>" +
      "</div>" +
      "</div>" +
      "</form>" +
      "</div>" +
      "</div>";

    skcScene = document.getElementById("skcScene");
    skcTop = document.getElementById("skcTop");
    skcPlaque = document.getElementById("skcPlaque");
    skcDrawer = document.getElementById("skcDrawer");
    skcSum = document.getElementById("skcSum");
    skcPay = document.getElementById("skcPay");
    payFace = document.getElementById("payLabel");
    skcLive = document.getElementById("skcLive");
    skcTotalEl = makeFlaps(TOTAL_CELLS);
    skcTotalEl.el.classList.add("skc-flaps");
    document.getElementById("skcTotalWrap").replaceWith(skcTotalEl.el);

    var rowsWrap = document.getElementById("skcRows");
    rowCells = [];
    for (var i = 0; i < ROWS; i++) {
      var row = document.createElement("div");
      row.className = "skc-row";
      var leftF = makeFlaps(LEFT, "skc-flaps--name");
      var gap = document.createElement("span"); gap.className = "skc-gap";
      var rightF = makeFlaps(RIGHT);
      var keys = document.createElement("span"); keys.className = "skc-keys";
      var minus = document.createElement("button"); minus.type = "button"; minus.className = "skc-key"; minus.textContent = "−";
      var plus = document.createElement("button"); plus.type = "button"; plus.className = "skc-key"; plus.textContent = "+";
      keys.appendChild(minus); keys.appendChild(plus);
      row.appendChild(leftF.el); row.appendChild(gap); row.appendChild(rightF.el); row.appendChild(keys);
      rowsWrap.appendChild(row);
      rowCells.push({ row: row, left: leftF, right: rightF, minus: minus, plus: plus, lineIndex: -1 });
      (function (idx) {
        minus.addEventListener("click", function () {
          var l = lines[idx];
          if (l) updateQty(l.id, l.qty - 1);
        });
        plus.addEventListener("click", function () {
          var l = lines[idx];
          if (l) updateQty(l.id, l.qty + 1);
        });
      })(i);
    }

    skcPlaque.addEventListener("click", function () {
      if (done) newOrder(); else setDrawer(!drawer);
    });
    document.getElementById("skcBackBtn").addEventListener("click", function () { setDrawer(false); });
    /* «وارد شوید / حساب من» داخل کشو: پنجره‌ی حساب (account.js) باز می‌شود */
    skcDrawer.addEventListener("click", function (e) {
      if (e.target.closest("#skcAcctBtn") && window.KH_AUTH) window.KH_AUTH.open();
    });
    skcDrawer.addEventListener("submit", function (e) { e.preventDefault(); pay(); });
    Array.prototype.forEach.call(skcDrawer.querySelectorAll("input, select"), function (inp) {
      inp.addEventListener("input", function () {
        details[inp.name] = inp.value;
        showErr(""); /* با اصلاح هر فیلد، پیام خطای قبلی پاک می‌شود */
        var f = inp.closest(".skc-field");
        if (f) f.removeAttribute("data-bad");
        bad = bad.filter(function (x) { return x !== inp.name; });
      });
    });

    window.setTimeout(function () { counterMounted = true; }, 60);
    renderRows();
    /* اگر وزیرمتن هنوز لود نشده باشد سنجه‌ی عرض‌ها با فونت جایگزین شده؛
       پس از آماده‌شدن فونت‌ها یک‌بار دیگر ردیف‌ها سنجه می‌شوند */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { renderRows(); }).catch(function () {});
  }

  /* span = جای فیلد در شبکه‌ی دو ستونی: c1 | c2 | full.
     مشخصاتِ مشتری (نه کارت) نشانه‌ی تکمیل خودکار مرورگر دارند */
  var AC = { name: "name", phone: "tel", email: "email", city: "address-level2", postalCode: "postal-code", address: "street-address" };
  function fField(name, label, placeholder, ltr, span) {
    return '<label class="skc-field skc-f-' + name + " skc-" + span + '">' +
      "<span>" + label + "</span>" +
      '<input name="' + name + '" placeholder="' + placeholder + '" value="' + (details[name] || "").replace(/"/g, "&quot;") + '"' +
      (ltr ? ' class="ltr"' : "") +
      (name === "card" || name === "cvc" || name === "postalCode" ? ' inputmode="numeric"' : "") +
      (name === "postalCode" ? ' maxlength="10"' : "") +
      ' tabindex="-1" autocomplete="' + (AC[name] || "off") + '">' +
      "</label>";
  }
  /* فهرست استان‌ها (provinces.js): نام‌ها حتی در حالت انگلیسی فارسی‌اند — نشانیِ ارسال در ایران است */
  function sField(name, label, span) {
    var list = window.KH_PROVINCES || [];
    return '<label class="skc-field skc-f-' + name + " skc-" + span + '"><span>' + label + "</span>" +
      '<select name="' + name + '" dir="rtl" tabindex="-1" autocomplete="address-level1">' +
      '<option value="">' + L("— انتخاب کنید —", "— Choose —") + "</option>" +
      list.map(function (x) { return '<option value="' + x + '"' + (details[name] === x ? " selected" : "") + ">" + x + "</option>"; }).join("") +
      "</select></label>";
  }

  function rz(id, k) { return 60 + ((id.charCodeAt(0) * 7 + k * 11) % 9) - 4; }

  function later(fn, ms) { counterTimers.push(window.setTimeout(fn, reduced() ? 0 : ms)); }

  function updateQty(id, qty) {
    if (done || go) return;
    var q = Math.max(0, Math.min(9, qty));
    var before = lines.find(function (l) { return l.id === id; });
    var beforeQty = before ? before.qty : 0;
    var vr = variant(id);
    var has = lines.some(function (l) { return l.id === id; });
    var next = has
      ? lines.map(function (l) { return l.id === id ? { id: id, qty: q } : l; })
      : lines.concat([{ id: id, qty: q }]);
    next = next.filter(function (l) { return l.qty > 0; });
    var afterQty = q;
    if (afterQty < beforeQty) {
      var p = vr ? vr.p : product(id);
      var slot = slots[id];
      var gone = [];
      for (var k = afterQty; k < Math.min(beforeQty, 3); k++) {
        gone.push({ key: id + "-" + k + "-" + Date.now(), slot: slot, k: k, image: vr ? vr.v.image : p.image, rz: rz(id, k) });
      }
      ghosts = ghosts.concat(gone);
      later(function () { ghosts = ghosts.filter(function (g) { return gone.indexOf(g) === -1; }); renderDecks(); }, 2000);
      if (afterQty === 0) delete slots[id];
    }
    lines = next;
    if (ordered && !lines.length) { /* بعد از پرداخت، سبد از نو شروع می‌شود */ }
    updateCounterUI();
    refreshFlips();
    updateCartUI();
  }

  function renderDecks() {
    skcTop.innerHTML = "";
    if (!live) return;
    lines.forEach(function (l, li) {
      var vr = variant(l.id);
      var p = vr ? vr.p : product(l.id);
      if (!p) return;
      if (slots[l.id] === undefined) {
        var used = Object.keys(slots).map(function (k) { return slots[k]; });
        var s = 0; while (used.indexOf(s) !== -1) s++;
        slots[l.id] = s;
      }
      var n = Math.min(l.qty, 3);
      for (var k = 0; k < n; k++) {
        var d = document.createElement("div");
        d.className = "skc-deck";
        d.setAttribute("data-in", "");
        d.style.setProperty("--slot", slots[l.id]);
        d.style.setProperty("--k", k);
        d.style.setProperty("--rz", rz(l.id, k) + "deg");
        d.style.setProperty("--d", (k ? 0 : li * 160) + "ms");
        d.innerHTML = '<div class="skc-deck-in"><img src="' + (vr ? vr.v.image : p.image) + '" alt="" draggable="false"></div>';
        if (k === n - 1) {
          var b = document.createElement("button");
          b.type = "button";
          b.setAttribute("aria-label", L("حذف یک ", "Remove one ") + pName(p) + (vr ? " " + vName(vr.v) : ""));
          b.disabled = !!done;
          b.addEventListener("click", function () { updateQty(l.id, l.qty - 1); });
          d.appendChild(b);
        }
        skcTop.appendChild(d);
      }
    });
    ghosts.forEach(function (g) {
      var d = document.createElement("div");
      d.className = "skc-deck";
      d.setAttribute("data-out", "");
      d.style.setProperty("--slot", g.slot);
      d.style.setProperty("--k", g.k);
      d.style.setProperty("--rz", g.rz + "deg");
      d.innerHTML = '<div class="skc-deck-in"><img src="' + g.image + '" alt="" draggable="false"></div>';
      skcTop.appendChild(d);
    });
  }

  function renderRows() {
    var rows = [];
    if (done) {
      rows.push(pair(L("با سپاس", "THANK YOU"), ""));
      rows.push(pair(orderCodeRow(done.no), ""));
      /* بدون درگاه فعال، سفارش در انتظار پرداخت می‌ماند — وعده‌ی ارسال نمی‌دهیم */
      rows.push(
        window.KH_BACKEND_ON && !window.KH_GATEWAY
          ? pair(L("در انتظار پرداخت", "AWAITING PAYMENT"), "")
          : pair(L("ارسال در", "SHIPS IN"), L("۴۸ ساعت", "48 H"))
      );
    } else if (live) {
      lines.slice(0, ROWS).forEach(function (l) {
        var vr = variant(l.id);
        var p = vr ? vr.p : product(l.id);
        if (p) rows.push(rowText(vr ? { id: l.id, name: pName(p) + " " + vName(vr.v) } : p, l.qty));
      });
      if (!lines.length) rows.push(pair(L("سبد خالی", "CART EMPTY"), ""));
    }
    while (rows.length < ROWS) rows.push(pair("", ""));
    rows.forEach(function (r, i) {
      var rc = rowCells[i];
      var l = (!done && live) ? lines[i] : undefined;
      var vr = l && variant(l.id);
      var p = l && (vr ? vr.p : product(l.id));
      rc.row.setAttribute("data-live", p ? "" : "false");
      if (!p) rc.row.removeAttribute("data-live");
      rc.minus.disabled = !p;
      rc.plus.disabled = !p || (l && l.qty >= 9);
      rc.minus.setAttribute("aria-label", p ? L("یک عدد کمتر ", "One less ") + pName(p) : L("کمتر", "Less"));
      rc.plus.setAttribute("aria-label", p ? L("یک عدد بیشتر ", "One more ") + pName(p) + (vr ? " " + vName(vr.v) : "") : L("بیشتر", "More"));
      renderFlaps(rc.left, r.left, i * 140);
      renderFlaps(rc.right, r.right, i * 140 + LEFT * 26);
    });
    var shownTotal = done ? done.total : live ? lineTotal(lines) : 0;
    renderFlaps(skcTotalEl, moneyK(shownTotal).padStart(TOTAL_CELLS, " "), ROWS * 140);
    if (skcLive) skcLive.textContent = done ? L("سفارش ", "Order ") + fa(done.no) : L("سبد ", "Cart ") + fa(lineCount(lines));
  }

  function updateCounterUI() {
    renderDecks();
    renderRows();
    skcPlaque.disabled = !done && !lines.length;
    skcPlaque.textContent = done ? L("سفارش جدید", "New order") : L("تسویه", "Checkout");
    var count = lineCount(lines);
    var total = lineTotal(lines);
    skcSum.textContent = countText(count, total);
    updateChead();
  }

  function rebuildCounter() {
    done = null; paid = false; go = ""; ghosts = []; slots = {};
    counterTimers.forEach(window.clearTimeout);
    counterTimers = [];
    buildCounter();
    updateCounterUI();
  }

  function setDrawer(o) {
    /* پس از ثبت سفارش تا «سفارش جدید»، فرم تسویه دوباره باز نمی‌شود */
    if (o && ordered) return;
    /* ثبت سفارش فقط با حساب کاربری (قانون روی سرور هم هست): مهمان به‌جای فرم، پنجره‌ی
       ورود/ثبت‌نام را می‌بیند و بعد از ورود، خودش به تسویه برمی‌گردد. حالت نمایشی
       (بدون بکند) حساب کاربری ندارد و مثل قبل کار می‌کند. */
    if (o && window.KH_BACKEND_ON && !signedIn()) {
      if (window.KH_AUTH) window.KH_AUTH.open("checkout");
      return;
    }
    drawer = o;
    skcScene.setAttribute("data-drawer", o ? "" : "false");
    if (!o) skcScene.removeAttribute("data-drawer");
    skcDrawer.setAttribute("data-open", o ? "" : "false");
    if (!o) skcDrawer.removeAttribute("data-open");
    skcDrawer.setAttribute("aria-hidden", o ? "false" : "true");
    Array.prototype.forEach.call(skcDrawer.querySelectorAll("input, select, button"), function (el) {
      el.tabIndex = o ? 0 : -1;
    });
    if (o) window.setTimeout(function () { skcDrawer.querySelector("input").focus({ preventScroll: true }); }, reduced() ? 0 : 750);
    updateChead();
  }

  /* کاربرِ واردشده (account.js) — مبنایِ اجباری‌بودنِ حساب برای ثبت سفارش */
  function signedIn() { return !!(window.KH_AUTH && window.KH_AUTH.user); }

  function validate() {
    var b = [];
    if (details.name.trim().length < 3) b.push("name");
    var ph = latin(details.phone).replace(/[\s\-()]/g, "");
    if (!/^(\+98|0098|0)?9\d{9}$/.test(ph)) b.push("phone");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) b.push("email");
    /* آدرس ارسال: استان و شهر اجباری، کد پستی اگر نوشته شده ۱۰ رقم است */
    if (!details.province) b.push("province");
    if (details.city.trim().length < 2) b.push("city");
    if (details.postalCode.trim() && !/^\d{10}$/.test(latin(details.postalCode).replace(/[\s-]/g, ""))) b.push("postalCode");
    if (details.address.trim().length < 4) b.push("address");
    /* فیلدهای کارت فقط در حالت نمایشی الزامی‌اند؛ پرداخت واقعی با درگاه است */
    if (!window.KH_BACKEND_ON) {
      if (latin(details.card).replace(/\D/g, "").length < 12) b.push("card");
      if (!/^(0[1-9]|1[0-2])\s*\/\s*\d{2}$/.test(latin(details.expiry).trim())) b.push("expiry");
      if (!/^\d{3,4}$/.test(latin(details.cvc).trim())) b.push("cvc");
    }
    return b;
  }

  function pay() {
    /* پس از ثبت سفارش تا «سفارش جدید»، ارسال دوباره‌ی همان سبد سفارش تکراری می‌سازد */
    if (go || ordered) return;
    var b = validate();
    bad = b;
    Array.prototype.forEach.call(skcDrawer.querySelectorAll(".skc-field"), function (f) { f.removeAttribute("data-bad"); });
    b.forEach(function (k) {
      var f = skcDrawer.querySelector(".skc-f-" + k);
      if (f) f.setAttribute("data-bad", "");
    });
    if (b.length) {
      go = "bail";
      skcPay.setAttribute("data-go", "bail");
      later(function () { go = ""; skcPay.removeAttribute("data-go"); }, 520);
      return;
    }
    var total = lineTotal(lines);

    /* ---------- پرداخت واقعی: سفارش به بکند می‌رود (قیمت سمت سرور حساب می‌شود) ---------- */
    if (window.KH_BACKEND_ON) {
      go = "kick";
      skcPay.setAttribute("data-go", "kick");
      /* شماره کارت/CVV هرگز به سرور فرستاده نمی‌شود — پرداخت درگاهی است */
      var body = {
        customer: {
          name: details.name.trim(),
          phone: details.phone.trim(),
          address: details.address.trim(),
          province: details.province,
          city: details.city.trim(),
          postalCode: latin(details.postalCode).replace(/[\s-]/g, "").trim(),
          email: details.email.trim(),
        },
        items: lines.map(function (l) {
          var v = variant(l.id);
          var p = v ? v.p : product(l.id);
          return { productId: p.id, variantKey: v ? v.v.key : "", qty: l.qty };
        }),
      };
      showErr("");
      fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
        .then(function (r) {
          /* بدنه حتی در خطا خوانده می‌شود تا پیام سرور به مشتری برسد */
          return r.json().catch(function () { return {}; }).then(function (res) {
            if (!r.ok) {
              var e = new Error((res && res.message) || "HTTP " + r.status);
              e.status = r.status;
              throw e;
            }
            return res;
          });
        })
        .then(function (res) {
          if (!res || !res.orderCode) {
            var e2 = new Error("bad-response");
            e2.status = 500;
            throw e2;
          }
          if (res.payUrl) {
            /* هدایت به درگاه زرین‌پال؛ برگشت با ?pay=…&order=CODE */
            window.location.href = res.payUrl;
            return;
          }
          go = ""; skcPay.removeAttribute("data-go");
          if (res.gatewayError) {
            showErr(L("سفارش ثبت شد ولی درگاه پرداخت جواب نداد؛ دقایقی بعد دوباره تلاش کنید یا با ما تماس بگیرید.", "Order saved, but the payment gateway did not respond — try again in a few minutes or contact us."));
            /* کشو زود بسته می‌شود؛ دکمه‌ی «پرداخت مجدد» روی توست می‌ماند */
            payToast(res.orderCode, "gateway");
          }
          /* سرور خانه‌های خالیِ حساب را با آدرس همین سفارش پر کرده است؛ کپیِ
             مرورگر از حساب تازه می‌شود تا «حساب من» همین حالا آدرس را نشان دهد */
          if (window.KH_AUTH) window.KH_AUTH.refresh();
          paid = true;
          /* ordered همین‌جا روشن می‌شود تا در فاصله‌ی انیمیشنِ پایانی، فرم دوباره
             ارسال نشود و دکمه‌ی «تسویه»ی سرِ میز فوراً برداشته شود */
          ordered = true;
          updateChead();
          payFace.textContent = L("ثبت شد", "SAVED");
          later(function () { setDrawer(false); }, 700);
          later(function () {
            done = { no: res.orderCode, total: res.total };
            ordered = true;
            updateCounterUI();
            updateCartUI();
          }, 1200);
        })
        .catch(function (err) {
          /* خطای ثبت سفارش هرگز «موفقیت» نشان نمی‌دهد: سفارشی ثبت نشده و
             مشتری باید بفهمد دوباره تلاش کند. حالت نمایشی فقط وقتی است که
             بکند از ابتدا در دسترس نبوده (انتهای همین تابع). */
          go = ""; skcPay.removeAttribute("data-go");
          showErr(orderErrText(err));
          /* نشست در فاصله‌ی بازبودن فرم منقضی شده است: وضعیت حساب از سرور تازه می‌شود و
             اگر واقعاً وارد نشده، پنجره‌ی ورود می‌آید (فرم تسویه‌ی مهمان بسته می‌شود) */
          if (err && err.status === 401 && window.KH_AUTH) {
            window.KH_AUTH.refresh(function (u) {
              if (!u) window.KH_AUTH.open("checkout");
            });
          }
        });
      return;
    }

    /* ---------- حالت نمایشی (بدون بکند / file://) ---------- */
    runDemoPay(total);
  }

  /* پیام خطای ثبت سفارش در کشو (زیر فیلدها)؛ رشته‌ی خالی = پنهان */
  function showErr(msg) {
    var el = document.getElementById("skcErr");
    if (el) el.textContent = msg || "";
  }
  function orderErrText(err) {
    var s = err && err.status;
    if (s === 429) return L("درخواست‌های زیاد — یک دقیقه صبر کنید و دوباره امتحان کنید.", "Too many requests — wait a minute and try again.");
    if (s === 401) return L("برای ثبت سفارش، اول وارد حساب کاربری شوید یا حساب بسازید.", "Sign in or create an account to place your order.");
    if (s === 400 || s === 404 || s === 413) {
      return en() ? "Order could not be placed — please check the fields and try again." : err.message || "ثبت سفارش انجام نشد؛ دوباره تلاش کنید.";
    }
    return L("ثبت سفارش انجام نشد؛ اتصال را بررسی کنید و دوباره امتحان کنید.", "Order could not be placed — check your connection and try again.");
  }

  function runDemoPay(total) {
    var no = String(1000 + ((total * 7 + lines.length * 13) % 900));
    go = "kick";
    skcPay.setAttribute("data-go", "kick");
    later(function () { paid = true; payFace.textContent = L("پرداخت شد", "PAID"); }, 400);
    later(function () { go = ""; skcPay.removeAttribute("data-go"); }, 820);
    later(function () { setDrawer(false); }, 1000);
    later(function () {
      done = { no: no, total: total };
      ordered = true;
      /* مثل قالب اصلی: سبد تا «سفارش جدید» روی میز می‌ماند */
      updateCounterUI();
      updateCartUI();
    }, 1500);
  }

  /* =====================================================================
     رویدادهای سراسری
     ===================================================================== */
  cartBtn.addEventListener("click", function () { view === "cart" ? closeCart() : openCart(); });
  window.addEventListener("scroll", panWall, { passive: true });

  /* زوم‌بک با چرخ موس: وقتی محصولی روی دیوار انتخاب شده، اسکرول به پایین
     کارت را می‌بندد و دوربین به نمای کل دیوار برمی‌گردد (مثل دکمه برگشت).
     تا وقتی کارت باز/در حال بسته است، صفحه‌ی پشت آن اسکرول نمی‌شود. */
  var wheelAcc = 0, wheelCool = 0;
  window.addEventListener("wheel", function (e) {
    if (view !== "wall" || drawer || sel === null) return;
    e.preventDefault(); /* اسکرول پشت کارت باعث جابه‌جایی دیوار نشود */
    /* ویکیت (مرورگر داخلی) دلتای چرخ را ریز می‌فرستد (۴ تا ۴۰ پیکسل به
       ازای هر شیار موس)، پس واحد خط/صفحه نرمال می‌شود و آستانه پایین است
       تا یک حرکت واقعی بس باشد؛ drift ریز به آستانه نمی‌رسد. شنیدن در فاز
       capture هم جلوی هر stopPropagation میانی را می‌گیرد. */
    var dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1);
    if (dy <= 0) { wheelAcc = 0; return; }
    var now = Date.now();
    if (now > wheelCool) wheelAcc = 0;
    wheelCool = now + 450;
    wheelAcc += dy;
    if (wheelAcc >= 28 && openCard) { wheelAcc = 0; closeCard(); }
  }, { passive: false, capture: true });
  var rzTimer = 0;
  window.addEventListener("resize", function () {
    window.clearTimeout(rzTimer);
    rzTimer = window.setTimeout(measureWall, 160);
  });
  cheadBack.addEventListener("click", function () { closeCart(); });
  cheadGo.addEventListener("click", function () { setDrawer(true); });
  toastGo.addEventListener("click", function () {
    if (toastPay) payAgain(toastPay, function (msg) { toastMeta.textContent = msg; });
    else openCheckout();
  });

  window.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (drawer) setDrawer(false);
    else if (sel !== null) closeCard();
    else if (view === "cart") closeCart();
  });

  /* سوییچ زبان (از main.js صدا می‌شود): بخش‌های ساخته‌شده با متن زبان تازه از نو ساخته می‌شوند */
  window.KH_refreshLang = function () {
    window.clearTimeout(cardTimer);
    var wasOpen = openCard ? sel : null;
    sel = null; card = null; openCard = false;
    drawer = false;
    if (details.address === T.demo.address || details.address === T.demo.addressEn) {
      details.address = en() ? T.demo.addressEn : T.demo.address;
    }
    hideToast();
    /* main.js پیش از این فراخوانی متن دکمه را به زبان تازه گذاشته است */
    toastGoHome = toastGo.textContent;
    toastGo.style.display = "";
    buildWall();
    buildCounter();
    updateAcctLine();
    buildLineup();
    updateCounterUI();
    updateCartUI();
    if (wasOpen !== null) focusBoard(wasOpen);
  };

  /* حساب مشتری (account.js): پس از ورود/ثبت‌نام/ویرایشِ مشخصات، داده‌ی حساب در
     فرم تسویه می‌نشیند. خانه‌های خالیِ حساب چیزی را پاک نمی‌کنند و با خروج هم
     داده‌ی تایپ‌شده‌ی مشتری سرِ جایش می‌ماند */
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function updateAcctLine() {
    var el = document.getElementById("skcAcct");
    if (!el) return;
    var u = window.KH_AUTH && window.KH_AUTH.user;
    el.innerHTML = u
      ? L("خرید با حساب: ", "Signed in as ") + "<b>" + escHtml(u.name) + "</b>" +
        ' · <button type="button" class="skc-acct-btn" id="skcAcctBtn">' + L("حساب من", "My account") + "</button>"
      : L("ثبت سفارش فقط با حساب کاربری: ", "Orders need an account: ") +
        '<button type="button" class="skc-acct-btn" id="skcAcctBtn">' + L("وارد شوید یا حساب بسازید", "Sign in or create one") + "</button>";
  }
  function applyAccount(u) {
    /* از حساب بیرون آمد، در حالی که فرم تسویه باز است: فرمِ مهمان بسته می‌شود */
    if (!u && drawer && window.KH_BACKEND_ON) setDrawer(false);
    ["name", "phone", "email", "address", "province", "city", "postalCode"].forEach(function (k) {
      if (!u || !u[k]) return;
      details[k] = u[k];
      var inp = document.querySelector('#skcDrawer [name="' + k + '"]');
      /* فهرست استان: اگر نامِ ذخیره‌شده در فهرست نباشد، همان چیزی که فهرست نشان می‌دهد مبناست */
      if (inp) { inp.value = u[k]; details[k] = inp.value; }
    });
    updateAcctLine();
  }
  document.addEventListener("kh:account", function (e) { applyAccount(e.detail && e.detail.user); });

  window.KH_registerShop({
    goSection: goSection,
    goHome: goHome,
    closeCard: closeCard,
    payAgain: payAgain, /* برای account.js: دکمه‌ی پرداخت در «سفارش‌های من» */
    checkout: openCheckout, /* برای account.js: ادامه‌ی تسویه بعد از ورود/ثبت‌نامِ اجباری */
  });

  /* برش تصویر جایگاه fly با اندازه ثابت CSS انجام می‌شود؛ اینجا فقط تیتر صفحه.
     اگر قیمت‌ها از بکند آمده باشد (KH_PRODUCTS_READY)، آرایه‌ی محصولات درجا
     تعویض و نقشه‌های قیمت/دیوار از نو ساخته می‌شوند — سپس دیوار ساخته می‌شود.
     بدون بکند (file:// یا سرور خاموش) همان داده‌ی استاتیک products.js. */
  function bootShop() {
    P.forEach(function (p) { prices[p.id] = p.price; });
    wallProducts = P.filter(function (p) { return p.wall; });
    buildWall();
    buildCounter();
    updateAcctLine();
    buildLineup();
    updateCartUI();
    updateCounterUI();
    greetBackFromGateway();
  }
  if (window.KH_PRODUCTS_READY && typeof window.KH_PRODUCTS_READY.then === "function") {
    window.KH_PRODUCTS_READY.then(function (list) {
      if (list && list.length) {
        P.length = 0;
        Array.prototype.push.apply(P, list);
        window.KH_BACKEND_ON = true; /* از این‌جا به بعد پرداخت/متن واقعی */
        /* با بکند، فرم تسویه با داده‌ی نمونه پر نمی‌شود: مشتری داده‌ی خودش را
           می‌نویسد، یا وارد حسابش می‌شود و خودکار پر می‌شود */
        details.name = details.phone = details.email = details.address = details.province = details.city = details.postalCode = "";
      }
      bootShop();
    }).catch(bootShop);
  } else {
    bootShop();
  }

  /* برگشت از درگاه: ‪?order=CODE&pay=ok|failed|canceled&ref=RECEIPT‬ → توستِ پرداخت.
     تا پیش‌بارگذار صفحه نرفته، توست دیده نمی‌شود؛ پس تا رفتن آن صبر می‌کند. */
  function greetBackFromGateway() {
    if (!window.KH_BACKEND_ON) return;
    var q = /(?:\?|&)(order|pay|ref)=([^&]+)/g, m, order = "", pay = "", ref = "";
    while ((m = q.exec(location.search))) {
      if (m[1] === "order") order = decodeURIComponent(m[2]);
      if (m[1] === "pay") pay = decodeURIComponent(m[2]);
      if (m[1] === "ref") ref = decodeURIComponent(m[2]).slice(0, 40);
    }
    if (!order && !pay) return;
    var waitPre = function () {
      var pre = document.getElementById("pre");
      if (!pre || getComputedStyle(pre).display === "none") {
        payToast(order, pay, ref);
        /* پاک‌کردن پارامترها تا با رفرش دوباره توست نیاید */
        try { history.replaceState(null, "", location.pathname); } catch (e) {}
        return;
      }
      window.setTimeout(waitPre, 300);
    };
    waitPre();
  }

  /* توستِ پرداخت — پیام فقط چیزی را می‌گوید که واقعاً رخ داده.
     pay = ok | failed | canceled | gateway   (gateway = سفارش ثبت شد ولی درگاه جواب نداد).
     وقتی سفارش در انتظار پرداخت است و درگاه روشن است، دکمه‌ی «پرداخت مجدد» می‌آید و
     توست خودبه‌خود نمی‌رود تا مشتری فرصت تصمیم داشته باشد. */
  function payToast(order, pay, ref) {
    toastImg.src = P[0] ? P[0].image : "";
    if (!order) {
      toastTitle.textContent = pay === "canceled" ? L("پرداخت ناتمام ماند", "Payment not completed") : L("پرداخت انجام نشد", "Payment failed");
    } else {
      toastTitle.textContent =
        L("سفارش ", "Order ") + fa(order) +
        (pay === "ok"
          ? L(" — پرداخت شد ✓", " — paid ✓")
          : pay === "canceled"
          ? L(" — پرداخت ناتمام ماند", " — payment not completed")
          : pay === "gateway"
          ? L(" — پرداخت آنلاین شروع نشد", " — online payment did not start")
          : L(" — پرداخت انجام نشد", " — payment failed"));
    }
    var repay = !!order && pay !== "ok" && !!window.KH_GATEWAY;
    toastMeta.textContent = !order
      ? ""
      : pay === "ok"
      ? (ref ? L("رسید پرداخت: ", "Payment receipt: ") + fa(ref) + " · " : "") + L("این کد را برای پیگیری نگه دارید.", "Keep this code for tracking.")
      : repay
      ? L("سفارش ثبت شده و در انتظار پرداخت است.", "Your order is saved and awaiting payment.")
      : L("سفارش ثبت شده است؛ برای پرداخت با ما تماس بگیرید.", "Your order is saved — contact us to pay.");
    toastGo.style.display = repay ? "" : "none";
    toastGo.disabled = false;
    toastPayFor(repay ? order : "");
    toastOn = true;
    syncToast();
    window.clearTimeout(toastTimer);
    if (repay) return;
    toastTimer = window.setTimeout(function () {
      toastOn = false;
      toastGo.style.display = "";
      syncToast();
    }, 8000);
  }

  /* پرداخت مجددِ سفارشِ در انتظار: سرور (که صاحب سفارش را می‌شناسد) نشانیِ تازه‌ی
     درگاه را می‌دهد و مرورگر به صفحه‌ی پرداخت می‌رود. onErr = نمایش پیام خطا */
  function payAgain(code, onErr) {
    toastGo.disabled = true;
    fetch("/api/orders/" + encodeURIComponent(code) + "/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (res) {
          if (!r.ok) {
            var e = new Error((res && res.message) || "HTTP " + r.status);
            e.status = r.status;
            throw e;
          }
          return res;
        });
      })
      .then(function (res) {
        if (!res || !res.payUrl) throw new Error("bad-response");
        window.location.href = res.payUrl;
      })
      .catch(function (err) {
        toastGo.disabled = false;
        if (onErr) onErr(payAgainErrText(err));
      });
  }
  function payAgainErrText(err) {
    var s = err && err.status;
    if (s === 429) return L("درخواست‌های زیاد — یک دقیقه صبر کنید و دوباره امتحان کنید.", "Too many requests — wait a minute and try again.");
    if (s === 404) return L("این سفارش در این مرورگر پیدا نشد؛ کد سفارش را نگه دارید و با ما تماس بگیرید.", "This order isn't found in this browser — keep your order code and contact us.");
    if (s === 409) return L("این سفارش در انتظار پرداخت نیست.", "This order is not awaiting payment.");
    return L("درگاه پرداخت جواب نداد؛ دقایقی بعد دوباره تلاش کنید.", "The payment gateway did not respond — try again in a few minutes.");
  }
})();
