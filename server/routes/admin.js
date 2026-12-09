/* =====================================================================
   فضای خیال — server/routes/admin.js
   API پنل ادمین — همه با سشن لاگین محافظت می‌شوند.
   ===================================================================== */
"use strict";

var express = require("express");
var bcrypt = require("bcryptjs");
var { z } = require("zod");
var db = require("../db");
var norm = require("../lib/normalize");
var payments = require("../lib/payments");
var zarinpal = require("../lib/zarinpal");

var ADMIN_USER = norm.normalizeCreds(process.env.ADMIN_USER || "admin");
var ADMIN_PASS_HASH = process.env.ADMIN_PASS_HASH || "";
/* مقایسه با هش ساختگی وقتی نام کاربری غلط است، تا زمان پاسخ فرق نکند */
var DUMMY_HASH = bcrypt.hashSync("not-the-password", 10);

var router = express.Router();

function requireLogin(req, res, next) {
  if (req.session && req.session.admin) return next();
  res.status(401).json({ error: "unauthorized" });
}

/* ---------- لاگین/خروج ---------- */
router.post("/login", function (req, res) {
  var user = norm.normalizeCreds((req.body && req.body.user) || "");
  var pass = norm.normalizeCreds((req.body && req.body.pass) || "");
  var passOk = bcrypt.compareSync(pass, ADMIN_PASS_HASH || DUMMY_HASH);
  if (!ADMIN_PASS_HASH || user !== ADMIN_USER || !passOk) {
    return res.status(401).json({ error: "wrong-credentials" });
  }
  /* سشن تازه بعد از ورود (شناسه‌ی قبلی اعتبار ندارد) */
  req.session.regenerate(function (err) {
    if (err) return res.status(500).json({ error: "server-error" });
    req.session.admin = user;
    res.json({ ok: true });
  });
});

router.post("/logout", function (req, res) {
  req.session.destroy(function () {
    res.clearCookie("khial.sid");
    res.json({ ok: true });
  });
});

/* ---------- سفارش‌ها ---------- */
router.get("/orders", requireLogin, function (req, res) {
  var status = String(req.query.status || "").trim();
  /* جستجو با ارقام فارسی هم تلفنِ ذخیره‌شده را پیدا کند */
  var q = norm.latinDigits(String(req.query.q || "")).trim().slice(0, 80);
  /* username = حسابِ صاحب سفارش (اگر وارد حساب بوده)؛ سفارش مهمان ندارد */
  var sql = "SELECT o.*, (SELECT username FROM users WHERE id = o.user_id) AS username FROM orders o";
  var where = [];
  var params = [];
  if (["pending", "paid", "shipped", "cancelled"].indexOf(status) >= 0) {
    where.push("status = ?");
    params.push(status);
  }
  if (q) {
    where.push("(code LIKE ? OR customer_name LIKE ? OR phone LIKE ?)");
    params.push("%" + q + "%", "%" + q + "%", "%" + q + "%");
  }
  if (where.length) sql += " WHERE " + where.join(" AND ");
  sql += " ORDER BY o.id DESC LIMIT 300";
  var stmt = db.prepare(sql);
  var rows = params.length ? stmt.all.apply(stmt, params) : stmt.all();

  var itemsFor = db.prepare(
    "SELECT product_id, variant_key, qty, unit_price, name_snapshot FROM order_items WHERE order_id = ?"
  );
  res.set("Cache-Control", "no-store");
  res.json(
    rows.map(function (o) {
      return {
        id: o.id,
        code: o.code,
        name: o.customer_name,
        phone: o.phone,
        address: o.address,
        email: o.email,
        username: o.username || "",
        total: o.total,
        status: o.status,
        paymentRef: o.payment_ref,
        paidAt: o.paid_at,
        createdAt: o.created_at,
        /* تلاش‌های پرداخت آنلاین این سفارش (بدون authority) */
        payments: payments.forOrder(o.id),
        items: itemsFor.all(o.id),
      };
    })
  );
});

var statusSchema = z.object({ status: z.enum(["pending", "paid", "shipped", "cancelled"]) });
router.patch("/orders/:id", requireLogin, function (req, res) {
  var parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "bad-status" });
  var id = Number(req.params.id) || 0;
  if (!db.prepare("SELECT 1 AS x FROM orders WHERE id = ?").get(id)) return res.status(404).json({ error: "not-found" });
  var st = parsed.data.status;
  db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(st, id);
  /* «پرداخت‌شده» با دست ادمین (بیرون از درگاه): رسید و زمان ثبت می‌شود تا درآمد
     و گزارش‌ها آن را مثل پرداخت آنلاین ببینند */
  if (st === "paid") {
    db.prepare(
      "UPDATE orders SET payment_ref = CASE WHEN COALESCE(payment_ref,'') = '' THEN 'manual' ELSE payment_ref END, paid_at = COALESCE(paid_at, ?) WHERE id = ?"
    ).run(payments.nowLocal(), id);
  }
  res.json({ ok: true });
});

/* لینک پرداخت برای سفارشِ در انتظار (برای فرستادن به مشتری): یک تلاشِ پرداختِ
   تازه از درگاه می‌سازد و نشانی صفحه‌ی پرداخت را برمی‌گرداند */
router.post("/orders/:id/pay-link", requireLogin, function (req, res) {
  var order = db.prepare("SELECT * FROM orders WHERE id = ?").get(Number(req.params.id) || 0);
  if (!order) return res.status(404).json({ error: "not-found", message: "سفارش پیدا نشد" });
  if (order.status !== "pending") return res.status(409).json({ error: "not-payable", message: "این سفارش در انتظار پرداخت نیست" });
  if (!zarinpal.enabled()) return res.status(409).json({ error: "gateway-disabled", message: "پرداخت آنلاین فعال نیست (ZARINPAL_MERCHANT خالی است)" });
  payments
    .begin(req, order)
    .then(function (pay) {
      res.json({ ok: true, payUrl: pay.payUrl, sandbox: zarinpal.sandbox() });
    })
    .catch(function (e) {
      console.error("pay-link failed for " + order.code + ":", (e && (e.code + " " + e.detail)) || e);
      res.status(502).json({ error: "gateway-unavailable", message: "درگاه پرداخت جواب نداد" });
    });
});

/* بررسی پرداخت‌های تأییدنشده: پرداخت‌هایی که مشتری در درگاه انجام داده ولی برگشت
   به سایت نرسیده است، از فهرست درگاه پیدا و وریفای می‌شوند */
router.post("/payments/sync", requireLogin, function (req, res) {
  if (!zarinpal.enabled()) return res.status(409).json({ error: "gateway-disabled", message: "پرداخت آنلاین فعال نیست" });
  payments
    .syncUnverified()
    .then(function (r) {
      res.json({ ok: true, checked: r.checked, applied: r.applied });
    })
    .catch(function (e) {
      console.error("payments sync failed:", (e && (e.code + " " + e.detail)) || e);
      res.status(502).json({ error: "gateway-unavailable", message: "درگاه پرداخت جواب نداد" });
    });
});

/* ---------- محصولات ---------- */
/* قیمت باید بزرگ‌تر از صفر باشد — قیمت صفر یعنی سفارش رایگان */
var productPatchSchema = z.object({
  price: z.number().int().min(1, "قیمت باید بزرگ‌تر از صفر باشد").max(1000000000, "قیمت بیش از حد بزرگ است").optional(),
  stock: z.number().int().min(0).max(100000).optional(),
  active: z.number().int().min(0).max(1).optional(),
});

router.get("/products", requireLogin, function (req, res) {
  res.set("Cache-Control", "no-store");
  res.json(db.prepare("SELECT id, name, name_en, price, stock, active FROM products ORDER BY rowid").all());
});

router.patch("/products/:id", requireLogin, function (req, res) {
  var parsed = productPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "bad-data", message: parsed.error.issues[0] ? parsed.error.issues[0].message : "داده نامعتبر" });
  }
  var id = String(req.params.id);
  var p = db.prepare("SELECT id FROM products WHERE id = ?").get(id);
  if (!p) return res.status(404).json({ error: "not-found" });
  if (typeof parsed.data.price === "number") db.prepare("UPDATE products SET price = ? WHERE id = ?").run(parsed.data.price, id);
  if (typeof parsed.data.stock === "number") db.prepare("UPDATE products SET stock = ? WHERE id = ?").run(parsed.data.stock, id);
  if (typeof parsed.data.active === "number") db.prepare("UPDATE products SET active = ? WHERE id = ?").run(parsed.data.active, id);
  res.json({ ok: true });
});

/* ---------- مشتریان (فقط خواندنی) ---------- */
router.get("/customers", requireLogin, function (req, res) {
  res.set("Cache-Control", "no-store");
  res.json(
    db
      .prepare(
        "SELECT u.id, u.username, u.name, u.phone, u.email, u.created_at, " +
          "(SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders " +
          "FROM users u ORDER BY u.id DESC LIMIT 500"
      )
      .all()
  );
});

/* آمار کوچک داشبورد */
router.get("/stats", requireLogin, function (req, res) {
  var count = function (sql) {
    return db.prepare(sql).get().c;
  };
  res.set("Cache-Control", "no-store");
  res.json({
    orders: count("SELECT COUNT(*) c FROM orders"),
    pending: count("SELECT COUNT(*) c FROM orders WHERE status = 'pending'"),
    paid: count("SELECT COUNT(*) c FROM orders WHERE status = 'paid'"),
    shipped: count("SELECT COUNT(*) c FROM orders WHERE status = 'shipped'"),
    revenue: db.prepare("SELECT COALESCE(SUM(total),0) c FROM orders WHERE status IN ('paid','shipped')").get().c,
    customers: count("SELECT COUNT(*) c FROM users"),
    /* پنل با این می‌داند لینک پرداخت/بررسی تأییدنشده‌ها معنا دارد یا نه */
    gateway: zarinpal.enabled(),
    sandbox: zarinpal.enabled() && zarinpal.sandbox(),
  });
});

module.exports = router;
