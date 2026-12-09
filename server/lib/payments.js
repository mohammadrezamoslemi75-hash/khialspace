/* =====================================================================
   فضای خیال — server/lib/payments.js
   تلاش‌های پرداخت (جدول payments): شروع پرداخت، تأیید در برگشت از درگاه،
   پرداخت مجدد و گزارش برای پنل. هر سفارش می‌تواند چند تلاشِ پرداخت داشته باشد
   و هر تلاش authority خودش را دارد.
   ===================================================================== */
"use strict";

var db = require("../db");
var zarinpal = require("./zarinpal");
var users = require("./users");

var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* زمان محلی مثل datetime('now','localtime') در SQLite */
function nowLocal() {
  var d = new Date();
  var p = function (n) { return String(n).padStart(2, "0"); };
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
}

/* پایه‌ی نشانیِ سایت برای نشانیِ برگشت: PUBLIC_URL اگر تنظیم شده، وگرنه از روی خودِ درخواست
   (پشت پروکسی/هاست که نشانی درست دیده نمی‌شود، PUBLIC_URL را تنظیم کنید) */
function baseUrl(req) {
  var u = (process.env.PUBLIC_URL || "").trim();
  return (u ? u.replace(/\/+$/, "") : req.protocol + "://" + req.get("host"));
}

/* این مرورگر/حساب صاحب سفارش است؟ — شرطِ اجازه‌ی پرداخت مجدد:
   یا سفارش با همین حساب ثبت شده، یا همین نشست (کوکی) سفارش را ساخته است.
   کد سفارش به‌تنهایی برای پرداختِ سفارشِ دیگر کافی نیست. */
function owns(req, order) {
  if (!order) return false;
  var u = users.currentUser(req);
  if (u && order.user_id === u.id) return true;
  var list = (req.session && req.session.orders) || [];
  return list.indexOf(order.id) !== -1;
}

/* سفارش تازه در نشست به خاطر سپرده می‌شود (برای پرداخت مجدد همین مرورگر) */
function remember(req, orderId) {
  if (!req.session) return;
  var list = (req.session.orders || []).filter(function (id) { return id !== orderId; });
  list.push(orderId);
  req.session.orders = list.slice(-30);
}

function findByAuthority(authority) {
  return db
    .prepare("SELECT p.*, o.code AS order_code, o.status AS order_status FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.authority = ?")
    .get(authority);
}

function forOrder(orderId) {
  return db.prepare("SELECT status, ref_id, card_pan, amount, gateway, created_at, paid_at FROM payments WHERE order_id = ? ORDER BY id").all(orderId);
}

/* شروع یک پرداخت تازه برای سفارشِ «در انتظار پرداخت»: از درگاه authority می‌گیرد
   و یک ردیف در payments می‌سازد. مبلغ فقط از total ذخیره‌شده‌ی سفارش (محاسبه‌ی سروری). */
function begin(req, order) {
  return zarinpal
    .startPay({
      amount: order.total,
      description: "سفارش فروشگاه فضای خیال " + order.code,
      callbackUrl: baseUrl(req) + "/api/payment/callback",
      mobile: order.phone,
      email: EMAIL_RE.test(order.email || "") ? order.email : "",
      orderId: order.code,
    })
    .then(function (pay) {
      db.tx(function () {
        db
          .prepare("INSERT INTO payments (order_id, authority, amount, status, gateway) VALUES (?, ?, ?, 'started', ?)")
          .run(order.id, pay.authority, order.total, zarinpal.name());
        /* آخرین authority روی خودِ سفارش هم می‌ماند (نمای سریع) */
        db.prepare("UPDATE orders SET authority = ?, gateway = ? WHERE id = ?").run(pay.authority, zarinpal.name(), order.id);
      });
      return pay;
    });
}

/* تأیید نهایی یک تلاشِ پرداخت — وریفای اجباری است و مبلغ از روی همین ردیف خوانده
   می‌شود، نه از نشانی یا ورودی مشتری. خروجی: {ok, code?, refId?, duplicate?}
   اگر سفارش در همین لحظه «در انتظار پرداخت» باشد پرداخت‌شده می‌شود؛ اگر قبلاً
   پرداخت یا لغو شده بود، این پول باید برگشت داده شود و ردیف duplicate می‌شود. */
function confirm(pay) {
  if (pay.status === "paid" || pay.status === "duplicate") return Promise.resolve({ ok: true, refId: pay.ref_id || "", duplicate: pay.status === "duplicate" });
  return zarinpal
    .verifyPay({ amount: pay.amount, authority: pay.authority })
    .then(function (v) {
      if (!v.ok) {
        db.prepare("UPDATE payments SET status = 'failed' WHERE id = ? AND status = 'started'").run(pay.id);
        return { ok: false, code: v.code };
      }
      var ref = v.refId || pay.ref_id || "";
      var t = nowLocal();
      var applied;
      db.tx(function () {
        applied = db.prepare("UPDATE orders SET status = 'paid', payment_ref = ?, paid_at = ? WHERE id = ? AND status = 'pending'").run(ref, t, pay.order_id).changes === 1;
        db.prepare("UPDATE payments SET status = ?, ref_id = ?, card_pan = ?, paid_at = ? WHERE id = ?")
          .run(applied ? "paid" : "duplicate", ref, v.cardPan || pay.card_pan || "", t, pay.id);
      });
      return { ok: true, refId: ref, duplicate: !applied };
    });
}

/* پرداخت‌های موفقی که به سایت برنگشته‌اند (مشتری پرداخته ولی برگشت/وریفای انجام
   نشده): فهرست از درگاه گرفته می‌شود و تلاش‌های «شروع‌شده‌ی» ما که در آن هستند
   تأیید می‌شوند. خروجی: {checked, applied:[{code, ok, mismatch?}]} */
function syncUnverified() {
  return zarinpal.unverified().then(function (list) {
    var applied = [];
    var chain = Promise.resolve();
    list.forEach(function (a) {
      var pay = a.authority ? findByAuthority(a.authority) : null;
      if (!pay || pay.status !== "started") return;
      if (a.amount !== pay.amount) {
        applied.push({ code: pay.order_code, ok: false, mismatch: true });
        return;
      }
      chain = chain
        .then(function () { return confirm(pay); })
        .then(function (r) { applied.push({ code: pay.order_code, ok: !!r.ok, duplicate: !!r.duplicate }); })
        .catch(function (e) {
          console.error("sync verify error for " + pay.order_code + ":", (e && e.detail) || e);
          applied.push({ code: pay.order_code, ok: false });
        });
    });
    return chain.then(function () { return { checked: list.length, applied: applied }; });
  });
}

module.exports = {
  nowLocal: nowLocal,
  baseUrl: baseUrl,
  owns: owns,
  remember: remember,
  findByAuthority: findByAuthority,
  forOrder: forOrder,
  begin: begin,
  confirm: confirm,
  syncUnverified: syncUnverified,
};
