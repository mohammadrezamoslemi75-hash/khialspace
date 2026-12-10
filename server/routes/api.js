/* =====================================================================
   فضای خیال — server/routes/api.js
   API عمومی: محصولات، ثبت سفارش، برگشت درگاه، پیگیری سفارش.
   ===================================================================== */
"use strict";

var express = require("express");
var { z } = require("zod");
var db = require("../db");
var orders = require("../lib/orders");
var zarinpal = require("../lib/zarinpal");
var norm = require("../lib/normalize");
var address = require("../lib/address");
var users = require("../lib/users");

var router = express.Router();
/* برای برگشتِ متد POST از درگاه (بدنه‌ی فرم) */
var urlencoded = express.urlencoded({ extended: false });
var payments = require("../lib/payments");

/* ---------- اعتبارسنجی‌ها (zod) ---------- */
var orderSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(3, "نام کوتاه است").max(80, "نام بلند است"),
    phone: z
      .string()
      .trim()
      .max(30, "شماره تماس نامعتبر")
      .refine(function (v) { return !!norm.normalizePhone(v); }, "شماره موبایل معتبر نیست"),
    address: z.string().trim().min(4, "آدرس کوتاه است").max(500, "آدرس بلند است"),
    email: z
      .string()
      .max(120, "ایمیل بلند است")
      .refine(function (v) { return v.trim() === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()); }, "ایمیل نامعتبر"),
    /* آدرس ارسال دقیق و ساخت‌یافته: استان و شهر اجباری، کد پستی اختیاری (۱۰ رقم) */
    province: address.required.province,
    city: address.required.city,
    postalCode: address.required.postalCode,
  }),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(40),
        variantKey: z.string().max(40).default(""),
        qty: z.number().int().min(1, "تعداد نامعتبر").max(20, "از هر محصول بیش از ۲۰ عدد در یک سفارش نمی‌شود"),
      })
    )
    .min(1, "سبد خالی است")
    .max(50, "تعداد اقلام زیاد است"),
});

/* ---------- محصولات: هم‌شکل KHIAL_PRODUCTS سایت ---------- */
router.get("/products", function (req, res) {
  var rows = db.prepare("SELECT * FROM products WHERE active = 1 ORDER BY rowid").all();
  var variantsFor = db.prepare("SELECT * FROM variants WHERE product_id = ?");
  res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  res.json(
    rows.map(function (p) {
      var vs = variantsFor.all(p.id);
      var out = {
        id: p.id,
        name: p.name,
        type: p.type,
        tagline: p.tagline,
        price: p.price,
        /* موجودی صفر = ناموجود؛ سایت دکمه‌ی افزودن را نشان نمی‌دهد و سرور هم سفارش را رد می‌کند */
        stock: p.stock,
        image: norm.imageUrl(p.image),
        specs: JSON.parse(p.specs_json || "[]"),
        en: {
          name: p.name_en,
          type: p.type_en,
          tagline: p.tagline_en,
          specs: JSON.parse(p.en_specs_json || "[]"),
        },
        wall: !!p.wall,
        soft: !!p.soft,
      };
      if (p.grid) out.grid = norm.imageUrl(p.grid);
      if (vs.length) {
        out.variants = vs.map(function (v) {
          return { key: v.key, fa: v.fa, en: v.en, swatch: v.swatch, image: norm.imageUrl(v.image) };
        });
      }
      return out;
    })
  );
});

/* سلامت — تشخیص «بکند در دسترس است» در کلاینت؛ gateway یعنی پرداخت آنلاین روشن است */
router.get("/health", function (req, res) {
  res.json({ ok: true, gateway: zarinpal.enabled(), sandbox: zarinpal.enabled() && zarinpal.sandbox() });
});

/* ---------- ثبت سفارش ---------- */
router.post("/orders", function (req, res) {
  /* ثبت سفارش فقط با حساب کاربری: مهمان اول باید وارد شود یا ثبت‌نام کند.
     شرط این‌جاست (نه فقط در مرورگر)، پس دور زدنش از سمت سایت ممکن نیست. */
  var account = users.currentUser(req);
  if (!account) {
    return res.status(401).json({ error: "login-required", message: "برای ثبت سفارش، اول وارد حساب کاربری شوید یا ثبت‌نام کنید" });
  }
  var parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "bad-request",
      message: parsed.error.issues && parsed.error.issues[0] ? parsed.error.issues[0].message : "داده نامعتبر",
    });
  }
  var body = parsed.data;

  /* قیمت فقط از دیتابیس؛ کلاینت مبلغ نمی‌فرستد */
  var priced;
  try {
    priced = orders.priceItems(body.items);
  } catch (e) {
    return res.status(e.status || 400).json({ error: "bad-item", message: e.message });
  }
  var total = priced.reduce(function (s, it) { return s + it.unitPrice * it.qty; }, 0);
  if (total <= 0) {
    console.error("order with non-positive total blocked:", JSON.stringify(body.items));
    return res.status(400).json({ error: "bad-price", message: "قیمت محصول در دسترس نیست" });
  }
  /* سقف هر تراکنش در زرین‌پال */
  if (zarinpal.enabled() && total > zarinpal.MAX_TOMAN) {
    return res.status(400).json({
      error: "over-limit",
      message: "مبلغ سفارش از سقف پرداخت آنلاین (۱۰۰ میلیون تومان) بیشتر است؛ برای خرید با ما تماس بگیرید",
    });
  }

  var code = orders.makeOrderCode();
  /* سفارش به حسابِ همین کاربر وصل می‌شود (سفارش‌های من) */

  /* تراکنش اتمیک: سفارش + آیتم‌ها با هم. gateway بعداً و فقط وقتی پر می‌شود
     که پرداخت آنلاین واقعاً شروع شود (payments.begin) */
  var order;
  db.tx(function () {
    var r = db
      .prepare(
        "INSERT INTO orders (code, customer_name, phone, address, email, total, status, user_id, province, city, postal_code) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)"
      )
      .run(
        code,
        body.customer.name,
        norm.normalizePhone(body.customer.phone),
        body.customer.address,
        body.customer.email.trim() || "بدون ایمیل",
        total,
        account.id,
        body.customer.province,
        body.customer.city,
        body.customer.postalCode
      );
    var orderId = Number(r.lastInsertRowid);
    var ins = db.prepare(
      "INSERT INTO order_items (order_id, product_id, variant_key, qty, unit_price, name_snapshot) VALUES (?, ?, ?, ?, ?, ?)"
    );
    priced.forEach(function (it) {
      ins.run(orderId, it.product.id, it.variantKey, it.qty, it.unitPrice, it.name);
    });
    order = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
  });

  /* همین سفارش در نشست می‌ماند تا همین مرورگر بتواند «پرداخت مجدد» بزند */
  payments.remember(req, order.id);

  /* خانه‌های خالیِ مشخصاتِ حساب با داده‌ی همین سفارش پر می‌شود (فقط خالی‌ها) */
  db.prepare(
    "UPDATE users SET email = CASE WHEN email = '' THEN ? ELSE email END, address = CASE WHEN address = '' THEN ? ELSE address END, " +
      "province = CASE WHEN province = '' THEN ? ELSE province END, city = CASE WHEN city = '' THEN ? ELSE city END, " +
      "postal_code = CASE WHEN postal_code = '' THEN ? ELSE postal_code END WHERE id = ?"
  ).run(body.customer.email.trim(), body.customer.address, body.customer.province, body.customer.city, body.customer.postalCode, account.id);

  /* درگاه غیرفعال (حالت تست): سفارش در انتظار پرداخت می‌ماند */
  if (!zarinpal.enabled()) {
    return res.json({ orderCode: code, total: total, payUrl: null, status: "pending" });
  }

  /* درگاه فعال: شروع پرداخت. authority در جدول payments ذخیره می‌شود و برگشت از
     درگاه فقط از روی همان پیدا می‌شود. */
  payments
    .begin(req, order)
    .then(function (pay) {
      res.json({ orderCode: code, total: total, payUrl: pay.payUrl, status: "pending" });
    })
    .catch(function (e) {
      /* درگاه جواب نداد ولی سفارش ثبت است؛ مشتری می‌تواند «پرداخت مجدد» بزند */
      console.error("gateway request failed for " + code + ":", (e && (e.code + " " + e.detail)) || e);
      res.json({ orderCode: code, total: total, payUrl: null, status: "pending", gatewayError: true });
    });
});

/* ---------- پرداخت مجدد ----------
   فقط صاحب سفارش (حساب یا همین نشست) و فقط سفارشِ «در انتظار پرداخت». */
router.post("/orders/:code/pay", function (req, res) {
  var order = db.prepare("SELECT * FROM orders WHERE code = ?").get(String(req.params.code || "").slice(0, 40));
  /* سفارشِ دیگران از «سفارش ناموجود» قابل تشخیص نیست */
  if (!order || !payments.owns(req, order)) return res.status(404).json({ error: "not-found", message: "سفارش پیدا نشد" });
  if (order.status !== "pending") {
    return res.status(409).json({ error: "not-payable", message: "این سفارش در انتظار پرداخت نیست" });
  }
  if (!zarinpal.enabled()) {
    return res.status(503).json({ error: "gateway-disabled", message: "پرداخت آنلاین فعلاً فعال نیست؛ با ما تماس بگیرید" });
  }
  if (order.total > zarinpal.MAX_TOMAN) {
    return res.status(400).json({ error: "over-limit", message: "مبلغ سفارش از سقف پرداخت آنلاین بیشتر است؛ با ما تماس بگیرید" });
  }
  payments
    .begin(req, order)
    .then(function (pay) {
      res.json({ payUrl: pay.payUrl });
    })
    .catch(function (e) {
      console.error("gateway request failed (pay again) for " + order.code + ":", (e && (e.code + " " + e.detail)) || e);
      res.status(502).json({ error: "gateway-unavailable", message: "درگاه پرداخت جواب نداد؛ دقایقی بعد دوباره تلاش کنید" });
    });
});

/* ---------- برگشت از درگاه ----------
   تلاشِ پرداخت فقط از روی Authority — که هنگام شروع در payments ذخیره شده — پیدا
   می‌شود؛ کد سفارش از نشانی خوانده نمی‌شود. با این کار و با وریفای اجباری،
   نمی‌توان با ساختن یک نشانیِ برگشت، سفارشی را بدون پرداخت «پرداخت‌شده» کرد.
   زرین‌پال با QueryString برمی‌گرداند (Authority=…&Status=OK|NOK)؛ متد POST با
   بدنه هم پذیرفته می‌شود تا تغییر رفتار درگاه سفارش را گم نکند. */
router.all("/payment/callback", urlencoded, function (req, res) {
  var src = Object.assign({}, req.query, req.body && typeof req.body === "object" ? req.body : {});
  var authority = String(src.Authority || src.authority || "").trim().slice(0, 80);
  var status = String(src.Status || src.status || "").toUpperCase();
  var back = function (pay, result, ref) {
    return res.redirect("/?pay=" + result + (pay ? "&order=" + encodeURIComponent(pay.order_code) : "") + (ref ? "&ref=" + encodeURIComponent(ref) : ""));
  };

  /* درگاه غیرفعال است: هیچ سفارشی این‌جا پرداخت‌شده نمی‌شود */
  if (!zarinpal.enabled()) return back(null, "failed");

  var pay = authority ? payments.findByAuthority(authority) : null;
  if (pay && (pay.status === "paid" || pay.status === "duplicate")) return back(pay, "ok", pay.ref_id || "");
  if (status !== "OK") {
    /* مشتری لغو کرد یا پرداخت در درگاه ناموفق بود: سفارش در انتظار می‌ماند */
    if (pay) db.prepare("UPDATE payments SET status = 'failed' WHERE id = ? AND status = 'started'").run(pay.id);
    return back(pay, "canceled");
  }
  if (!pay) return back(null, "failed");

  payments
    .confirm(pay)
    .then(function (r) {
      back(pay, r.ok ? "ok" : "failed", r.ok ? r.refId || "" : "");
    })
    .catch(function (e) {
      console.error("gateway verify error for " + pay.order_code + ":", (e && (e.code + " " + e.detail)) || e);
      /* ردیف «شروع‌شده» می‌ماند تا با «بررسی پرداخت‌های تأییدنشده» در پنل دوباره بررسی شود */
      back(pay, "failed");
    });
});

/* ---------- پیگیری سفارش (بدون داده‌ی حساس) ---------- */
router.get("/orders/:code", function (req, res) {
  var order = db.prepare("SELECT * FROM orders WHERE code = ?").get(String(req.params.code || "").slice(0, 40));
  if (!order) return res.status(404).json({ error: "not-found" });
  var items = db
    .prepare("SELECT product_id, variant_key, qty, unit_price, name_snapshot FROM order_items WHERE order_id = ?")
    .all(order.id);
  res.set("Cache-Control", "no-store");
  res.json({
    code: order.code,
    status: order.status,
    total: order.total,
    createdAt: order.created_at,
    items: items.map(function (it) {
      return { name: it.name_snapshot, qty: it.qty, unitPrice: it.unit_price, productId: it.product_id, variantKey: it.variant_key };
    }),
  });
});

module.exports = router;
