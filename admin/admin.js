/* =====================================================================
   فضای خیال — admin/admin.js
   منطق پنل: لاگین، سفارش‌ها (فیلتر/جستجو/تغییر وضعیت/جزئیات)، مشتریان
   (جستجو/جزئیات) و پنجره‌ی روی صفحه. محصولات (ویرایش درجا + ویرایشگر کامل)
   در admin-products.js است. Vanilla JS — بدون فریم‌ورک.
   ===================================================================== */
"use strict";

/* ---------- ابزارها ---------- */
function faDigits(s) {
  return String(s).replace(/\d/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹"[Number(d)]; });
}
function toman(n) {
  /* جداکننده‌ی هزارگان فارسی + ارقام فارسی */
  return faDigits(Number(n || 0).toLocaleString("en-US")).replace(/,/g, "٬") + " تومان";
}
function api(path, opts) {
  return fetch(path, Object.assign({ headers: { "Content-Type": "application/json" }, credentials: "same-origin" }, opts)).then(function (r) {
    if (r.status === 401) { showLogin(); throw new Error("unauthorized"); }
    /* پاسخ غیر موفق هرگز «موفق» حساب نمی‌شود؛ پیام سرور به فراخوان می‌رسد */
    if (!r.ok) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        var e = new Error((b && b.message) || "HTTP " + r.status);
        e.status = r.status;
        throw e;
      });
    }
    return r.json();
  });
}
function el(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
/* پیام کوتاه بالای یک فهرست (ذخیره شد / خطا) — همان جعبه‌ی پیامِ پرداخت */
function flashMsg(id, text, bad) {
  var m = el(id);
  if (!m) return;
  m.textContent = text;
  m.classList.toggle("bad", !!bad);
  m.hidden = false;
  window.clearTimeout(m._timer);
  m._timer = window.setTimeout(function () { m.hidden = true; }, bad ? 9000 : 4000);
}

/* ---------- حالت‌ها ---------- */
var STATUS_FA = { pending: "در انتظار پرداخت", paid: "پرداخت‌شده", shipped: "ارسال‌شده", cancelled: "لغوشده" };

function showLogin() {
  /* نشستِ ادمین تمام شده: پنجره‌ی باز هم بسته می‌شود */
  if (!el("modal").hidden) closeModal(true);
  el("loginBox").hidden = false;
  el("dash").hidden = true;
}
function showDash() {
  el("loginBox").hidden = true;
  el("dash").hidden = false;
  window.scrollTo(0, 0);
  loadStats().then(loadOrders, loadOrders);
}

/* ---------- پنجره‌ی روی صفحه ---------- */
var lastFocus = null;
/* پیش از بستن صدا می‌شود؛ false یعنی («تغییرات ذخیره نشده») بسته نشود */
var modalGuard = null;
function setModalGuard(fn) { modalGuard = fn; }
function openModal(html, wide) {
  lastFocus = document.activeElement;
  el("modalBody").innerHTML = html;
  el("modalCard").classList.toggle("modal-card--wide", !!wide);
  el("modal").hidden = false;
  document.body.classList.add("modal-open");
  el("modalX").focus();
}
function closeModal(force) {
  if (!force && modalGuard && modalGuard() === false) return;
  el("modal").hidden = true;
  document.body.classList.remove("modal-open");
  el("modalBody").innerHTML = "";
  modalGuard = null;
  if (lastFocus && document.contains(lastFocus) && lastFocus.focus) lastFocus.focus();
}
el("modalX").addEventListener("click", function () { closeModal(); });
el("modal").addEventListener("click", function (e) { if (e.target === el("modal")) closeModal(); });
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && !el("modal").hidden) closeModal();
});

/* ---------- نرمال‌سازی ورودی رمز/کاربر ----------
   اگر با کیبورد فارسی تایپ شود («۱۴۰۴»، خط تیره فارسی، نیم‌فاصله، نشانه‌های
   دوجهته‌ی کپی‌شده) ورودی هرگز با مقدار ذخیره‌شده یکی نمی‌شد؛ اینجا همه‌شان
   به معادل لاتین تبدیل می‌شوند — هم در کلاینت، هم در سرور. */
function normalizeCreds(s) {
  return String(s)
    .replace(/[۰-۹]/g, function (d) { return String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)); })
    .replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); })
    .replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[ـ−–—]/g, "-")
    .trim();
}

/* ---------- چشمِ رمز ---------- */
el("passEye").addEventListener("click", function () {
  var inp = el("pass");
  var show = inp.type === "password";
  inp.type = show ? "text" : "password";
  if (show) this.setAttribute("data-show", "");
  else this.removeAttribute("data-show");
  this.setAttribute("aria-pressed", show ? "true" : "false");
  this.setAttribute("aria-label", show ? "پنهان‌کردن رمز" : "نمایش رمز");
});

/* ---------- لاگین ---------- */
el("loginForm").addEventListener("submit", function (e) {
  e.preventDefault();
  el("loginErr").hidden = true;
  fetch("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({
      user: normalizeCreds(el("user").value),
      pass: normalizeCreds(el("pass").value),
    }),
  }).then(function (r) {
    if (r.status === 429) {
      /* قفل تلاش‌های زیاد — با رمز درست هم تا پایان پنجره باز نمی‌شود */
      el("loginErr").textContent = "تلاش‌های زیاد — چند دقیقه صبر کنید و دوباره امتحان کنید.";
      el("loginErr").hidden = false;
      return null;
    }
    if (r.status === 401) {
      el("loginErr").textContent = "نام کاربری یا رمز درست نیست";
      el("loginErr").hidden = false;
      return null;
    }
    return r.json();
  }).then(function (j) {
    if (j && j.ok) showDash();
  }).catch(function () {
    el("loginErr").textContent = "ارتباط با سرور برقرار نشد";
    el("loginErr").hidden = false;
  });
});
el("logoutBtn").addEventListener("click", function () {
  api("/api/admin/logout", { method: "POST" }).then(showLogin).catch(showLogin);
});

/* در شروع: تا بررسی سشن تمام شود فرم ورود نشان داده نمی‌شود تا با سشن معتبر
   اول فرم ورود و بلافاصله بعد داشبورد چشمک نزند. اگر سشن نبود یا پاسخی نرسید
   (شبکه کند)، فرم ورود می‌آید. */
el("loginBox").hidden = true;
var revealTimer = window.setTimeout(showLogin, 1500);
api("/api/admin/stats").then(function () {
  window.clearTimeout(revealTimer);
  showDash();
}).catch(function () {
  window.clearTimeout(revealTimer);
  showLogin();
});

/* ---------- تب‌ها ---------- */
el("tabOrders").addEventListener("click", function () { setTab("orders"); });
el("tabProducts").addEventListener("click", function () { setTab("products"); loadProducts(); });
el("tabCustomers").addEventListener("click", function () { setTab("customers"); loadCustomers(); });
var TABS = [["orders", "tabOrders", "ordersPane"], ["products", "tabProducts", "productsPane"], ["customers", "tabCustomers", "customersPane"]];
function setTab(t) {
  TABS.forEach(function (x) {
    el(x[1]).classList.toggle("on", t === x[0]);
    el(x[2]).hidden = t !== x[0];
  });
}

/* ---------- آمار (هم‌زمان می‌گوید درگاه روشن است یا نه؛ فهرست سفارش‌ها بعد از آن می‌آید) ---------- */
function loadStats() {
  return api("/api/admin/stats").then(function (s) {
    gatewayOn = !!s.gateway;
    el("syncBtn").hidden = !s.gateway;
    el("stats").innerHTML =
      "<span>سفارش <b>" + faDigits(s.orders) + "</b></span>" +
      "<span>در انتظار <b>" + faDigits(s.pending) + "</b></span>" +
      "<span>مشتری <b>" + faDigits(s.customers || 0) + "</b></span>" +
      "<span>درآمد <b>" + toman(s.revenue) + "</b></span>";
  }).catch(function () {});
}

/* ---------- سفارش‌ها ---------- */
var ordersById = {};
var gatewayOn = false;
var qTimer = 0;
el("q").addEventListener("input", function () {
  window.clearTimeout(qTimer);
  qTimer = window.setTimeout(loadOrders, 250);
});
el("status").addEventListener("change", loadOrders);
el("reloadBtn").addEventListener("click", function () { loadStats().then(loadOrders, loadOrders); });

/* آدرس ارسال: «استان، شهر» درشت و آدرس دقیق زیرش. سفارش‌های قدیمی استان/شهر
   ندارند و همان آدرس آزاد نشان داده می‌شوند */
function addressHtml(o) {
  /* «استان فارس، شیراز» — صریح، تا برای ارسال و چاپ روی بسته بدون ابهام باشد */
  var head = [];
  if (o.province) head.push("استان " + esc(o.province));
  if (o.city) head.push((o.province ? "" : "شهر ") + esc(o.city));
  var html = (head.length ? "<b>" + head.join("، ") + "</b>" + (o.address ? "<br>" : "") : "") + esc(o.address || "");
  if (o.postalCode) html += '<br><span class="muted">کد پستی <bdi>' + faDigits(esc(o.postalCode)) + "</bdi></span>";
  return html || "—";
}
/* متن لاتین/عددی (کد سفارش، تاریخ) در جدول راست‌به‌چپ: بسته‌بندی می‌شود تا
   ترتیب اجزایش برعکس نشود (مثل «KH-261210-8548» و «2026-12-10 18:55») */
function codeHtml(s) { return s ? "<bdi>" + esc(s) + "</bdi>" : "—"; }
function timeHtml(s) { return s ? '<bdi dir="ltr">' + faDigits(esc(s)) + "</bdi>" : "—"; }
function telHref(phone) { return "tel:+" + String(phone).replace(/\D/g, "").replace(/^0/, "98"); }
function emailOf(o) {
  return o.email && o.email !== "بدون ایمیل" ? o.email : "";
}

function loadOrders() {
  var qs = "?status=" + encodeURIComponent(el("status").value) + "&q=" + encodeURIComponent(el("q").value.trim());
  api("/api/admin/orders" + qs).then(function (rows) {
    ordersById = {};
    el("ordersEmpty").hidden = rows.length > 0;
    el("ordersBody").innerHTML = rows
      .map(function (o) {
        ordersById[o.id] = o;
        var btns = ["pending", "paid", "shipped", "cancelled"]
          .filter(function (s) { return s !== o.status; })
          .map(function (s) {
            return '<button data-id="' + o.id + '" data-s="' + s + '">' + STATUS_FA[s] + "</button>";
          })
          .join("");
        /* سفارشِ در انتظار و درگاهِ روشن: لینک پرداخت برای فرستادن به مشتری */
        var linkBtn =
          o.status === "pending" && gatewayOn
            ? '<button data-link="' + o.id + '" title="نشانی صفحه‌ی پرداخت این سفارش را بساز تا برای مشتری بفرستید">لینک پرداخت</button>'
            : "";
        var email = emailOf(o);
        return (
          "<tr>" +
          "<td><b>" + codeHtml(o.code) + "</b></td>" +
          "<td>" + timeHtml(o.createdAt) + "</td>" +
          /* نامِ دارنده‌ی حساب، با کلیک جزئیات همان مشتری را باز می‌کند */
          "<td>" +
          (o.userId ? '<button type="button" class="rowlink" data-cid="' + o.userId + '">' + esc(o.name) + "</button>" : esc(o.name)) +
          (o.username ? "<div style='color:#8a6d1d;font-weight:700'><bdi>@" + esc(o.username) + "</bdi></div>" : "") +
          (email ? "<div style='color:#7c7361'>" + esc(email) + "</div>" : "") +
          "</td>" +
          "<td>" + faDigits(esc(o.phone)) + "</td>" +
          "<td class='addr'>" + addressHtml(o) + "</td>" +
          "<td><b>" + toman(o.total) + "</b></td>" +
          '<td><span class="pill pill--' + o.status + '">' + STATUS_FA[o.status] + "</span>" + payInfo(o) + "</td>" +
          '<td class="status-btns"><button class="detail" data-oid="' + o.id + '">جزئیات</button>' + btns + linkBtn + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }).catch(function () {});
}

/* وضعیتِ پرداختِ هر سفارش، زیر همان وضعیت: رسید/زمان/کارت، تعداد تلاش‌ها،
   هشدارِ پرداخت تکراری و نشان سندباکس */
function payInfo(o) {
  var pays = o.payments || [];
  var dup = 0, sandbox = false, paid = null;
  pays.forEach(function (p) {
    if (p.status === "duplicate") dup += 1;
    if (p.status === "paid") paid = paid || p;
    if (p.gateway === "zarinpal-sandbox") sandbox = true;
  });
  var html = "";
  if ((o.status === "paid" || o.status === "shipped") && (o.paymentRef || o.paidAt)) {
    html +=
      "<div class='pay-line'>" +
      (o.paymentRef ? "رسید " + faDigits(esc(o.paymentRef)) : "") +
      (o.paidAt ? " · " + timeHtml(o.paidAt) : "") +
      (paid && paid.card_pan ? " · کارت " + esc(paid.card_pan) : "") +
      "</div>";
  } else if (o.status === "pending" && pays.length) {
    html += "<div class='pay-line'>" + faDigits(pays.length) + " تلاش پرداخت</div>";
  }
  if (dup) html += "<div class='pay-warn'>⚠ " + faDigits(dup) + " پرداخت تکراری — مبلغ را از پنل زرین‌پال برگشت بزنید</div>";
  if (sandbox) html += "<div class='pay-sandbox'>سندباکس · بدون پول واقعی</div>";
  return html;
}
/* آیا این سفارش پولِ واقعی از درگاه گرفته؟ (لغوش باید با هشدار باشد) */
function paidOnline(o) {
  return !!o && (o.payments || []).some(function (p) { return p.status === "paid" || p.status === "duplicate"; });
}

var payMsgTimer = 0;
function payMsg(text, bad) {
  var m = el("payMsg");
  m.textContent = text;
  m.classList.toggle("bad", !!bad);
  m.hidden = false;
  window.clearTimeout(payMsgTimer);
  payMsgTimer = window.setTimeout(function () { m.hidden = true; }, bad ? 9000 : 5000);
}

/* ---------- جزئیات سفارش (پنجره) ---------- */
var PAY_FA = { started: "شروع‌شده", paid: "پرداخت‌شده", failed: "ناموفق", duplicate: "تکراری — مبلغ باید برگشت داده شود" };
function paymentsHtml(o) {
  var pays = o.payments || [];
  if (!pays.length) {
    return "<p class='muted'>" + (o.paymentRef === "manual" ? "با تأیید دستی ادمین «پرداخت‌شده» شده است." : "پرداخت آنلاینی برای این سفارش ثبت نشده است.") + "</p>";
  }
  return (
    '<ul class="pay-list">' +
    pays
      .map(function (p) {
        return (
          "<li><b>" + (PAY_FA[p.status] || p.status) + "</b>" +
          "<span>" + toman(p.amount) + "</span>" +
          "<span>" + timeHtml(p.paid_at || p.created_at) + "</span>" +
          (p.ref_id ? "<span>رسید <bdi>" + faDigits(esc(p.ref_id)) + "</bdi></span>" : "") +
          (p.card_pan ? "<span>کارت <bdi>" + esc(p.card_pan) + "</bdi></span>" : "") +
          (p.gateway === "zarinpal-sandbox" ? "<span class='pay-sandbox'>سندباکس · بدون پول واقعی</span>" : "") +
          "</li>"
        );
      })
      .join("") +
    "</ul>"
  );
}
function orderModalHtml(o) {
  var items = o.items
    .map(function (it) {
      return (
        "<tr><td>" + esc(it.name_snapshot) + "</td><td>" + faDigits(it.qty) + "</td><td>" + toman(it.unit_price) +
        "</td><td><b>" + toman(it.unit_price * it.qty) + "</b></td></tr>"
      );
    })
    .join("");
  var btns = ["pending", "paid", "shipped", "cancelled"]
    .filter(function (s) { return s !== o.status; })
    .map(function (s) { return '<button data-id="' + o.id + '" data-s="' + s + '">' + STATUS_FA[s] + "</button>"; })
    .join("");
  var linkBtn = o.status === "pending" && gatewayOn
    ? '<button data-link="' + o.id + '" title="نشانی صفحه‌ی پرداخت این سفارش را بساز تا برای مشتری بفرستید">لینک پرداخت</button>'
    : "";
  var email = emailOf(o);
  return (
    '<div class="od">' +
    '<header class="od-head"><div><p class="modal-eyebrow">سفارش</p><h2 id="modalTitle">' + codeHtml(o.code) + "</h2>" +
    "<p>" + timeHtml(o.createdAt) + ' · <span class="pill pill--' + o.status + '">' + STATUS_FA[o.status] + "</span>" + payInfo(o) + "</p></div>" +
    '<div class="od-total"><small>مبلغ کل</small><b>' + toman(o.total) + "</b></div></header>" +
    '<div class="od-grid">' +
    "<section><h3>سفارش‌دهنده</h3><dl>" +
    "<dt>نام</dt><dd>" + esc(o.name) + "</dd>" +
    (o.username ? "<dt>حساب</dt><dd><bdi>@" + esc(o.username) + "</bdi></dd>" : "") +
    "<dt>تلفن</dt><dd><a href='" + telHref(o.phone) + "' dir=\"ltr\">" + faDigits(esc(o.phone)) + "</a></dd>" +
    (email ? "<dt>ایمیل</dt><dd>" + esc(email) + "</dd>" : "") +
    "</dl></section>" +
    "<section><h3>آدرس ارسال</h3><p class='od-addr'>" + addressHtml(o) + "</p></section>" +
    "</div>" +
    "<section><h3>اقلام</h3><table class='od-table'><thead><tr><th>محصول</th><th>تعداد</th><th>قیمت واحد</th><th>جمع</th></tr></thead><tbody>" +
    items + "</tbody></table></section>" +
    "<section><h3>پرداخت</h3>" + paymentsHtml(o) + "</section>" +
    '<footer class="od-foot"><span class="lbl">تغییر وضعیت:</span>' + btns + linkBtn + "</footer>" +
    "</div>"
  );
}
function openOrder(id) {
  var o = ordersById[Number(id)];
  if (o) openModal(orderModalHtml(o), true);
}

/* ---------- جزئیات مشتری (پنجره): مشخصات + آدرس + همه‌ی سفارش‌هایش ---------- */
function openCustomer(id) {
  api("/api/admin/customers/" + Number(id))
    .then(function (r) {
      var u = r.customer;
      r.orders.forEach(function (o) { ordersById[o.id] = o; }); /* کلیک روی هر سفارش، جزئیاتش را باز می‌کند */
      var list = r.orders
        .map(function (o) {
          return (
            '<button type="button" class="od-order" data-oid="' + o.id + '"><span><b>' + codeHtml(o.code) + "</b>" +
            "<small>" + timeHtml(o.createdAt) + "</small><small>" +
            esc(o.items.map(function (it) { return it.name_snapshot + " ×" + faDigits(it.qty); }).join("، ")) +
            "</small></span><span class='od-order-side'><b>" + toman(o.total) + "</b>" +
            '<span class="pill pill--' + o.status + '">' + STATUS_FA[o.status] + "</span></span></button>"
          );
        })
        .join("");
      openModal(
        '<div class="od">' +
        '<header class="od-head"><div><p class="modal-eyebrow">مشتری</p><h2 id="modalTitle">' + esc(u.name) + "</h2>" +
        "<p><bdi>@" + esc(u.username) + "</bdi> · ثبت‌نام " + timeHtml(u.createdAt) + "</p></div></header>" +
        '<div class="od-grid">' +
        "<section><h3>تماس</h3><dl>" +
        "<dt>تلفن</dt><dd><a href='" + telHref(u.phone) + "' dir=\"ltr\">" + faDigits(esc(u.phone)) + "</a></dd>" +
        (u.email ? "<dt>ایمیل</dt><dd>" + esc(u.email) + "</dd>" : "") +
        "</dl></section>" +
        "<section><h3>آدرس</h3><p class='od-addr'>" + addressHtml(u) + "</p></section>" +
        "</div>" +
        "<section><h3>سفارش‌ها (" + faDigits(r.orders.length) + ")</h3>" +
        (list || "<p class='muted'>با این حساب هنوز سفارشی ثبت نشده است.</p>") +
        "</section>" +
        "</div>",
        true
      );
    })
    .catch(function (err) {
      payMsg(err.status ? String(err.message).slice(0, 100) : "ارتباط با سرور برقرار نشد", true);
    });
}

/* ---------- رویدادها: جدول‌ها و پنجره (دکمه‌ها پویا هستند) ---------- */
document.addEventListener("click", function (e) {
  var link = e.target.closest("button[data-link]");
  if (link) {
    link.disabled = true;
    api("/api/admin/orders/" + link.getAttribute("data-link") + "/pay-link", { method: "POST" })
      .then(function (r) {
        payMsg(r.sandbox ? "لینک پرداختِ سندباکس ساخته شد (بدون پول واقعی)." : "لینک پرداخت ساخته شد.");
        window.prompt("لینک پرداخت این سفارش را برای مشتری بفرستید:", r.payUrl);
      })
      .catch(function (err) { payMsg(err.status ? String(err.message).slice(0, 80) : "درگاه پاسخ نداد", true); })
      .then(function () { link.disabled = false; });
    return;
  }
  var b = e.target.closest("button[data-id][data-s]");
  if (b) {
    if (b.disabled) return;
    var id = b.getAttribute("data-id"), to = b.getAttribute("data-s");
    /* لغوی سفارشی که آنلاین پرداخت شده = برگشت وجه؛ ادمین باید بداند */
    if (to === "cancelled" && paidOnline(ordersById[Number(id)])) {
      if (!window.confirm("این سفارش با درگاه پرداخت شده است. با لغوشدن، مبلغ باید از پنل زرین‌پال برگشت داده شود. لغو می‌کنید؟")) return;
    }
    b.disabled = true;
    api("/api/admin/orders/" + id, { method: "PATCH", body: JSON.stringify({ status: to }) })
      .then(function () {
        /* وضعیت عوض شد: پنجره‌ی جزئیات بسته و فهرست تازه می‌شود */
        closeModal(true);
        payMsg("وضعیت سفارش به «" + STATUS_FA[to] + "» تغییر کرد.");
        loadStats().then(loadOrders, loadOrders);
      })
      .catch(function (err) {
        /* خطا بی‌صدا رد نمی‌شود: دکمه‌ی همان وضعیت موقتاً پیام را نشان می‌دهد */
        var old = b.textContent;
        b.textContent = err.status ? String(err.message).slice(0, 40) : "انجام نشد";
        window.setTimeout(function () { b.textContent = old; b.disabled = false; }, 2200);
      });
    return;
  }
  var od = e.target.closest("[data-oid]");
  if (od) { openOrder(od.getAttribute("data-oid")); return; }
  var cd = e.target.closest("[data-cid]");
  if (cd) openCustomer(cd.getAttribute("data-cid"));
});

/* بررسی پرداخت‌های تأییدنشده (مشتری پرداخته ولی برگشت به سایت نرسیده) */
el("syncBtn").addEventListener("click", function () {
  var btn = this;
  btn.disabled = true;
  api("/api/admin/payments/sync", { method: "POST" })
    .then(function (r) {
      var applied = (r.applied || []).filter(function (x) { return x.ok; });
      var missed = (r.applied || []).filter(function (x) { return !x.ok; });
      payMsg(
        r.checked === 0
          ? "پرداختِ تأییدنشده‌ای در درگاه نیست."
          : applied.length
          ? faDigits(applied.length) + " پرداختِ جاافتاده تأیید شد: " + applied.map(function (x) { return x.code; }).join("، ") + (applied.some(function (x) { return x.duplicate; }) ? " (شامل پرداخت تکراری — برگشت وجه لازم است)" : "")
          : faDigits(r.checked) + " پرداخت تأییدنشده بررسی شد؛ هیچ‌کدام به سفارشِ در انتظارِ ما وصل نبود" + (missed.length ? " (" + faDigits(missed.length) + " مورد با مبلغ ناهماهنگ یا ناموفق)" : "") + "."
      );
      loadOrders();
      loadStats();
    })
    .catch(function (err) {
      payMsg(err.status ? String(err.message).slice(0, 80) : "درگاه پاسخ نداد", true);
    })
    .then(function () { btn.disabled = false; });
});

/* ---------- مشتریان (فقط خواندنی — از «ورود / ثبت‌نام» سایت) ---------- */
var cqTimer = 0;
el("cq").addEventListener("input", function () {
  window.clearTimeout(cqTimer);
  cqTimer = window.setTimeout(loadCustomers, 250);
});
function loadCustomers() {
  api("/api/admin/customers?q=" + encodeURIComponent(el("cq").value.trim()))
    .then(function (rows) {
      el("customersEmpty").hidden = rows.length > 0;
      el("customersBody").innerHTML = rows
        .map(function (c) {
          return (
            "<tr>" +
            "<td>" + esc(c.name) + "</td>" +
            "<td><b><bdi>" + esc(c.username) + "</bdi></b></td>" +
            "<td>" + faDigits(esc(c.phone)) + "</td>" +
            "<td>" + esc(c.city || c.province || "—") + "</td>" +
            "<td>" + faDigits(c.orders) + "</td>" +
            "<td>" + timeHtml(c.createdAt) + "</td>" +
            '<td class="status-btns"><button class="detail" data-cid="' + c.id + '">جزئیات</button></td>' +
            "</tr>"
          );
        })
        .join("");
    })
    .catch(function () {});
}
