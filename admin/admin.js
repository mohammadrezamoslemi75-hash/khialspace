/* =====================================================================
   فضای خیال — admin/admin.js
   منطق پنل: لاگین، سفارش‌ها (فیلتر/جستجو/تغییر وضعیت)، محصولات (قیمت/موجودی).
   Vanilla JS — بدون فریم‌ورک.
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

/* ---------- حالت‌ها ---------- */
var STATUS_FA = { pending: "در انتظار پرداخت", paid: "پرداخت‌شده", shipped: "ارسال‌شده", cancelled: "لغوشده" };

function showLogin() {
  el("loginBox").hidden = false;
  el("dash").hidden = true;
}
function showDash() {
  el("loginBox").hidden = true;
  el("dash").hidden = false;
  window.scrollTo(0, 0);
  loadStats().then(loadOrders, loadOrders);
}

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
var qTimer = 0;
el("q").addEventListener("input", function () {
  window.clearTimeout(qTimer);
  qTimer = window.setTimeout(loadOrders, 250);
});
el("status").addEventListener("change", loadOrders);
el("reloadBtn").addEventListener("click", function () { loadStats().then(loadOrders, loadOrders); });

function loadOrders() {
  var qs = "?status=" + encodeURIComponent(el("status").value) + "&q=" + encodeURIComponent(el("q").value.trim());
  api("/api/admin/orders" + qs).then(function (rows) {
    ordersById = {};
    el("ordersEmpty").hidden = rows.length > 0;
    el("ordersBody").innerHTML = rows
      .map(function (o) {
        ordersById[o.id] = o;
        var items = o.items
          .map(function (it) { return esc(it.name_snapshot) + " ×" + faDigits(it.qty); })
          .join("، ");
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
        return (
          "<tr>" +
          "<td><b>" + esc(o.code) + "</b></td>" +
          "<td>" + esc(o.createdAt) + "</td>" +
          "<td>" + esc(o.name) +
          /* حساب صاحب سفارش، اگر با حساب خرید کرده باشد */
          (o.username ? "<div style='color:#8a6d1d;font-weight:700'><bdi>@" + esc(o.username) + "</bdi></div>" : "") +
          "<div style='color:#7c7361'>" + esc(o.email || "") + "</div></td>" +
          "<td>" + faDigits(esc(o.phone)) + "</td>" +
          "<td class='addr'>" + esc(o.address) + "</td>" +
          "<td class='items'>" + items + "</td>" +
          "<td><b>" + toman(o.total) + "</b></td>" +
          '<td><span class="pill pill--' + o.status + '">' + STATUS_FA[o.status] + "</span>" + payInfo(o) + "</td>" +
          '<td class="status-btns">' + btns + linkBtn + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }).catch(function () {});
}

/* وضعیتِ پرداختِ هر سفارش، زیر همان وضعیت: رسید/زمان/کارت، تعداد تلاش‌ها،
   هشدارِ پرداخت تکراری و نشان سندباکس */
var ordersById = {};
var gatewayOn = false;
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
      (o.paidAt ? " · " + esc(o.paidAt) : "") +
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
  payMsgTimer = window.setTimeout(function () { m.hidden = true; }, 9000);
}

/* رویدادها روی جدول — دکمه‌ها پویا هستند */
el("ordersTable").addEventListener("click", function (e) {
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
  var b = e.target.closest("button[data-id]");
  if (!b) return;
  /* لغوی سفارشی که آنلاین پرداخت شده = برگشت وجه؛ ادمین باید بداند */
  if (b.getAttribute("data-s") === "cancelled" && paidOnline(ordersById[Number(b.getAttribute("data-id"))])) {
    if (!window.confirm("این سفارش با درگاه پرداخت شده است. با لغوشدن، مبلغ باید از پنل زرین‌پال برگشت داده شود. لغو می‌کنید؟")) return;
  }
  api("/api/admin/orders/" + b.getAttribute("data-id"), {
    method: "PATCH",
    body: JSON.stringify({ status: b.getAttribute("data-s") }),
  }).then(function () { loadStats().then(loadOrders, loadOrders); }).catch(function (err) {
    /* خطا بی‌صدا رد نمی‌شود: دکمه‌ی همان وضعیت موقتاً پیام را نشان می‌دهد */
    var old = b.textContent;
    b.textContent = err.status ? String(err.message).slice(0, 40) : "انجام نشد";
    b.disabled = true;
    window.setTimeout(function () { b.textContent = old; b.disabled = false; }, 2200);
  });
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

/* ---------- محصولات ---------- */
function loadProducts() {
  api("/api/admin/products").then(function (rows) {
    el("productsBody").innerHTML = rows
      .map(function (p) {
        return (
          '<tr class="products-row" data-id="' + esc(p.id) + '">' +
          "<td>" + esc(p.name) + '<div style="color:#7c7361">' + esc(p.name_en) + "</div></td>" +
          '<td><input type="number" min="1" step="1000" value="' + p.price + '" data-f="price"></td>' +
          '<td><input type="number" min="0" step="1" value="' + p.stock + '" data-f="stock"></td>' +
          '<td><input type="checkbox"' + (p.active ? " checked" : "") + ' data-f="active"></td>' +
          "<td><button disabled>ذخیره</button></td>" +
          "</tr>"
        );
      })
      .join("");
  }).catch(function () {});
}

/* ویرایش درجا: فعال‌سازی دکمه‌ی ذخیره و ارسال تغییرات */
el("productsTable").addEventListener("input", function (e) {
  var row = e.target.closest("tr.products-row");
  if (row) row.querySelector("button").disabled = false;
});
el("productsTable").addEventListener("change", function (e) {
  var row = e.target.closest("tr.products-row");
  if (row) row.querySelector("button").disabled = false;
});
el("productsTable").addEventListener("click", function (e) {
  var btn = e.target.closest("button");
  if (!btn || btn.disabled) return;
  var row = btn.closest("tr.products-row");
  var fail = function (msg) {
    btn.textContent = String(msg).slice(0, 80);
    window.setTimeout(function () { btn.textContent = "ذخیره"; }, 2400);
  };
  /* قیمت خالی یا صفر هرگز فرستاده نمی‌شود — سفارش رایگان می‌شد */
  var price = Math.round(Number(row.querySelector('[data-f="price"]').value));
  if (!Number.isFinite(price) || price < 1) return fail("قیمت باید بزرگ‌تر از صفر باشد");
  var body = {
    price: price,
    stock: Math.max(0, Math.round(Number(row.querySelector('[data-f="stock"]').value) || 0)),
    active: row.querySelector('[data-f="active"]').checked ? 1 : 0,
  };
  api("/api/admin/products/" + row.getAttribute("data-id"), { method: "PATCH", body: JSON.stringify(body) })
    .then(function () { btn.disabled = true; btn.textContent = "ذخیره شد ✓"; window.setTimeout(function () { btn.textContent = "ذخیره"; }, 1200); })
    .catch(function (err) { fail(err.status ? err.message : "ارتباط با سرور برقرار نشد"); });
});

/* ---------- مشتریان (فقط خواندنی — از «ورود / ثبت‌نام» سایت) ---------- */
function loadCustomers() {
  api("/api/admin/customers").then(function (rows) {
    el("customersEmpty").hidden = rows.length > 0;
    el("customersBody").innerHTML = rows
      .map(function (c) {
        return (
          "<tr>" +
          "<td><b><bdi>" + esc(c.username) + "</bdi></b></td>" +
          "<td>" + esc(c.name) + "</td>" +
          "<td>" + faDigits(esc(c.phone)) + "</td>" +
          "<td>" + esc(c.email || "—") + "</td>" +
          "<td>" + faDigits(esc(c.created_at || "")) + "</td>" +
          "<td>" + faDigits(c.orders) + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }).catch(function () {});
}
