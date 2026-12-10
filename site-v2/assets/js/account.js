/* =====================================================================
   فضای خیال — account.js
   حساب مشتری: ثبت‌نام، ورود/خروج، مشخصات، تغییر رمز و سفارش‌های من.
   دکمه‌ی «ورود» در ناوبری + یک پنجره روی صفحه. با هر ورود/خروج/ویرایش، رویداد
   «kh:account» روی document منتشر می‌شود تا shop.js فرم تسویه را پیش‌پر کند.
   فقط با بکند کار می‌کند (file:// = حالت نمایشی، بدون حساب).

   جنسِ پنجره: Liquid Glass (پورت بومیِ liquid-glass-expandable-sidebar، بدون
   کتابخانه). خودِ شیشه در CSS است (style.css → .ska-surface)؛ این فایل فقط
   «لنز» را می‌سازد: نقشه‌ی جابه‌جایی که از اندازه‌ی واقعی کارت روی بوم نقاشی
   می‌شود و با یک فیلتر SVG به backdrop-filter می‌رسد تا لبه‌ی شیشه نور را بشکند.
   این فیلتر را فقط Chromium (Chrome/Edge) پشتیبانی می‌کند؛ جای دیگر و با
   ترجیحِ «شفافیت کمتر»، همان شیشه‌ی ساده بدون لنز می‌ماند.
   ===================================================================== */
(function () {
  "use strict";
  var KH = window.KH;
  var btn = document.getElementById("acctBtn");
  if (!KH || !btn || location.protocol === "file:" || !window.fetch) return;

  var label = document.getElementById("acctLabel");
  var en = function () { return KH.lang === "en"; };
  var L = function (fa, text) { return en() ? text : fa; };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  /* ---------- متن‌ها: [فارسی، English] ---------- */
  var T = {
    brand: ["فضای خیال", "Khial Space"],
    close: ["بستن", "Close"],
    navIn: ["حساب من: ", "My account: "],
    navOut: ["ورود / ثبت‌نام", "Sign in / Sign up"],
    tabLogin: ["ورود", "Sign in"],
    tabRegister: ["ثبت‌نام", "Sign up"],
    tabProfile: ["مشخصات", "Details"],
    tabOrders: ["سفارش‌ها", "Orders"],
    tabPass: ["رمز عبور", "Password"],
    hLogin: ["خوش برگشتی", "Welcome back"],
    hRegister: ["ساخت حساب", "Create account"],
    hAccount: ["حساب من", "My account"],
    fUser: ["نام کاربری یا شماره تماس", "Username or phone number"],
    fUsername: ["نام کاربری", "Username"],
    fPass: ["رمز عبور", "Password"],
    fNewPass: ["رمز عبور تازه", "New password"],
    fCurPass: ["رمز فعلی", "Current password"],
    fPass2: ["تکرار رمز عبور", "Confirm password"],
    fName: ["نام و نام خانوادگی", "Full name"],
    fPhone: ["شماره تماس", "Phone number"],
    fEmail: ["ایمیل (اختیاری)", "Email (optional)"],
    fProvince: ["استان", "Province"],
    fCity: ["شهر", "City"],
    fPostal: ["کد پستی (اختیاری)", "Postal code (optional)"],
    fAddress: ["آدرس دقیق منزل (خیابان، کوچه، پلاک، واحد)", "Exact address (street, alley, no., unit)"],
    addrSub: ["آدرس ارسال", "Delivery address"],
    choose: ["— انتخاب کنید —", "— Choose —"],
    show: ["نمایش رمز", "Show password"],
    hide: ["پنهان‌کردن رمز", "Hide password"],
    bLogin: ["ورود", "Sign in"],
    bRegister: ["ساخت حساب", "Create account"],
    bSave: ["ذخیره‌ی تغییرات", "Save changes"],
    bSaved: ["ذخیره شد ✓", "Saved ✓"],
    bPass: ["تغییر رمز", "Change password"],
    bLogout: ["خروج از حساب", "Sign out"],
    payAgain: ["پرداخت مجدد", "Pay again"],
    noAccount: ["حساب ندارید؟ ", "No account yet? "],
    haveAccount: ["قبلاً ثبت‌نام کرده‌اید؟ ", "Already registered? "],
    goRegister: ["ثبت‌نام کنید", "Sign up"],
    goLogin: ["وارد شوید", "Sign in"],
    userHint: ["۳ تا ۳۲ نویسه: حروف فارسی/انگلیسی، عدد، _ و . — با این نام وارد می‌شوید.", "3–32 characters: Persian/English letters, digits, _ and . — you sign in with it."],
    passHint: ["حداقل ۸ نویسه.", "At least 8 characters."],
    passNote: ["با تغییر رمز، دستگاه‌های دیگرِ این حساب از حساب بیرون می‌روند.", "Changing the password signs this account out on other devices."],
    finePrint: ["با ساخت حساب، این مشخصات نزد فروشگاه نگه داشته می‌شود تا در خرید بعدی خودکار پر شود.", "By creating an account, these details are kept by the shop to fill in your next checkout automatically."],
    loading: ["در حال خواندن…", "Loading…"],
    noOrders: ["با این حساب هنوز سفارشی ثبت نشده است.", "No orders with this account yet."],
    orderWord: ["کد سفارش ", "Order "],
    created: ["حساب شما ساخته شد؛ مشخصات‌تان از این پس در تسویه خودکار پر می‌شود.", "Your account is ready — your details will fill in automatically at checkout."],
    whyCheckout: ["ثبت سفارش فقط با حساب کاربری. وارد شوید یا حساب بسازید تا به تسویه برگردید.", "Orders are placed with an account only. Sign in or create one to continue to checkout."],
    passChanged: ["رمز عبور تغییر کرد.", "Your password has been changed."],
    vUsername: ["نام کاربری باید ۳ تا ۳۲ نویسه باشد: حروف فارسی/انگلیسی، عدد، _ و . — و حداقل یک حرف.", "Username must be 3–32 characters: Persian/English letters, digits, _ and . — with at least one letter."],
    vPassShort: ["رمز عبور باید حداقل ۸ نویسه باشد.", "Password must be at least 8 characters."],
    vPassLong: ["رمز عبور بیش از حد بلند است.", "Password is too long."],
    vPassCommon: ["این رمز خیلی رایج است؛ رمز دیگری انتخاب کنید.", "That password is too common — choose another."],
    vPassSame: ["رمز عبور نباید همان نام کاربری باشد.", "Password must not be the same as the username."],
    vMatch: ["دو رمز یکسان نیستند.", "The two passwords don't match."],
    vName: ["نام کوتاه است (حداقل ۳ نویسه).", "Name is too short (3 characters minimum)."],
    vPhone: ["شماره موبایل معتبر نیست.", "Invalid mobile number."],
    vEmail: ["ایمیل نامعتبر است.", "Invalid email address."],
    vProvince: ["استان را از فهرست انتخاب کنید.", "Choose a province from the list."],
    vCity: ["نام شهر کوتاه است.", "City name is too short."],
    vPostal: ["کد پستی باید ۱۰ رقم باشد.", "Postal code must be 10 digits."],
    vLong: ["متن بیش از حد بلند است.", "Too long."],
    vRequired: ["این فیلد را پر کنید.", "Please fill this in."],
    eRate: ["تلاش‌های زیاد — چند دقیقه صبر کنید و دوباره امتحان کنید.", "Too many attempts — wait a few minutes and try again."],
    eCreds: ["نام کاربری/شماره تماس یا رمز عبور درست نیست.", "Wrong username/phone number or password."],
    eCurPass: ["رمز فعلی درست نیست.", "The current password is wrong."],
    eUserTaken: ["این نام کاربری قبلاً گرفته شده؛ یکی دیگر انتخاب کنید.", "This username is already taken — pick another."],
    ePhoneTaken: ["این شماره تماس با یک حساب دیگر ثبت شده؛ با آن وارد شوید.", "This phone number already has an account — sign in with it."],
    eExpired: ["نشست شما منقضی شده؛ دوباره وارد شوید.", "Your session has expired — please sign in again."],
    eBad: ["داده نامعتبر است.", "Some details aren't valid — check the fields."],
    eNetwork: ["ارتباط با سرور برقرار نشد؛ اتصال را بررسی کنید و دوباره امتحان کنید.", "Couldn't reach the server — check your connection and try again."],
  };
  var t = function (k) { return T[k][en() ? 1 : 0]; };
  var STATUS = {
    pending: ["در انتظار پرداخت", "Awaiting payment"],
    paid: ["پرداخت‌شده", "Paid"],
    shipped: ["ارسال‌شده", "Shipped"],
    cancelled: ["لغوشده", "Cancelled"],
  };

  /* ---------- تاریخ میلادی → شمسی (الگوریتم jalaali-js) ---------- */
  function div(a, b) { return ~~(a / b); }
  function mod(a, b) { return a - ~~(a / b) * b; }
  function jalCal(jy) {
    var breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
    var gy = jy + 621, leapJ = -14, jp = breaks[0], jm, jump = 0, leap, leapG, march, n, i;
    for (i = 1; i < breaks.length; i += 1) {
      jm = breaks[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap: leap, gy: gy, march: march };
  }
  function g2d(gy, gm, gd) {
    var d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  }
  function d2g(jdn) {
    var j = 4 * jdn + 139361631;
    var i, gd, gm, gy;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    i = div(mod(j, 1461), 4) * 5 + 308;
    gd = div(mod(i, 153), 5) + 1;
    gm = mod(div(i, 153), 12) + 1;
    gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy: gy, gm: gm, gd: gd };
  }
  /* "2026-12-07 20:36:37" → «۱۴۰۵/۰۹/۱۶» (در انگلیسی با ارقام لاتین) */
  function jalaliDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ""));
    if (!m) return String(s || "");
    var gy = +m[1], gm = +m[2], gd = +m[3];
    var jy = gy - 621, r = jalCal(jy), k, jm, jd;
    var two = function (n) { return KH.fa(n < 10 ? "0" + n : String(n)); };
    k = g2d(gy, gm, gd) - g2d(gy, 3, r.march);
    if (k >= 0) {
      if (k <= 185) return KH.fa(jy) + "/" + two(1 + div(k, 31)) + "/" + two(mod(k, 31) + 1);
      k -= 186;
    } else {
      jy -= 1;
      k += 179;
      if (r.leap === 1) k += 1;
    }
    return KH.fa(jy) + "/" + two(7 + div(k, 30)) + "/" + two(mod(k, 30) + 1);
  }

  /* ---------- نرمال‌سازی (همان قواعد سرور) ---------- */
  function latinDigits(s) {
    return String(s)
      .replace(/[۰-۹]/g, function (d) { return String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)); })
      .replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
  }
  function normCreds(s) {
    return latinDigits(s)
      .replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
      .replace(/[ـ−–—]/g, "-")
      .trim();
  }
  var USERNAME_RE = /^[a-z0-9_.\u0621-\u063A\u0641-\u0648\u067E\u0686\u0698\u06A9\u06AF\u06CC]{3,32}$/;
  var USERNAME_HAS_LETTER = /[a-z\u0621-\u063A\u0641-\u0648\u067E\u0686\u0698\u06A9\u06AF\u06CC]/;
  function normUsername(s) {
    return normCreds(s).replace(/\u064A/g, "\u06CC").replace(/\u0643/g, "\u06A9").toLowerCase();
  }
  function normPhone(s) {
    var p = latinDigits(s).replace(/[\s\-().]/g, "");
    return /^(\+98|0098|0)?9\d{9}$/.test(p) ? p : null;
  }
  function byteLen(s) {
    try { return new TextEncoder().encode(s).length; } catch (e) { return s.length * 2; }
  }
  var COMMON = ["12345678", "123456789", "1234567890", "password", "password1", "qwertyuiop", "qwerty123", "11111111", "00000000", "12312312", "abcdefgh", "aaaaaaaa", "987654321", "iloveyou", "123456789a"];
  /* رمز مشکل دارد → کلید پیام؛ سالم → null */
  function passProblem(pw, username) {
    if (pw.length < 8) return "vPassShort";
    if (pw.length > 64 || byteLen(pw) > 72) return "vPassLong";
    if (pw === username) return "vPassSame";
    if (COMMON.indexOf(pw.toLowerCase()) !== -1) return "vPassCommon";
    return null;
  }

  /* ---------- سرور ---------- */
  function api(path, opts) {
    return fetch(path, Object.assign({ headers: { "Content-Type": "application/json" }, credentials: "same-origin" }, opts || {}))
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (b) {
          if (!r.ok) {
            var e = new Error((b && b.message) || "HTTP " + r.status);
            e.status = r.status;
            e.code = (b && b.error) || "";
            throw e;
          }
          return b;
        });
      });
  }
  /* پیام خطای سرور به زبان سایت؛ خطای اعتبارسنجی در فارسی، متن خودِ سرور است */
  function errText(err) {
    var s = (err && err.status) || 0, c = (err && err.code) || "";
    if (s === 429) return t("eRate");
    if (c === "wrong-credentials") return t("eCreds");
    if (c === "wrong-password") return t("eCurPass");
    if (c === "username-taken") return t("eUserTaken");
    if (c === "phone-taken") return t("ePhoneTaken");
    if (s === 401) return t("eExpired");
    if (s >= 400 && s < 500) return en() ? t("eBad") : (err.message || t("eBad"));
    return t("eNetwork");
  }

  /* ---------- وضعیت ---------- */
  var user = null;
  var overlay = null, card = null, body = null, surface = null;
  var view = "login"; /* login | register */
  var tab = "profile"; /* profile | orders | pass */
  var orders = null;
  var busy = false;
  var notice = ""; /* پیام موفقیتِ یک‌بارمصرف بالای حساب */
  var why = ""; /* «checkout» = مهمان برای تسویه آمده است؛ بعد از ورود/ثبت‌نام به تسویه برمی‌گردد */
  var savedTimer = 0;

  function setUser(u) {
    user = u;
    syncNav();
    document.dispatchEvent(new CustomEvent("kh:account", { detail: { user: u } }));
  }

  function syncNav() {
    btn.hidden = false;
    var first = user ? String(user.name || "").trim().split(/\s+/)[0] : "";
    if (first.length > 14) first = first.slice(0, 13) + "…";
    label.textContent = user ? first : t("tabLogin");
    btn.classList.toggle("sk-acctbtn--in", !!user);
    btn.setAttribute("aria-label", user ? t("navIn") + user.name : t("navOut"));
    if (card) card.children[1].setAttribute("aria-label", t("close")); /* دکمه‌ی بستن بیرون از بخشِ متحرک است */
  }

  /* ---------- ساخت پنجره ---------- */
  var EYE =
    '<svg class="ska-eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>' +
    '<svg class="ska-eye-shut" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.5 10.5 0 0 1 12 19c-7 0-11-7-11-7a19.8 19.8 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.9 10.9 0 0 1 12 4c7 0 11 8 11 8a19.8 19.8 0 0 1-3.22 4.56"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  function build() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.className = "ska";
    overlay.id = "skAuth";
    overlay.hidden = true;
    /* اسکلت یک‌بار ساخته می‌شود: لایه‌ی شیشه، دکمه‌ی بستن و بخشِ متحرکِ محتوا */
    overlay.innerHTML =
      '<div class="ska-card" role="dialog" aria-modal="true" aria-labelledby="skaTitle" tabindex="-1">' +
      '<div class="ska-surface" aria-hidden="true"></div>' +
      '<button type="button" class="ska-x" data-act="close">×</button>' +
      '<div class="ska-body"></div>' +
      "</div>";
    card = overlay.firstChild;
    surface = card.children[0];
    body = card.children[2];
    document.getElementById("root").appendChild(overlay);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
    card.addEventListener("click", onClick);
    card.addEventListener("submit", onSubmit);
    card.addEventListener("input", onInput);
    body.addEventListener("scroll", updateScrollEdges, { passive: true });
    /* در فاز capture: Escape و Tab به شنونده‌های دیگر (مثل بستن سبد) نمی‌رسند */
    document.addEventListener("keydown", onKey, true);
    watchLens();
  }

  /* ورودیِ رمز با چشمِ نمایش داخل یک بسته‌ی نسبی (چشم روی وسطِ ارتفاعِ ورودی می‌نشیند) */
  function field(k, textKey, type, attrs, value, hint) {
    var input = '<input name="' + k + '" type="' + type + '" ' + attrs + ' value="' + esc(value || "") + '">';
    if (type === "password") {
      input = '<span class="ska-inwrap">' + input +
        '<button type="button" class="ska-eye" aria-label="' + esc(t("show")) + '" aria-pressed="false">' + EYE + "</button></span>";
    }
    return (
      '<label class="ska-field' + (type === "password" ? " ska-field--pass" : "") + '" data-k="' + k + '">' +
      "<span>" + esc(t(textKey)) + "</span>" + input +
      (hint ? '<small class="ska-hint">' + esc(hint) + "</small>" : "") +
      "</label>"
    );
  }
  var AC_USER = 'autocomplete="username" autocapitalize="off" spellcheck="false" dir="auto"';
  var AC_TEL = 'autocomplete="tel" inputmode="tel" class="ltr"';
  var AC_MAIL = 'autocomplete="email" class="ltr"';

  /* فهرست استان‌ها (provinces.js): نام‌ها حتی در حالت انگلیسی فارسی‌اند */
  function selectField(k, textKey, value) {
    var list = window.KH_PROVINCES || [];
    return '<label class="ska-field" data-k="' + k + '"><span>' + esc(t(textKey)) + "</span>" +
      '<select name="' + k + '" dir="rtl"><option value="">' + esc(t("choose")) + "</option>" +
      list.map(function (x) { return '<option value="' + x + '"' + (value === x ? " selected" : "") + ">" + x + "</option>"; }).join("") +
      "</select></label>";
  }

  /* attr: «go» برای جابه‌جایی ورود ↔ ثبت‌نام (view)، «tab» برای تب‌های حساب من.
     نشانگرِ لغزنده (نورِ انتخاب) اول می‌آید تا پشت دکمه‌ها بماند؛ جای آن را placeMarker می‌گذارد */
  function tabs(list, current, attr) {
    return '<div class="ska-tabs" role="tablist" data-nav="' + attr + '"><span class="ska-marker" aria-hidden="true"></span>' + list.map(function (x) {
      return '<button type="button" class="ska-tab" role="tab" aria-selected="' + (x[0] === current) + '" data-' + attr + '="' + x[0] + '">' + esc(t(x[1])) + "</button>";
    }).join("") + "</div>";
  }
  function head(textKey) {
    return (
      '<p class="ska-eyebrow">' + esc(t("brand")) + "</p>" +
      '<h2 class="ska-h" id="skaTitle">' + esc(t(textKey)) + "</h2>"
    );
  }
  /* دو حرف اول نام برای آواتار («سارا محمدی» → «س م») */
  function initials(name) {
    var out = [];
    String(name || "").trim().split(/\s+/).slice(0, 2).forEach(function (w) {
      var ch = Array.from(w)[0];
      if (ch) out.push(ch);
    });
    return out.join(" ");
  }

  function loginForm() {
    return (
      '<form class="ska-form" data-form="login" novalidate>' +
      field("user", "fUser", "text", AC_USER, "") +
      field("pass", "fPass", "password", 'autocomplete="current-password" class="ltr"', "") +
      '<p class="ska-err" data-err></p>' +
      '<button type="submit" class="ska-btn ska-btn--primary">' + esc(t("bLogin")) + "</button>" +
      '<p class="ska-hint">' + esc(t("noAccount")) + '<button type="button" class="ska-link" data-go="register">' + esc(t("goRegister")) + "</button></p>" +
      "</form>"
    );
  }
  function registerForm() {
    return (
      '<form class="ska-form" data-form="register" novalidate>' +
      field("username", "fUsername", "text", AC_USER, "", t("userHint")) +
      '<div class="ska-row2">' +
      field("pass", "fNewPass", "password", 'autocomplete="new-password" class="ltr"', "", t("passHint")) +
      field("pass2", "fPass2", "password", 'autocomplete="new-password" class="ltr"', "") +
      "</div>" +
      field("name", "fName", "text", 'autocomplete="name" dir="auto"', "") +
      '<div class="ska-row2">' +
      field("phone", "fPhone", "tel", AC_TEL, "") +
        field("email", "fEmail", "email", AC_MAIL, "") +
      "</div>" +
      /* آدرس در ثبت‌نام پرسیده نمی‌شود: در مسیر ثبت سفارش (اجباری) گرفته می‌شود و در مشخصات قابل ویرایش است */
      '<p class="ska-err" data-err></p>' +
      '<button type="submit" class="ska-btn ska-btn--primary">' + esc(t("bRegister")) + "</button>" +
      '<p class="ska-hint">' + esc(t("haveAccount")) + '<button type="button" class="ska-link" data-go="login">' + esc(t("goLogin")) + "</button></p>" +
      '<p class="ska-fine">' + esc(t("finePrint")) + "</p>" +
      "</form>"
    );
  }
  function profileForm() {
    return (
      '<form class="ska-form" data-form="profile" novalidate>' +
      field("name", "fName", "text", 'autocomplete="name" dir="auto"', user.name) +
      field("phone", "fPhone", "tel", AC_TEL, user.phone) +
      field("email", "fEmail", "email", AC_MAIL, user.email) +
      '<p class="ska-sub">' + esc(t("addrSub")) + "</p>" +
      selectField("province", "fProvince", user.province) +
      '<div class="ska-row2">' +
      field("city", "fCity", "text", 'autocomplete="address-level2" dir="auto"', user.city) +
      field("postalCode", "fPostal", "text", 'autocomplete="postal-code" inputmode="numeric" maxlength="10" class="ltr"', user.postalCode) +
      "</div>" +
      field("address", "fAddress", "text", 'autocomplete="street-address" dir="auto"', user.address) +
      '<p class="ska-err" data-err></p>' +
      '<button type="submit" class="ska-btn ska-btn--primary">' + esc(t("bSave")) + "</button>" +
      "</form>"
    );
  }
  function passwordForm() {
    return (
      '<form class="ska-form" data-form="password" novalidate>' +
      field("current", "fCurPass", "password", 'autocomplete="current-password" class="ltr"', "") +
      field("pass", "fNewPass", "password", 'autocomplete="new-password" class="ltr"', "", t("passHint")) +
      field("pass2", "fPass2", "password", 'autocomplete="new-password" class="ltr"', "") +
      '<p class="ska-err" data-err></p>' +
      '<button type="submit" class="ska-btn ska-btn--primary">' + esc(t("bPass")) + "</button>" +
      '<p class="ska-fine">' + esc(t("passNote")) + "</p>" +
      "</form>"
    );
  }
  function ordersView() {
    if (orders === null) {
      loadOrders();
      return '<p class="ska-empty">' + esc(t("loading")) + "</p>";
    }
    if (!orders.length) return '<p class="ska-empty">' + esc(t("noOrders")) + "</p>";
    return (
      '<ul class="ska-orders">' +
      orders.map(function (o) {
        var items = (o.items || []).map(function (it) { return esc(it.name) + " ×" + KH.fa(it.qty); }).join(en() ? ", " : "، ");
        var st = STATUS[o.status] || [o.status, o.status];
        /* سفارشِ در انتظارِ پرداخت، وقتی درگاه روشن است، دکمه‌ی پرداخت دارد */
        var payBtn = o.status === "pending" && window.KH_GATEWAY
          ? '<button type="button" class="ska-btn ska-btn--primary ska-order-pay" data-pay="' + esc(o.code) + '">' + esc(t("payAgain")) + "</button>"
          : "";
        return (
          '<li class="ska-order">' +
          '<div class="ska-order-main"><b>' + esc(t("orderWord")) + KH.fa(o.code) + "</b>" +
          '<small>' + esc(jalaliDate(o.createdAt)) + "</small>" +
          '<small>' + items + "</small></div>" +
          '<div class="ska-order-side"><b>' + KH.money(o.total) + esc(L(" تومان", " Toman")) + "</b>" +
          '<span class="ska-pill ska-pill--' + esc(o.status) + '">' + esc(st[en() ? 1 : 0]) + "</span>" + payBtn + "</div>" +
          "</li>"
        );
      }).join("") +
      "</ul>"
    );
  }
  /* محتوای زیر تب‌های «حساب من» */
  function accountContent() {
    var h = notice ? '<p class="ska-ok">' + esc(notice) + "</p>" : "";
    if (tab === "profile") h += profileForm();
    else if (tab === "orders") h += ordersView();
    else h += passwordForm();
    return h + '<button type="button" class="ska-btn ska-btn--ghost ska-out" data-act="logout">' + esc(t("bLogout")) + "</button>";
  }
  /* محتوای زیر تب‌های ورود/ثبت‌نام */
  function guestContent(name) {
    /* مهمانی که برای تسویه آمده، دلیلِ اجباری‌بودنِ ورود را بالای فرم می‌بیند */
    return (why === "checkout" ? '<p class="ska-why">' + esc(t("whyCheckout")) + "</p>" : "") +
      (name === "login" ? loginForm() : registerForm());
  }
  function render() {
    if (!card) return;
    var h;
    if (user) {
      h = head("hAccount") +
        '<div class="ska-id"><span class="ska-avatar" aria-hidden="true">' + esc(initials(user.name)) + "</span>" +
        '<div class="ska-id-copy"><b>' + esc(user.name) + '</b><span><bdi>@' + esc(user.username) + "</bdi></span></div></div>" +
        tabs([["profile", "tabProfile"], ["orders", "tabOrders"], ["pass", "tabPass"]], tab, "tab") +
        '<div class="ska-panel">' + accountContent() + "</div>";
    } else {
      h = head(view === "login" ? "hLogin" : "hRegister") +
        tabs([["login", "tabLogin"], ["register", "tabRegister"]], view, "go") +
        '<div class="ska-panel">' + guestContent(view) + "</div>";
    }
    body.innerHTML = h;
    body.scrollTop = 0;
    afterPaint(true);
  }
  /* تعویض تب یا نمای ورود/ثبت‌نام بدون ساخت دوباره‌ی کل پنجره — نشانگرِ تب می‌لغزد */
  function switchTo(nav, name) {
    var wrap = body.querySelector('[data-nav="' + nav + '"]');
    if (!wrap) { render(); return; }
    if (nav === "go") view = name; else tab = name;
    notice = "";
    Array.prototype.forEach.call(wrap.querySelectorAll(".ska-tab"), function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-" + nav) === name ? "true" : "false");
    });
    var title = body.querySelector("#skaTitle");
    if (title && !user) title.textContent = t(name === "login" ? "hLogin" : "hRegister");
    var panel = body.querySelector(".ska-panel");
    if (panel) panel.innerHTML = user ? accountContent() : guestContent(name);
    body.scrollTop = 0;
    afterPaint(false);
  }
  /* بعد از هر ساخت/تعویض محتوا: نشانگر تب، لبه‌های اسکرول و لنزِ اندازه‌ی تازه */
  function afterPaint(first) {
    updateScrollEdges();
    placeMarker(first);
    scheduleLens();
  }
  /* نشانگر را زیر تبِ انتخابی می‌گذارد؛ first = بی‌لغزش (پنجره تازه باز شده یا زبان عوض شده) */
  function placeMarker(first) {
    var wrap = body ? body.querySelector("[data-nav]") : null;
    if (!wrap) return;
    var mk = wrap.querySelector(".ska-marker"), on = wrap.querySelector('[aria-selected="true"]');
    if (!mk || !on) return;
    if (first) mk.style.transition = "none";
    mk.style.width = on.offsetWidth + "px";
    mk.style.transform = "translateX(" + on.offsetLeft + "px)";
    if (first) { void mk.offsetWidth; mk.style.transition = ""; }
  }
  /* محوشدگی لبه‌های بالایی/پایینی وقتی محتوای پنجره از آن‌ها بیرون است */
  function updateScrollEdges() {
    if (!body) return;
    var more = body.scrollHeight - body.clientHeight - body.scrollTop;
    body.setAttribute("data-scrollable", body.scrollHeight > body.clientHeight + 1 ? "true" : "false");
    body.setAttribute("data-scroll-start", body.scrollTop > 4 ? "true" : "false");
    body.setAttribute("data-scroll-end", more > 4 ? "true" : "false");
  }
  function focusFirst() {
    var el = body.querySelector(".ska-form input") || body.querySelector(".ska-tab");
    if (el) el.focus({ preventScroll: true });
  }
  var readyDone = false, awaitingReady = false;
  function open(reason) {
    build();
    /* reason = "checkout": مهمان از فرم تسویه آمده است؛ بعد از ورود به تسویه برمی‌گردد */
    why = reason === "checkout" ? "checkout" : "";
    view = "login";
    tab = "profile";
    orders = null;
    notice = "";
    /* کارتِ بازِ دیوار با چرخ ماوس بسته می‌شد؛ پنجره‌ی حساب روی صفحه‌ی ساده باز شود */
    if (window.KH_shop && window.KH_shop.closeCard) window.KH_shop.closeCard();
    /* اول پنجره دیده شود، بعد محتوا ساخته شود: جای نشانگرِ تب به اندازه‌های واقعی نیاز دارد */
    overlay.hidden = false;
    document.documentElement.classList.add("ska-open");
    if (!readyDone) {
      /* تا بررسیِ نشست تمام شود فرم ورود نشان داده نمی‌شود؛ کاربری که وارد شده
         و در همان لحظه‌ی اول روی «ورود» زده، فرم ورود نمی‌بیند */
      awaitingReady = true;
      body.innerHTML = '<p class="ska-empty">' + esc(t("loading")) + "</p>";
      return;
    }
    render();
    focusFirst();
  }
  function close() {
    why = ""; /* بستنِ پنجره بدون ورود، قصدِ «ادامه‌ی تسویه» را هم پاک می‌کند */
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    document.documentElement.classList.remove("ska-open");
    btn.focus({ preventScroll: true });
  }
  /* بعد از ورود/ثبت‌نامی که برای تسویه آمده بود، همین حالا فرم تسویه باز می‌شود */
  function resumeCheckout() {
    if (window.KH_shop && window.KH_shop.checkout) window.KH_shop.checkout();
  }
  function pop() {
    btn.classList.remove("sk-acctbtn--pop");
    void btn.offsetWidth; /* شروع دوباره‌ی انیمیشن */
    btn.classList.add("sk-acctbtn--pop");
  }

  /* ---------- لنز: شکست نور روی لبه‌ی شیشه ---------- */
  var SVGNS = "http://www.w3.org/2000/svg";
  var LENS_SCALE = 20; /* میزان شکست (refraction در دموی کامپوننت) */
  var lensTimer = 0, lensSig = "";
  var mqReduce = null, mqContrast = null, mqForced = null;

  /* فاصله‌ی امضادار تا مستطیلِ گرد (منفی = داخل)؛ hw/hh نصف ابعاد، r شعاع گوشه */
  function roundedDistance(x, y, hw, hh, r) {
    var qx = Math.abs(x) - (hw - r), qy = Math.abs(y) - (hh - r);
    var ox = Math.max(qx, 0), oy = Math.max(qy, 0);
    return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
  }
  function lensOff() {
    return !!mqReduce && (mqReduce.matches || mqContrast.matches || mqForced.matches);
  }
  /* فیلتر SVG روی backdrop را فقط Chromium (Chrome/Edge) اجرا می‌کند */
  function lensSupported() {
    var ua = navigator.userAgent || "";
    return !lensOff() && /Chrome|Chromium|Edg/.test(ua) && !/CriOS/.test(ua) && !!window.CSS && CSS.supports("backdrop-filter", "url(#ska-lens)");
  }
  /* نقشه‌ی جابه‌جایی: در نوارِ لبه‌ی کارت (به ضخامتِ bevel) هر پیکسل به سمت بیرون برمی‌گردد؛
     قرمز/سبز = جابه‌جایی افقی/عمودی (۱۲۸ = هیچ). فیلتر SVG با این نقشه، پشتِ شیشه را
     در لبه می‌شکند — مثل شیبِ یک عدسی. نقشه کوچک‌تر از کارت نقاشی می‌شود (بیشینه ۲۲۴×۲۵۶). */
  function buildLens() {
    lensTimer = 0;
    if (!overlay || !card) return;
    if (overlay.hidden || !lensSupported()) { clearLens(); return; }
    var w = Math.round(card.offsetWidth), h = Math.round(card.offsetHeight);
    if (!w || !h) return;
    var radius = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0;
    var sig = w + "x" + h + ":" + radius;
    if (sig === lensSig) return;
    clearLens();
    lensSig = sig;
    var scale = Math.min(1, 224 / w, 256 / h);
    var mw = Math.max(1, Math.round(w * scale)), mh = Math.max(1, Math.round(h * scale));
    var canvas = document.createElement("canvas");
    canvas.width = mw;
    canvas.height = mh;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var img = ctx.createImageData(mw, mh), data = img.data;
    var hw = mw / 2, hh = mh / 2, rr = radius * scale;
    var bevel = Math.min(18, h / 4) * scale;
    for (var py = 0; py < mh; py += 1) {
      for (var px = 0; px < mw; px += 1) {
        var x = px - hw + 0.5, y = py - hh + 0.5;
        var d = roundedDistance(x, y, hw, hh, rr);
        var bend = d < 0 ? Math.sin(Math.min(1, -d / bevel) * Math.PI) : 0;
        var dx = roundedDistance(x + 1, y, hw, hh, rr) - d;
        var dy = roundedDistance(x, y + 1, hw, hh, rr) - d;
        var len = Math.hypot(dx, dy) || 1;
        var i = (py * mw + px) * 4;
        data[i] = 128 + (dx / len) * bend * 110;
        data[i + 1] = 128 + (dy / len) * bend * 110;
        data[i + 2] = 128;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "ska-filter-defs");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    var el = function (tag, attrs, parent) {
      var n = document.createElementNS(SVGNS, tag), k;
      for (k in attrs) n.setAttribute(k, attrs[k]);
      parent.appendChild(n);
      return n;
    };
    var defs = el("defs", {}, svg);
    /* فیلتر: نقشه روی کل کارت کشیده می‌شود و تصویرِ پشتِ شیشه را جابه‌جا می‌کند.
       مختصات باید پیکسلیِ مطلق باشد (userSpaceOnUse): با واحد درصدی، Chromium تصویرِ نقشه را
       درست اندازه نمی‌کند و کل پشتِ شیشه یکسره ۱۰px جابه‌جا می‌شد (سنجیده‌شد در Chrome 158) */
    var box = { x: "0", y: "0", width: String(w), height: String(h) };
    var filter = el("filter", Object.assign({ id: "ska-lens", filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" }, box), defs);
    el("feImage", Object.assign({ href: canvas.toDataURL(), preserveAspectRatio: "none", result: "map" }, box), filter);
    el("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: String(LENS_SCALE), xChannelSelector: "R", yChannelSelector: "G" }, filter);
    overlay.appendChild(svg);
    /* برشِ گوشه‌های گرد را overflow: hidden کارت انجام می‌دهد؛ ماسکِ SVG عمداً نیست */
    surface.style.setProperty("--gn-displacement", "url(#ska-lens)");
  }
  function clearLens() {
    lensSig = "";
    if (surface) {
      surface.style.removeProperty("--gn-displacement");
    }
    var old = overlay ? overlay.querySelector(".ska-filter-defs") : null;
    if (old) old.parentNode.removeChild(old);
  }
  /* با تایمر، نه requestAnimationFrame: اندازه‌ها همین حالا از layout خوانده می‌شوند و
     پنجره‌ی باز در پس‌زمینه (بدون فریم) هم لنزش را می‌گیرد */
  function scheduleLens() {
    if (!lensTimer) lensTimer = window.setTimeout(buildLens, 0);
  }
  /* ارتفاعِ کارت با هر محتوا عوض می‌شود و اندازه‌اش با فونت/پنجره؛ لنز دوباره ساخته می‌شود */
  function watchLens() {
    if (!mqReduce && window.matchMedia) {
      mqReduce = window.matchMedia("(prefers-reduced-transparency: reduce)");
      mqContrast = window.matchMedia("(prefers-contrast: more)");
      mqForced = window.matchMedia("(forced-colors: active)");
    }
    if (mqReduce) [mqReduce, mqContrast, mqForced].forEach(function (mq) { mq.addEventListener("change", scheduleLens); });
    var onResize = function () { lensSig = ""; scheduleLens(); placeMarker(true); updateScrollEdges(); };
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(card);
    else window.addEventListener("resize", onResize);
  }

  /* ---------- خطاها ---------- */
  function formErr(form, msg) {
    var el = form.querySelector("[data-err]");
    if (el) el.textContent = msg || "";
  }
  function clearBad(form) {
    Array.prototype.forEach.call(form.querySelectorAll(".ska-field[data-bad]"), function (f) { f.removeAttribute("data-bad"); });
    formErr(form, "");
  }
  function markBad(form, list) {
    /* list: [[کلید فیلد, کلید پیام]] — همه‌ی فیلدها علامت می‌خورند، پیامِ اولی نمایش داده می‌شود */
    list.forEach(function (p, i) {
      var f = form.querySelector('.ska-field[data-k="' + p[0] + '"]');
      if (f) f.setAttribute("data-bad", "");
      if (i === 0 && p[1]) formErr(form, t(p[1]));
    });
    var first = form.querySelector('.ska-field[data-bad] input');
    if (first) first.focus({ preventScroll: true });
  }
  function run(form, promise, ok) {
    if (busy) return;
    busy = true;
    var b = form.querySelector('button[type="submit"]');
    if (b) b.disabled = true;
    promise
      .then(function (r) { busy = false; if (b) b.disabled = false; ok(r); })
      .catch(function (err) {
        busy = false;
        if (b) b.disabled = false;
        if (err && err.status === 401 && user) {
          /* نشست منقضی شده: فرم ورود با پیام، جای حساب می‌آید */
          setUser(null);
          view = "login";
          notice = "";
          render();
          form = card.querySelector("form");
          formErr(form, t("eExpired"));
          return;
        }
        if (!form.isConnected) return;
        formErr(form, errText(err));
        var c = (err && err.code) || "";
        var k = c === "username-taken" ? "username" : c === "phone-taken" ? "phone" : c === "wrong-password" ? "current" : c === "wrong-credentials" ? "pass" : "";
        if (k) { var f = form.querySelector('.ska-field[data-k="' + k + '"]'); if (f) f.setAttribute("data-bad", ""); }
      });
  }
  function flash(button, textKey) {
    if (!button) return;
    var old = button.textContent;
    button.textContent = t(textKey);
    window.clearTimeout(savedTimer);
    savedTimer = window.setTimeout(function () { if (button.isConnected) button.textContent = old; }, 1800);
  }

  /* ---------- رویدادها ---------- */
  function onClick(e) {
    var eye = e.target.closest(".ska-eye");
    if (eye) {
      var inp = eye.parentNode.querySelector("input");
      var show = inp.type === "password";
      inp.type = show ? "text" : "password";
      eye.setAttribute("aria-pressed", show ? "true" : "false");
      eye.setAttribute("aria-label", t(show ? "hide" : "show"));
      eye.classList.toggle("ska-eye--show", show);
      inp.focus({ preventScroll: true });
      return;
    }
    var go = e.target.closest("[data-go]");
    if (go) { switchTo("go", go.getAttribute("data-go")); focusFirst(); return; }
    var tb = e.target.closest("[data-tab]");
    if (tb) { switchTo("tab", tb.getAttribute("data-tab")); return; }
    /* پرداخت سفارشِ در انتظار (دکمه‌ی «سفارش‌های من») */
    var pay = e.target.closest("[data-pay]");
    if (pay) {
      pay.disabled = true;
      if (window.KH_shop && window.KH_shop.payAgain) {
        window.KH_shop.payAgain(pay.getAttribute("data-pay"), function (msg) { pay.disabled = false; pay.textContent = msg; });
      }
      return;
    }
    var act = e.target.closest("[data-act]");
    if (!act) return;
    var a = act.getAttribute("data-act");
    if (a === "close") close();
    if (a === "logout") {
      act.disabled = true;
      api("/api/auth/logout", { method: "POST", body: "{}" })
        .then(function () { setUser(null); close(); })
        .catch(function () { act.disabled = false; });
    }
  }
  function onInput(e) {
    var f = e.target.closest(".ska-field");
    if (f) f.removeAttribute("data-bad");
    var form = e.target.closest("form");
    if (form) formErr(form, "");
  }
  function onKey(e) {
    if (!overlay || overlay.hidden) return;
    if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); return; }
    if (e.key !== "Tab") return;
    var list = Array.prototype.filter.call(card.querySelectorAll("button, input, [tabindex]"), function (el) { return !el.disabled && el.offsetParent !== null; });
    if (!list.length) return;
    e.stopPropagation(); /* Tab داخل پنجره می‌ماند */
    var first = list[0], last = list[list.length - 1], active = document.activeElement;
    if (!card.contains(active)) { e.preventDefault(); first.focus(); return; }
    if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  }
  function onSubmit(e) {
    var form = e.target.closest("form[data-form]");
    if (!form) return;
    e.preventDefault();
    if (busy) return;
    var kind = form.getAttribute("data-form");
    var val = function (k) { var i = form.querySelector('[name="' + k + '"]'); return i ? i.value : ""; };
    var send = function (path, body, ok) { run(form, api(path, { method: "POST", body: JSON.stringify(body) }), ok); };
    clearBad(form);

    if (kind === "login") {
      var u = val("user").trim(), p = normCreds(val("pass"));
      var bad = [];
      if (!u) bad.push(["user", "vRequired"]);
      if (!p) bad.push(["pass", "vRequired"]);
      if (bad.length) return markBad(form, bad);
      send("/api/auth/login", { user: u, pass: p }, function (r) {
        setUser(r.user);
        var goCheckout = why === "checkout";
        close();
        pop();
        if (goCheckout) resumeCheckout();
      });
      return;
    }

    if (kind === "register") {
      var username = val("username").trim(), pass = normCreds(val("pass")), pass2 = normCreds(val("pass2"));
      var name = val("name").trim(), phone = val("phone").trim(), email = val("email").trim();
      var probs = [];
      var nu = normUsername(username);
      if (!USERNAME_RE.test(nu) || !USERNAME_HAS_LETTER.test(nu)) probs.push(["username", "vUsername"]);
      var pp = passProblem(pass, nu);
      if (pp) probs.push(["pass", pp]);
      if (pass2 !== pass) probs.push(["pass2", "vMatch"]);
      if (name.length < 3) probs.push(["name", "vName"]);
      else if (name.length > 80) probs.push(["name", "vLong"]);
      if (!normPhone(phone)) probs.push(["phone", "vPhone"]);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) probs.push(["email", "vEmail"]);
      if (probs.length) return markBad(form, probs);
      send("/api/auth/register", { username: username, password: pass, name: name, phone: phone, email: email }, function (r) {
        setUser(r.user);
        /* اگر برای تسویه آمده بود: پنجره بسته می‌شود و فرم تسویه با مشخصات تازه‌اش باز می‌شود */
        if (why === "checkout") {
          close();
          resumeCheckout();
          return;
        }
        notice = t("created");
        tab = "profile";
        render();
      });
      return;
    }

    if (kind === "profile") {
      var nm = val("name").trim(), ph = val("phone").trim(), em = val("email").trim(), ad = val("address").trim();
      var pv = val("province"), ct = val("city").trim(), pc = val("postalCode").trim();
      var pr = [];
      if (nm.length < 3) pr.push(["name", "vName"]);
      else if (nm.length > 80) pr.push(["name", "vLong"]);
      if (!normPhone(ph)) pr.push(["phone", "vPhone"]);
      if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) pr.push(["email", "vEmail"]);
      /* آدرس اختیاری است؛ ولی اگر نصفه پر شده باشد، همین‌جا گفته می‌شود */
      if (ct.length === 1) pr.push(["city", "vCity"]);
      else if (ct.length > 60) pr.push(["city", "vLong"]);
      if (pc && !/^\d{10}$/.test(normCreds(pc).replace(/[\s-]/g, ""))) pr.push(["postalCode", "vPostal"]);
      if (ad.length > 500) pr.push(["address", "vLong"]);
      if (pr.length) return markBad(form, pr);
      var address = { province: pv, city: ct, postalCode: pc, address: ad };
      run(form, api("/api/auth/me", { method: "PATCH", body: JSON.stringify(Object.assign({ name: nm, phone: ph, email: em }, address)) }), function (r) {
        setUser(r.user);
        var idName = card.querySelector(".ska-id-copy b");
        if (idName) idName.textContent = r.user.name; /* سربرگ پنجره نام تازه را نشان دهد */
        flash(form.querySelector('button[type="submit"]'), "bSaved");
      });
      return;
    }

    if (kind === "password") {
      var cur = normCreds(val("current")), nx = normCreds(val("pass")), nx2 = normCreds(val("pass2"));
      var pb = [];
      if (!cur) pb.push(["current", "vRequired"]);
      var np = passProblem(nx, user ? normUsername(user.username) : "");
      if (np) pb.push(["pass", np]);
      if (nx2 !== nx) pb.push(["pass2", "vMatch"]);
      if (pb.length) return markBad(form, pb);
      send("/api/auth/password", { current: cur, next: nx }, function () {
        notice = t("passChanged");
        tab = "profile";
        render();
      });
    }
  }
  function loadOrders() {
    api("/api/auth/orders")
      .then(function (r) { orders = Array.isArray(r) ? r : []; if (user && tab === "orders" && !overlay.hidden) render(); })
      .catch(function () { orders = []; });
  }

  btn.addEventListener("click", open);

  /* تغییر زبان (از main.js): برچسب دکمه و پنجره‌ی باز با زبان تازه ساخته می‌شوند */
  var prevRefresh = window.KH_refreshLang;
  window.KH_refreshLang = function () {
    if (prevRefresh) prevRefresh();
    syncNav();
    if (overlay && !overlay.hidden && !awaitingReady) render();
  };

  /* برای shop.js: بازکردن پنجره (مثلاً از داخل فرم تسویه) و وضعیت جاری */
  window.KH_AUTH = {
    open: open,
    get user() { return user; },
    /* وضعیت حساب از سرور تازه می‌شود — برای وقتی که نشست در فاصله‌ی بازبودن فرم تسویه منقضی شده است */
    refresh: function (done) {
      return api("/api/auth/me")
        .then(function (r) { setUser(r.user || null); return user; })
        .catch(function () { return user; })
        .then(function (u) { if (done) done(u); return u; });
    },
    ready: api("/api/auth/me")
      .then(function (r) { setUser(r.user || null); return user; })
      .catch(function () { return null; })
      .then(function (u) {
        /* پنجره‌ای که پیش از پایانِ بررسی نشست باز شده، حالا با وضعیت درست ساخته می‌شود */
        readyDone = true;
        if (awaitingReady) {
          awaitingReady = false;
          if (overlay && !overlay.hidden) {
            render();
            focusFirst();
          }
        }
        return u;
      }),
  };
})();
