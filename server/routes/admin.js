/* =====================================================================
   فضای خیال — server/routes/admin.js
   API پنل مدیریت — همه با سشن لاگین محافظت می‌شوند.
   سفارش‌ها، محصولات (ساخت/ویرایش/رنگ‌بندی/آبارِ عکس)، مشتریان، آمار.
   ===================================================================== */
"use strict";

var express = require("express");
var bcrypt = require("bcryptjs");
var crypto = require("crypto");
var { z } = require("zod");
var db = require("../db");
var norm = require("../lib/normalize");
var payments = require("../lib/payments");
var zarinpal = require("../lib/zarinpal");
var uploads = require("../lib/uploads");

var ADMIN_USER = norm.normalizeCreds(process.env.ADMIN_USER || "admin");
var ADMIN_PASS_HASH = process.env.ADMIN_PASS_HASH || "";
/* مقایسه با هش ساختگی وقتی نام کاربری غلط است، تا زمان پاسخ فرق نکند */
var DUMMY_HASH = bcrypt.hashSync("not-the-password", 10);

var router = express.Router();

function requireLogin(req, res, next) {
  if (req.session && req.session.admin) return next();
  res.status(401).json({ error: "unauthorized" });
}
function badRequest(res, message) {
  res.status(400).json({ error: "bad-data", message: message });
}
function firstIssue(parsed) {
  return parsed.error.issues && parsed.error.issues[0] ? parsed.error.issues[0].message : "داده نامعتبر";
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
/* آدرسِ ارسال به شکل ساخت‌یافته هم می‌آید؛ سفارش‌های قدیمی (پیش از این ستون‌ها) خانه‌های خالی دارند */
function orderJson(o, itemsFor) {
  return {
    id: o.id,
    code: o.code,
    name: o.customer_name,
    phone: o.phone,
    address: o.address,
    province: o.province || "",
    city: o.city || "",
    postalCode: o.postal_code || "",
    email: o.email,
    username: o.username || "",
    userId: o.user_id || null,
    total: o.total,
    status: o.status,
    paymentRef: o.payment_ref,
    paidAt: o.paid_at,
    createdAt: o.created_at,
    /* تلاش‌های پرداخت آنلاین این سفارش (بدون authority) */
    payments: payments.forOrder(o.id),
    items: itemsFor.all(o.id),
  };
}
var ORDER_SELECT =
  "SELECT o.*, (SELECT username FROM users WHERE id = o.user_id) AS username FROM orders o";

router.get("/orders", requireLogin, function (req, res) {
  var status = String(req.query.status || "").trim();
  /* جستجو با ارقام فارسی هم تلفنِ ذخیره‌شده را پیدا کند */
  var q = norm.latinDigits(String(req.query.q || "")).trim().slice(0, 80);
  var sql = ORDER_SELECT;
  var where = [];
  var params = [];
  if (["pending", "paid", "shipped", "cancelled"].indexOf(status) >= 0) {
    where.push("status = ?");
    params.push(status);
  }
  if (q) {
    where.push("(code LIKE ? OR customer_name LIKE ? OR phone LIKE ? OR city LIKE ?)");
    params.push("%" + q + "%", "%" + q + "%", "%" + q + "%", "%" + q + "%");
  }
  if (where.length) sql += " WHERE " + where.join(" AND ");
  sql += " ORDER BY o.id DESC LIMIT 300";
  var stmt = db.prepare(sql);
  var rows = params.length ? stmt.all.apply(stmt, params) : stmt.all();

  var itemsFor = db.prepare("SELECT product_id, variant_key, qty, unit_price, name_snapshot FROM order_items WHERE order_id = ?");
  res.set("Cache-Control", "no-store");
  res.json(rows.map(function (o) { return orderJson(o, itemsFor); }));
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

/* =====================================================================
   محصولات
   ===================================================================== */
/* نشانی عکس: یا یکی از عکس‌های ثابت سایت (assets/img/…) یا عکسی که از پنل
   آبار شده (/uploads/…). مسیرِ دیگر (مثلاً نشانی بیرونی یا SVG) پذیرفته نمی‌شود */
var IMAGE_RE = /^(assets\/img\/[A-Za-z0-9._-]{1,80}\.(jpe?g|png|webp|avif|gif)|\/uploads\/[a-z0-9]{8,24}\.(jpg|png|webp))$/;
function imageField(required) {
  var s = z
    .string()
    .trim()
    .max(300)
    .default("")
    .refine(function (v) { return v === "" || IMAGE_RE.test(v); }, "نشانی عکس معتبر نیست");
  return required ? s.refine(function (v) { return v !== ""; }, "عکس محصول را انتخاب کنید") : s;
}
/* مشخصات = فهرست [عنوان، متن]؛ سطرِ کاملاً خالی ذخیره نمی‌شود */
var specsField = z
  .array(
    z.tuple([z.string().trim().max(60, "عنوان مشخصه بلند است"), z.string().trim().max(400, "متن مشخصه بلند است")])
  )
  .max(30, "مشخصات بیش از حد زیاد است")
  .default([])
  .transform(function (rows) {
    return rows.filter(function (r) { return r[0] !== "" || r[1] !== ""; });
  });

var variantSchema = z.object({
  /* رنگ‌بندیِ موجود با id شناخته می‌شود؛ بدون id = تازه. key هرگز از کلاینت گرفته نمی‌شود */
  id: z.string().trim().max(60).optional(),
  fa: z.string().trim().min(1, "نام فارسی رنگ‌بندی را بنویسید").max(40, "نام رنگ‌بندی بلند است"),
  en: z.string().trim().max(40, "نام انگلیسی رنگ‌بندی بلند است").optional().default(""),
  swatch: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "رنگ نمونه معتبر نیست"),
  /* خالی یعنی عکس اصلیِ محصول */
  image: imageField(false),
});

var productSchema = z.object({
  name: z.string().trim().min(2, "نام محصول را بنویسید").max(80, "نام محصول بلند است"),
  nameEn: z.string().trim().max(80, "نام انگلیسی بلند است").optional().default(""),
  type: z.string().trim().max(40, "نوع بلند است").optional().default(""),
  typeEn: z.string().trim().max(40, "نوع انگلیسی بلند است").optional().default(""),
  tagline: z.string().trim().max(200, "توضیح کوتاه بلند است (حداکثر ۲۰۰ نویسه)").optional().default(""),
  taglineEn: z.string().trim().max(200, "توضیح انگلیسی بلند است (حداکثر ۲۰۰ نویسه)").optional().default(""),
  /* قیمت صفر یعنی سفارش رایگان — قبول نمی‌شود */
  price: z.number().int().min(1, "قیمت باید بزرگ‌تر از صفر باشد").max(1000000000, "قیمت بیش از حد بزرگ است"),
  stock: z.number().int().min(0).max(100000).optional().default(10),
  active: z.number().int().min(0).max(1).optional(),
  image: imageField(true),
  grid: imageField(false),
  specs: specsField,
  enSpecs: specsField,
  variants: z.array(variantSchema).max(12, "رنگ‌بندی بیش از حد زیاد است").optional().default([]),
});

/* شناسه از روی متن انگلیسی: فقط حروف کوچک، عدد و خط‌تیره */
function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}
/* یکتا در میان taken(key) */
function uniqueSlug(base, taken) {
  var b = base || "v";
  if (!taken(b)) return b;
  for (var n = 2; n < 100; n++) {
    var c = b.slice(0, 37) + "-" + n;
    if (!taken(c)) return c;
  }
  return b.slice(0, 33) + "-" + crypto.randomBytes(2).toString("hex");
}

function productJson(p, variantsFor) {
  var out = {
    id: p.id,
    name: p.name,
    nameEn: p.name_en || "",
    type: p.type || "",
    typeEn: p.type_en || "",
    tagline: p.tagline || "",
    taglineEn: p.tagline_en || "",
    price: p.price,
    stock: p.stock,
    active: !!p.active,
    image: p.image || "",
    grid: p.grid || "",
    specs: JSON.parse(p.specs_json || "[]"),
    enSpecs: JSON.parse(p.en_specs_json || "[]"),
    variants: variantsFor.all(p.id).map(function (v) {
      return { id: v.id, key: v.key, fa: v.fa || "", en: v.en || "", swatch: v.swatch || "", image: v.image || "" };
    }),
  };
  if (p.ordered != null) out.ordered = p.ordered;
  return out;
}

router.get("/products", requireLogin, function (req, res) {
  res.set("Cache-Control", "no-store");
  var variantsFor = db.prepare("SELECT * FROM variants WHERE product_id = ? ORDER BY rowid");
  res.json(
    db
      .prepare("SELECT p.*, (SELECT COUNT(DISTINCT order_id) FROM order_items i WHERE i.product_id = p.id) AS ordered FROM products p ORDER BY p.rowid")
      .all()
      .map(function (p) { return productJson(p, variantsFor); })
  );
});

/* درج یا به‌روزرسانیِ کامل محصول + همگام‌سازی رنگ‌بندی‌ها. داخل یک تراکنش صدا
   می‌شود. wall/soft (نمایش روی دیوار و برشِ عکس) در ویرایش دست نمی‌خورند و برای
   محصول تازه روشن‌اند. key رنگ‌بندیِ موجود هرگز عوض نمی‌شود — سبد و سفارش‌ها
   با همان key به آن وصل‌اند؛ نامِ رنگ‌بندیِ حذف‌شده در سفارش‌های قبلی ذخیره است. */
function writeProduct(id, d) {
  db.prepare(
    "INSERT INTO products (id, name, name_en, type, type_en, tagline, tagline_en, price, specs_json, en_specs_json, image, grid, wall, soft, active, stock) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?) " +
      "ON CONFLICT(id) DO UPDATE SET " +
      "name = excluded.name, name_en = excluded.name_en, type = excluded.type, type_en = excluded.type_en, " +
      "tagline = excluded.tagline, tagline_en = excluded.tagline_en, price = excluded.price, specs_json = excluded.specs_json, " +
      "en_specs_json = excluded.en_specs_json, image = excluded.image, grid = excluded.grid, " +
      "active = excluded.active, stock = excluded.stock"
  ).run(
    id, d.name, d.nameEn, d.type, d.typeEn, d.tagline, d.taglineEn, d.price,
    JSON.stringify(d.specs), JSON.stringify(d.enSpecs), d.image, d.grid, d.active ? 1 : 0, d.stock
  );

  var old = db.prepare("SELECT * FROM variants WHERE product_id = ?").all(id);
  var byOld = {};
  old.forEach(function (v) { byOld[v.id] = v; });
  var kept = {}, keys = {};
  d.variants.forEach(function (v) {
    var cur = v.id ? byOld[v.id] : null;
    if (cur) { kept[cur.id] = cur; keys[cur.key] = 1; }
  });
  old.forEach(function (v) {
    if (!kept[v.id]) db.prepare("DELETE FROM variants WHERE id = ?").run(v.id);
  });
  var upd = db.prepare("UPDATE variants SET fa = ?, en = ?, swatch = ?, image = ? WHERE id = ?");
  var ins = db.prepare("INSERT INTO variants (id, product_id, key, fa, en, swatch, image) VALUES (?, ?, ?, ?, ?, ?, ?)");
  d.variants.forEach(function (v) {
    var img = v.image || d.image; /* بدون عکسِ خودش، عکس اصلی محصول نشان داده می‌شود */
    var cur = v.id ? byOld[v.id] : null;
    if (cur) {
      if (v.fa !== cur.fa || v.en !== (cur.en || "") || v.swatch !== (cur.swatch || "") || img !== (cur.image || "")) {
        upd.run(v.fa, v.en, v.swatch, img, cur.id);
      }
      return;
    }
    var key = uniqueSlug(slugify(v.en) || slugify(v.fa), function (k) { return !!keys[k]; });
    keys[key] = 1;
    var vid = id + ":" + key;
    if (db.prepare("SELECT 1 AS x FROM variants WHERE id = ?").get(vid)) vid = vid.slice(0, 50) + "-" + crypto.randomBytes(3).toString("hex");
    ins.run(vid, id, key, v.fa, v.en, v.swatch, img);
  });
}

router.post("/products", requireLogin, function (req, res) {
  var parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, firstIssue(parsed));
  var d = parsed.data;
  /* شناسه از نام انگلیسی ساخته می‌شود و بعد از این هرگز عوض نمی‌شود */
  var id = uniqueSlug(slugify(d.nameEn) || "p-" + crypto.randomBytes(3).toString("hex"), function (x) {
    return !!db.prepare("SELECT 1 AS x FROM products WHERE id = ?").get(x);
  });
  d.active = d.active == null ? 1 : d.active;
  try {
    db.tx(function () { writeProduct(id, d); });
  } catch (e) {
    console.error("product create failed:", e && e.message);
    return res.status(500).json({ error: "server-error", message: "ذخیره انجام نشد — دوباره تلاش کنید" });
  }
  res.json({ ok: true, id: id });
});

router.put("/products/:id", requireLogin, function (req, res) {
  var id = String(req.params.id || "").slice(0, 40);
  var row = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  if (!row) return res.status(404).json({ error: "not-found", message: "محصول پیدا نشد" });
  var parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, firstIssue(parsed));
  var d = parsed.data;
  /* اگر «فعال» نفرستاده شده، وضعیت فعلی می‌ماند */
  if (d.active == null) d.active = row.active ? 1 : 0;
  /* یک رنگ‌بندیِ موجود فقط وقتی به این محصول تعلق دارد که ردیفش زیر همین محصول باشد */
  var mine = db.prepare("SELECT 1 AS x FROM variants WHERE id = ? AND product_id = ?");
  d.variants.forEach(function (v) {
    if (v.id && v.id !== id && !mine.get(v.id, id)) v.id = "";
  });
  try {
    db.tx(function () { writeProduct(id, d); });
  } catch (e) {
    console.error("product update failed:", e && e.message);
    return res.status(500).json({ error: "server-error", message: "ذخیره انجام نشد — دوباره تلاش کنید" });
  }
  res.json({ ok: true });
});

router.delete("/products/:id", requireLogin, function (req, res) {
  var id = String(req.params.id || "").slice(0, 40);
  if (!db.prepare("SELECT 1 AS x FROM products WHERE id = ?").get(id)) {
    return res.status(404).json({ error: "not-found", message: "محصول پیدا نشد" });
  }
  /* محصولی که در سفارش ثبت‌شده استفاده شده حذف نمی‌شود: نام اقلامِ تاریخچه باید
     معنا داشته باشد. به‌جای حذف، غیرفعالش می‌کنند */
  var used = db.prepare("SELECT COUNT(DISTINCT order_id) c FROM order_items WHERE product_id = ?").get(id).c;
  if (used) {
    return res.status(409).json({
      error: "in-use",
      message: "این محصول در " + used + " سفارش ثبت‌شده استفاده شده و حذف نمی‌شود؛ به‌جای حذف، تیک «فعال» را بردارید تا از سایت برداشته شود",
    });
  }
  try {
    db.tx(function () {
      db.prepare("DELETE FROM variants WHERE product_id = ?").run(id);
      db.prepare("DELETE FROM products WHERE id = ?").run(id);
    });
  } catch (e) {
    console.error("product delete failed:", e && e.message);
    return res.status(500).json({ error: "server-error", message: "حذف انجام نشد — دوباره تلاش کنید" });
  }
  res.json({ ok: true });
});

/* ویرایش درجای قیمت/موجودی/فعال (فهرست محصولات) */
/* قیمت باید بزرگ‌تر از صفر باشد — قیمت صفر یعنی سفارش رایگان */
var productPatchSchema = z.object({
  price: z.number().int().min(1, "قیمت باید بزرگ‌تر از صفر باشد").max(1000000000, "قیمت بیش از حد بزرگ است").optional(),
  stock: z.number().int().min(0).max(100000).optional(),
  active: z.number().int().min(0).max(1).optional(),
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

/* ---------- آبارِ عکس (پنل) ----------
   بدنه JSON: { data: "data:image/jpeg;base64,…" } — مرورگر عکس را پیش از فرستادن
   کوچک می‌کند؛ نوع واقعی فایل در uploads.save از روی بایت‌ها سنجیده می‌شود */
router.post("/upload", requireLogin, function (req, res) {
  var m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(String((req.body && req.body.data) || ""));
  if (!m) return badRequest(res, "فقط عکس JPEG، PNG یا WebP قبول است");
  var r = uploads.save(Buffer.from(m[2], "base64"));
  if (r.err) return badRequest(res, r.err);
  res.json({ ok: true, url: r.url });
});

/* ---------- مشتریان (حساب‌های «ورود / ثبت‌نام» سایت — فقط خواندنی) ---------- */
router.get("/customers", requireLogin, function (req, res) {
  var q = norm.latinDigits(String(req.query.q || "")).trim().slice(0, 80);
  var sql =
    "SELECT u.id, u.username, u.name, u.phone, u.email, u.province, u.city, u.postal_code, u.address, u.created_at, " +
    "(SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders, " +
    "(SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.user_id = u.id AND o.status IN ('paid','shipped')) AS spent " +
    "FROM users u";
  var params = [];
  if (q) {
    sql += " WHERE (u.username LIKE ? OR u.name LIKE ? OR u.phone LIKE ?)";
    params.push("%" + q + "%", "%" + q + "%", "%" + q + "%");
  }
  sql += " ORDER BY u.id DESC LIMIT 500";
  var stmt = db.prepare(sql);
  res.set("Cache-Control", "no-store");
  res.json(
    stmt.all.apply(stmt, params).map(function (c) {
      return {
        id: c.id, username: c.username, name: c.name, phone: c.phone, email: c.email || "",
        province: c.province || "", city: c.city || "", postalCode: c.postal_code || "", address: c.address || "",
        createdAt: c.created_at, orders: c.orders, spent: c.spent,
      };
    })
  );
});

/* یک مشتری + همه‌ی سفارش‌هایش (با اقلام و پرداخت‌ها — همان شکل فهرست سفارش‌ها) */
router.get("/customers/:id", requireLogin, function (req, res) {
  var c = db
    .prepare("SELECT id, username, name, phone, email, province, city, postal_code, address, created_at FROM users WHERE id = ?")
    .get(Number(req.params.id) || 0);
  if (!c) return res.status(404).json({ error: "not-found", message: "مشتری پیدا نشد" });
  var rows = db.prepare(ORDER_SELECT + " WHERE o.user_id = ? ORDER BY o.id DESC LIMIT 200").all(c.id);
  var itemsFor = db.prepare("SELECT product_id, variant_key, qty, unit_price, name_snapshot FROM order_items WHERE order_id = ?");
  res.set("Cache-Control", "no-store");
  res.json({
    customer: {
      id: c.id, username: c.username, name: c.name, phone: c.phone, email: c.email || "",
      province: c.province || "", city: c.city || "", postalCode: c.postal_code || "", address: c.address || "",
      createdAt: c.created_at,
    },
    orders: rows.map(function (o) { return orderJson(o, itemsFor); }),
  });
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
