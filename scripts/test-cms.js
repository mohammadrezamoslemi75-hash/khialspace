/* =====================================================================
   فضای خیال — scripts/test-cms.js
   آزمون خودکار مسیر مدیریت: مهاجرتِ دیتابیس قدیمی، محصولات (ساخت/ویرایش/
   رنگ‌بندی/حذف)، آبارِ عکس، موجودی و ناموجودی، آدرس سفارش، مشتری‌ها.
   روی دیتابیس و پوشه‌ی آبارِ موقت — هیچ چیزی به دیتابیس یا عکس‌های واقعی نمی‌رسد.
   اجرا: npm run test:cms   (npm test هر دو مجموعه را اجرا می‌کند)
   ===================================================================== */
"use strict";

var path = require("path");
var os = require("os");
var fs = require("fs");
var { spawnSync, spawn } = require("child_process");
var { DatabaseSync } = require("node:sqlite");
var bcrypt = require("bcryptjs");

var ROOT = path.join(__dirname, "..");
var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "khial-cms-"));
var DB = path.join(tmpDir, "old.db");
var UPLOADS = path.join(tmpDir, "uploads");
var PORT = 8094;
var SITE = "http://127.0.0.1:" + PORT;
var ADMIN_USER = "admin", ADMIN_PASS = "test-pass-1404";

var results = [];
function check(name, ok, detail) {
  results.push({ name: name, ok: !!ok });
  console.log((ok ? "PASS  " : "FAIL  ") + name + (ok ? "" : "   → " + JSON.stringify(detail)));
}

function http(url, opts) {
  opts = opts || {};
  return fetch(url.indexOf("http") === 0 ? url : SITE + url, {
    method: opts.method || "GET",
    headers: Object.assign({}, opts.body ? { "Content-Type": "application/json" } : {}, opts.jar && opts.jar.cookie ? { Cookie: opts.jar.cookie } : {}),
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    redirect: "manual",
  }).then(function (res) {
    return res.text().then(function (text) {
      var json = null;
      try { json = JSON.parse(text); } catch (e) {}
      var sc = res.headers.get("set-cookie");
      if (opts.jar && sc) opts.jar.cookie = sc.split(";")[0];
      return { status: res.status, json: json, text: text, type: res.headers.get("content-type"), cache: res.headers.get("cache-control") };
    });
  });
}
var admin = {};
async function adminApi(url, method, body) {
  return http(url, Object.assign({ jar: admin, method: method }, body === undefined ? {} : { body: body }));
}
async function waitUp(base) {
  for (var i = 0; i < 80; i++) {
    try { var r = await http(base, "/api/health"); if (r.status === 200) return; } catch (e) {}
    await new Promise(function (r) { setTimeout(r, 150); });
  }
  throw new Error("server on " + base + " did not come up");
}

/* خریدارِ واردشده (نام و موبایل یکتا) */
var buyerSeq = 0;
async function buyer() {
  buyerSeq += 1;
  var username = "cms_buyer_" + buyerSeq;
  var jar = {};
  var reg = await http("/api/auth/register", { method: "POST", body: { username: username, password: "cms-pass-" + buyerSeq, name: "خریدار مدیریت " + buyerSeq, phone: "091200003" + String(buyerSeq).padStart(2, "0"), email: "" } });
  if (reg.status !== 200) throw new Error("buyer register failed " + reg.status + " " + ((reg.json && reg.json.message) || ""));
  var login = await http("/api/auth/login", { jar: jar, method: "POST", body: { user: username, pass: "cms-pass-" + buyerSeq } });
  if (login.status !== 200) throw new Error("buyer login failed " + login.status);
  return { jar: jar, username: username };
}
var ADDRESS = { province: "فارس", city: "شیراز", postalCode: "7134812345", address: "خیابان زند، کوچه آزمایشی، پلاک ۹، واحد ۲" };
var CUSTOMER = Object.assign({ name: "خریدار آزمایشی مدیریت", phone: "09120000010", email: "" }, ADDRESS);
function placeOrder(jar, customer, items) {
  return http("/api/orders", { method: "POST", jar: jar, body: { customer: customer || CUSTOMER, items: items || [{ productId: "candles", variantKey: "", qty: 1 }] } });
}
function adminProduct(id) {
  return adminApi("/api/admin/products").then(function (r) {
    return (r.json || []).filter(function (p) { return p.id === id; })[0] || null;
  });
}
function publicProduct(id) {
  return http("/api/products").then(function (r) {
    return (r.json || []).filter(function (p) { return p.id === id; })[0] || null;
  });
}
function runSeed() {
  var r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "seed.js")], { env: Object.assign({}, process.env, { DB_PATH: DB }), encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "SEED FAILED: " + r.stderr;
}

/* دیتابیسِ «نسخه‌ی قدیمی»: بدون ستون‌های استان/شهر/کد پستی و با یک محصول،
   یک سفارش و یک حساب — همان شکلی که روی سرور هست */
function makeOldDb() {
  var d = new DatabaseSync(DB);
  d.exec(
    "CREATE TABLE products (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_en TEXT, type TEXT, type_en TEXT, tagline TEXT, tagline_en TEXT, price INTEGER NOT NULL, specs_json TEXT, en_specs_json TEXT, image TEXT, grid TEXT, wall INTEGER DEFAULT 1, soft INTEGER DEFAULT 1, active INTEGER DEFAULT 1, stock INTEGER DEFAULT 10);" +
      "CREATE TABLE variants (id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), key TEXT NOT NULL, fa TEXT, en TEXT, swatch TEXT, image TEXT, UNIQUE(product_id, key));" +
      "CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, customer_name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL, email TEXT NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','shipped','cancelled')), payment_ref TEXT, gateway TEXT, authority TEXT, created_at TEXT DEFAULT (datetime('now','localtime')), user_id INTEGER, paid_at TEXT);" +
      "CREATE TABLE order_items (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id), product_id TEXT NOT NULL, variant_key TEXT DEFAULT '', qty INTEGER NOT NULL, unit_price INTEGER NOT NULL, name_snapshot TEXT);" +
      "CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, pass_hash TEXT NOT NULL, token TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, phone TEXT UNIQUE NOT NULL, email TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')));" +
      "CREATE TABLE payments (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id), authority TEXT UNIQUE NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'started' CHECK(status IN ('started','paid','failed','duplicate')), gateway TEXT NOT NULL DEFAULT 'zarinpal', ref_id TEXT, card_pan TEXT, created_at TEXT DEFAULT (datetime('now','localtime')), paid_at TEXT);"
  );
  d.prepare("INSERT INTO products (id, name, name_en, price, specs_json, image, grid, wall, soft, active, stock) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 1, 4)").run("pencyl", "جاقلمی قدیمی", "OLD", 1234567, "[]", "assets/img/prod-pencyl-gold.jpg", "");
  d.prepare("INSERT INTO variants (id, product_id, key, fa, en, swatch, image) VALUES (?, ?, ?, ?, ?, ?, ?)").run("pencyl:gold", "pencyl", "gold", "طلایی", "Gold", "#b98f4e", "assets/img/prod-pencyl-gold.jpg");
  d.prepare("INSERT INTO users (username, pass_hash, token, name, phone, email, address) VALUES (?, ?, ?, ?, ?, ?, ?)").run("old_user", bcrypt.hashSync("old-pass-1404", 10), "old-token", "مشتری قدیمی", "09120000099", "", "تهران، آدرس قدیمی");
  d.prepare("INSERT INTO orders (code, customer_name, phone, address, email, total, status, user_id) VALUES (?, ?, ?, ?, ?, ?, 'paid', 1)").run("KH-261001-0001", "مشتری قدیمی", "09120000099", "تهران، آدرس قدیمی", "بدون ایمیل", 1234567);
  d.prepare("INSERT INTO order_items (order_id, product_id, variant_key, qty, unit_price, name_snapshot) VALUES (1, 'pencyl', 'gold', 1, 1234567, 'جاقلمی قدیمی طلایی')").run();
  d.close();
}

var server = null;
function startServer() {
  var proc = spawn(process.execPath, [path.join(ROOT, "server", "index.js")], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, DB_PATH: DB, UPLOAD_DIR: UPLOADS, PORT: String(PORT), HOST: "127.0.0.1", ADMIN_USER: ADMIN_USER, ADMIN_PASS_HASH: bcrypt.hashSync(ADMIN_PASS, 10), SESSION_SECRET: "test-secret", ZARINPAL_MERCHANT: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.log = "";
  proc.stdout.on("data", function (d) { proc.log += d; });
  proc.stderr.on("data", function (d) { proc.log += d; });
  return proc;
}

(async function main() {
  /* ---------- 1: دیتابیس قدیمی بدون ستون‌های آدرس بالا می‌آید ---------- */
  makeOldDb();
  server = startServer();
  await waitUp(SITE);
  var cols = new DatabaseSync(DB, { readOnly: true }).prepare("PRAGMA table_info(orders)").all().map(function (c) { return c.name; }).join(",");
  check("مهاجرت: ستون‌های استان/شهر/کد پستی به دیتابیس قدیمی اضافه می‌شود", cols.indexOf("province") > 0 && cols.indexOf("city") > 0 && cols.indexOf("postal_code") > 0, cols);

  var login = await adminApi("/api/admin/login", "POST", { user: ADMIN_USER, pass: ADMIN_PASS });
  if (login.status !== 200) throw new Error("admin login failed " + login.status);
  var oldOrders = await adminApi("/api/admin/orders");
  var oo = (oldOrders.json || []).filter(function (o) { return o.code === "KH-261001-0001"; })[0];
  check("سفارش قدیمی سالم است: آدرس آزاد سرِ جایش، استان/شهر خالی", !!oo && oo.address === "تهران، آدرس قدیمی" && oo.province === "" && oo.city === "" && oo.postalCode === "" && oo.items.length === 1, oo);
  var oldJar = {};
  await http("/api/auth/login", { jar: oldJar, method: "POST", body: { user: "old_user", pass: "old-pass-1404" } });
  var oldMe = await http("/api/auth/me", { jar: oldJar });
  var oldMine = await http("/api/auth/orders", { jar: oldJar });
  check("حساب قدیمی هم بالا می‌آید (مشخصات + سفارش‌های من)", !!oldMe.json.user && oldMe.json.user.province === "" && oldMe.json.user.postalCode === "" && oldMine.json.length === 1, oldMe.json);

  /* ---------- 2: seed فقط محصول نبوده را اضافه می‌کند ---------- */
  var s1 = runSeed();
  var pOld = await adminProduct("pencyl");
  check("seed: محصولِ موجود دست نمی‌خورد (نام، قیمت، موجودی از نسخه‌ی قدیمی مانده)", s1.indexOf("7 محصول جدید") > -1 && s1.indexOf("1 محصولِ موجود دست نخورد") > -1 && pOld.name === "جاقلمی قدیمی" && pOld.price === 1234567 && pOld.stock === 4, { s: s1, p: pOld });
  await adminApi("/api/admin/products/pencyl", "PATCH", { price: 9876543, stock: 2 });
  await adminApi("/api/admin/products/pencyl", "PUT", {
    name: "نامِ ویرایش‌شده در پنل", nameEn: "OLD", type: "جاقلمی", price: 9876543, stock: 2, active: 1,
    image: "assets/img/prod-pencyl-gold.jpg", grid: "", specs: [["متن اثر", "ویرایش پنل"]], enSpecs: [],
    variants: [{ id: "pencyl:gold", fa: "طلایی", en: "Gold", swatch: "#b98f4e" }],
  });
  runSeed();
  var pAfter = await adminProduct("pencyl");
  check("seed دوباره: ویرایش‌های پنل (نام، قیمت، موجودی، مشخصات) پاک نمی‌شود", pAfter.name === "نامِ ویرایش‌شده در پنل" && pAfter.price === 9876543 && pAfter.stock === 2 && pAfter.specs[0][1] === "ویرایش پنل", pAfter);

  /* ---------- 3: آبارِ عکس ---------- */
  var PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  var jpgBytes = fs.readFileSync(path.join(ROOT, "site-v2", "assets", "img", "prod-pen4-gold.jpg"));
  var upNo = await http("/api/admin/upload", { method: "POST", body: { data: "data:image/png;base64," + PNG.toString("base64") } });
  var upPng = await adminApi("/api/admin/upload", "POST", { data: "data:image/png;base64," + PNG.toString("base64") });
  var upJpg = await adminApi("/api/admin/upload", "POST", { data: "data:image/jpeg;base64," + jpgBytes.toString("base64") });
  var upSvg = await adminApi("/api/admin/upload", "POST", { data: "data:image/png;base64," + Buffer.from("<svg onload=alert(1)></svg>").toString("base64") });
  var upFake = await adminApi("/api/admin/upload", "POST", { data: "data:image/jpeg;base64," + Buffer.from("hello, i am not an image").toString("base64") });
  var upText = await adminApi("/api/admin/upload", "POST", { data: "https://evil.example/x.jpg" });
  check("آبارِ عکس فقط با ورود ادمین", upNo.status === 401, upNo.status);
  var pngUrl = upPng.json && upPng.json.url, jpgUrl = upJpg.json && upJpg.json.url;
  check("عکس PNG و JPEG واقعی ذخیره می‌شود و نشانی /uploads/… می‌گیرد", upPng.status === 200 && /^\/uploads\/[a-f0-9]{16}\.png$/.test(pngUrl) && upJpg.status === 200 && /\.jpg$/.test(jpgUrl), [upPng.json, upJpg.status]);
  check("SVG / متنِ دروغگو / نشانیِ بیرونی رد می‌شود", upSvg.status === 400 && upFake.status === 400 && upText.status === 400, [upSvg.json, upFake.json, upText.json]);
  var served = await http(SITE + pngUrl);
  var servedJpg = await http(SITE + jpgUrl);
  check("عکس آبارشده از سایت خوانده می‌شود با نوع درست و کشِ بلندمدت", served.status === 200 && served.type === "image/png" && /max-age=2592000/.test(served.cache || "") && servedJpg.type === "image/jpeg", { s: served.status, t: served.type, c: served.cache });
  var miss = await http(SITE + "/uploads/nope1234567890ab.png");
  check("عکسِ نبوده ۴۰۴ می‌دهد", miss.status === 404, miss.status);
  var big = "data:image/png;base64," + Buffer.alloc(9 * 1024 * 1024, 65).toString("base64");
  var upBig = await adminApi("/api/admin/upload", "POST", { data: big });
  check("بدنه‌ی بالای سقف با ۴۱۳ رد می‌شود (بدون کرش)", upBig.status === 413, upBig.status);

  /* ---------- 4: ساخت محصول با رنگ‌بندی و مشخصات ---------- */
  var createBody = {
    name: "جاقلمی آزمایشی", nameEn: "Test Holder", type: "جاقلمی", typeEn: "Pen Holder",
    tagline: "توضیح آزمایشی", price: 990000, stock: 3, active: 1, image: jpgUrl, grid: pngUrl,
    specs: [["متن اثر", "آزمون"], ["ابعاد", "۱۰ × ۵"], ["", ""]], enSpecs: [["Script", "Test"]],
    variants: [{ fa: "طلایی", en: "Gold", swatch: "#b98f4e" }, { fa: "نقره‌ای", en: "Silver", swatch: "#b9bec4", image: pngUrl }],
  };
  var created = await adminApi("/api/admin/products", "POST", createBody);
  check("ساخت محصول: شناسه از نام انگلیسی ساخته می‌شود", created.status === 200 && created.json.id === "test-holder", created.json);
  var p1 = await adminProduct("test-holder");
  check(
    "محصول تازه با مشخصات و دو رنگ‌بندی ذخیره می‌شود (سطر خالی مشخصات حذف، عکسِ رنگ‌بندیِ بدون عکس = عکس محصول)",
    !!p1 && p1.specs.length === 2 && p1.enSpecs.length === 1 && p1.variants.length === 2 && p1.variants[0].key === "gold" && p1.variants[0].image === jpgUrl && p1.variants[1].key === "silver" && p1.variants[1].image === pngUrl && p1.ordered === 0,
    p1
  );
  var pub1 = await publicProduct("test-holder");
  check("محصول تازه همان لحظه در API عمومی سایت است (عکس آبارشده، قیمت، موجودی)", !!pub1 && pub1.image === jpgUrl && pub1.grid === pngUrl && pub1.price === 990000 && pub1.stock === 3 && pub1.variants.length === 2, pub1);
  var created2 = await adminApi("/api/admin/products", "POST", Object.assign({}, createBody, { name: "دومی با همان نام انگلیسی" }));
  var createdFa = await adminApi("/api/admin/products", "POST", Object.assign({}, createBody, { name: "فقط فارسی", nameEn: "" }));
  check("شناسه‌ی تکراری یکتا می‌شود و نامِ فقط‌فارسی هم شناسه می‌گیرد", created2.json.id === "test-holder-2" && /^p-[a-f0-9]{6}$/.test(createdFa.json.id), [created2.json, createdFa.json]);

  /* سفارشی با رنگ‌بندی «نقره‌ای» — بعداً همین رنگ‌بندی حذف می‌شود */
  var b1 = await buyer();
  var oSilver = await placeOrder(b1.jar, CUSTOMER, [{ productId: "test-holder", variantKey: "silver", qty: 2 }]);
  check("از محصول تازه سفارش ثبت می‌شود (قیمت از دیتابیس)", oSilver.status === 200 && oSilver.json.total === 1980000, oSilver.json);

  /* ---------- 5: ویرایش محصول و رنگ‌بندی‌ها ---------- */
  var upd = await adminApi("/api/admin/products/test-holder", "PUT", {
    name: "جاقلمی آزمایشی ویرایش‌شده", nameEn: "Test Holder", type: "جاقلمی", typeEn: "Pen Holder", tagline: "توضیح ویرایش‌شده", price: 1090000, stock: 0, active: 0,
    image: jpgUrl, grid: "", specs: [["متن اثر", "آزمون"]], enSpecs: [],
    variants: [{ id: p1.variants[0].id, fa: "طلایی براق", en: "Gold", swatch: "#c9a24a" }, { fa: "مشکی", en: "Black", swatch: "#111111" }, { fa: "آبی", en: "Blue", swatch: "#2255aa" }],
  });
  var p2 = await adminProduct("test-holder");
  check(
    "ویرایش: نام/قیمت/توضیح عوض می‌شود؛ key رنگ‌بندیِ موجود ثابت می‌ماند؛ رنگ‌بندی حذف‌شده می‌رود؛ دو رنگ تازه با key خودشان می‌آیند",
    upd.status === 200 && p2.name === "جاقلمی آزمایشی ویرایش‌شده" && p2.price === 1090000 && p2.tagline === "توضیح ویرایش‌شده" && p2.typeEn === "Pen Holder" && p2.active === false && p2.variants.length === 3 && p2.variants[0].key === "gold" && p2.variants[0].fa === "طلایی براق" && p2.variants[1].key === "black" && p2.variants[2].key === "blue",
    p2
  );
  var oRow = (await adminApi("/api/admin/orders?q=KH-")).json.filter(function (o) { return o.code === oSilver.json.orderCode; })[0];
  check("نامِ رنگ‌بندیِ حذف‌شده در سفارشِ قبلی سرِ جایش است (تاریخچه سالم)", !!oRow && oRow.items[0].name_snapshot === "جاقلمی آزمایشی نقره‌ای", oRow && oRow.items);
  var inactive = await http("/api/orders", { method: "POST", jar: b1.jar, body: { customer: CUSTOMER, items: [{ productId: "test-holder", variantKey: "black", qty: 1 }] } });
  check("محصول غیرفعال از API عمومی رفته و سفارشش رد می‌شود", !(await publicProduct("test-holder")) && inactive.status === 400, inactive.json);
  await adminApi("/api/admin/products/test-holder", "PATCH", { active: 1, stock: 5 });
  var goneOrder = await placeOrder(b1.jar, CUSTOMER, [{ productId: "test-holder", variantKey: "silver", qty: 1 }]);
  check("رنگ‌بندیِ حذف‌شده دیگر سفارش نمی‌شود", goneOrder.status === 400 && /رنگ‌بندی/.test(goneOrder.json.message), goneOrder.json);

  /* ---------- 6: موجودی صفر = ناموجود ---------- */
  await adminApi("/api/admin/products/test-holder", "PATCH", { stock: 0 }); /* حالا موجودی دار است؛ فقط صفرش می‌کنیم */
  var pubZero = await publicProduct("test-holder");
  var zeroOrder = await http("/api/orders", { method: "POST", jar: b1.jar, body: { customer: CUSTOMER, items: [{ productId: "test-holder", variantKey: "black", qty: 1 }] } });
  await adminApi("/api/admin/products/test-holder", "PATCH", { stock: 5 });
  var backOrder = await http("/api/orders", { method: "POST", jar: b1.jar, body: { customer: CUSTOMER, items: [{ productId: "test-holder", variantKey: "black", qty: 1 }] } });
  check(
    "موجودی صفر: در API عمومی stock = 0 و سفارش با پیام ناموجودی رد می‌شود؛ با موجودی دوباره سفارش می‌شود",
    pubZero.stock === 0 && zeroOrder.status === 400 && /ناموجود/.test(zeroOrder.json.message) && backOrder.status === 200,
    [pubZero && pubZero.stock, zeroOrder.json, backOrder.status]
  );

  /* ---------- 7: اعتبارسنجی و حذف ---------- */
  var base = { name: "اعتبارسنجی", price: 1000, image: jpgUrl, specs: [], enSpecs: [], variants: [] };
  var v = {
    price0: await adminApi("/api/admin/products", "POST", Object.assign({}, base, { price: 0 })),
    noImg: await adminApi("/api/admin/products", "POST", Object.assign({}, base, { image: "" })),
    extImg: await adminApi("/api/admin/products", "POST", Object.assign({}, base, { image: "https://evil.example/x.jpg" })),
    travImg: await adminApi("/api/admin/products", "POST", Object.assign({}, base, { image: "/uploads/../../etc/passwd.jpg" })),
    svgImg: await adminApi("/api/admin/products", "POST", Object.assign({}, base, { image: "assets/img/x.svg" })),
    noName: await adminApi("/api/admin/products", "POST", Object.assign({}, base, { name: "x" })),
    badSwatch: await adminApi("/api/admin/products", "POST", Object.assign({}, base, { variants: [{ fa: "قرمز", swatch: "red" }] })),
    varNoFa: await adminApi("/api/admin/products", "POST", Object.assign({}, base, { variants: [{ en: "Red", swatch: "#ff0000" }] })),
    put404: await adminApi("/api/admin/products/no-such-product", "PUT", base),
    patch0: await adminApi("/api/admin/products/test-holder", "PATCH", { price: 0 }),
  };
  check(
    "قیمت صفر / بدون عکس / عکس بیرونی یا مسیرِ پیمایش‌دار (..) / SVG / نام کوتاه / رنگ نمونه یا نام رنگ‌بندی نامعتبر رد می‌شود",
    v.price0.status === 400 && v.noImg.status === 400 && v.extImg.status === 400 && v.travImg.status === 400 && v.svgImg.status === 400 && v.noName.status === 400 && v.badSwatch.status === 400 && v.varNoFa.status === 400,
    Object.keys(v).map(function (k) { return k + ":" + v[k].status + " " + ((v[k].json && v[k].json.message) || ""); })
  );
  check("ویرایشِ محصولِ نبوده ۴۰۴ و قیمت صفر در ویرایش درجا رد می‌شود", v.put404.status === 404 && v.patch0.status === 400, [v.put404.status, v.patch0.status]);
  var delUsed = await adminApi("/api/admin/products/test-holder", "DELETE");
  var mkDel = await adminApi("/api/admin/products", "POST", Object.assign({}, base, { name: "قابل حذف", nameEn: "Deletable" }));
  var delOk = await adminApi("/api/admin/products/" + mkDel.json.id, "DELETE");
  check("حذف: محصولِ سفارش‌داشته با ۴۰۹ رد می‌شود؛ محصولِ بدون سفارش حذف می‌شود", delUsed.status === 409 && /«فعال»/.test(delUsed.json.message) && mkDel.status === 200 && delOk.status === 200 && !(await adminProduct(mkDel.json.id)), [delUsed.json, delOk.status]);

  /* ---------- 8: آدرس سفارش و حساب مشتری ---------- */
  var meB = await http("/api/auth/me", { jar: b1.jar });
  check("آدرس سفارش (استان/شهر/کد پستی/آدرس) در حساب مشتری ذخیره می‌شود", meB.json.user.province === "فارس" && meB.json.user.city === "شیراز" && meB.json.user.postalCode === "7134812345" && meB.json.user.address === ADDRESS.address, meB.json.user);
  var prof = await http("/api/auth/me", { method: "PATCH", jar: b1.jar, body: { name: "خریدار مدیریت ویرایش", phone: "09120000301", email: "b@example.com", province: "تهران", city: "شبیه‌شهر", postalCode: "۱۲۳۴۵۶۷۸۹۰", address: "خیابان آزمایشی ۲" } });
  var profBadPv = await http("/api/auth/me", { method: "PATCH", jar: b1.jar, body: { name: "خریدار مدیریت ویرایش", phone: "09120000301", province: "استان ساختگی" } });
  var profBadPc = await http("/api/auth/me", { method: "PATCH", jar: b1.jar, body: { name: "خریدار مدیریت ویرایش", phone: "09120000301", postalCode: "123" } });
  check("ویرایش مشخصات با آدرس ساخت‌یافته ذخیره می‌شود؛ استان یا کد پستی نامعتبر رد می‌شود", prof.status === 200 && prof.json.user.province === "تهران" && prof.json.user.postalCode === "1234567890" && profBadPv.status === 400 && profBadPc.status === 400, [prof.json.user, profBadPv.json, profBadPc.json]);

  /* ---------- 9: مشتری‌ها در پنل ---------- */
  var list = await adminApi("/api/admin/customers");
  var found = await adminApi("/api/admin/customers?q=" + encodeURIComponent(b1.username));
  var byPhone = await adminApi("/api/admin/customers?q=" + encodeURIComponent("۰۹۱۲۰۰۰۰۳۰۱"));
  var row = (list.json || []).filter(function (c) { return c.id === meB.json.user.id; })[0];
  var detail = await adminApi("/api/admin/customers/" + meB.json.user.id);
  check(
    "فهرست مشتری‌ها با آدرس و شمار سفارش؛ جستجو با نام کاربری و با ارقام فارسیِ تلفن",
    !!row && row.province === "تهران" && row.city === "شبیه‌شهر" && row.orders >= 2 && found.json.length === 1 && found.json[0].username === b1.username && byPhone.json.length === 1 && byPhone.json[0].id === row.id,
    { row: row, found: found.json.length, byPhone: byPhone.json.length }
  );
  check(
    "جزئیات مشتری: مشخصات + سفارش‌هایش با اقلام و آدرس",
    detail.status === 200 && detail.json.customer.username === b1.username && detail.json.orders.length >= 2 && detail.json.orders[0].province === "فارس" && detail.json.orders[0].items.length === 1 && Array.isArray(detail.json.orders[0].payments),
    detail.json.customer
  );
  var detail404 = await adminApi("/api/admin/customers/999999");
  check("مشتریِ نبوده ۴۰۴", detail404.status === 404, detail404.status);

  /* ---------- 10: همه‌ی مسیرهای مدیریت فقط با ورود ادمین ---------- */
  var anonChecks = await Promise.all([
    http("/api/admin/products", { method: "POST", body: base }),
    http("/api/admin/products/test-holder", { method: "PUT", body: base }),
    http("/api/admin/products/test-holder", { method: "DELETE" }),
    http("/api/admin/products/test-holder", { method: "PATCH", body: { price: 1 } }),
    http("/api/admin/customers"),
    http("/api/admin/customers/1"),
    http("/api/admin/products"),
    http("/api/admin/orders"),
  ]);
  check("بدون ورود ادمین، هیچ مسیر مدیریتی کار نمی‌کند (همه ۴۰۱)", anonChecks.every(function (r) { return r.status === 401; }), anonChecks.map(function (r) { return r.status; }));
  var custAsAdmin = await http("/api/admin/customers/" + meB.json.user.id, { jar: b1.jar });
  check("حساب مشتری (نه ادمین) به مسیرهای مدیریت نمی‌رسد", custAsAdmin.status === 401, custAsAdmin.status);

  var failed = results.filter(function (r) { return !r.ok; }).length;
  console.log("\n" + (results.length - failed) + "/" + results.length + " تست مدیریت پاس شد" + (failed ? " — " + failed + " ناموفق" : ""));
  finish(failed ? 1 : 0);
})().catch(function (e) {
  console.error("TEST ERROR:", (e && e.stack) || e);
  console.error(server ? server.log.slice(-2500) : "(server never started)");
  finish(2);
});

function finish(code) {
  if (server) { try { server.kill(); } catch (e) {} }
  setTimeout(function () {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) {}
    process.exit(code);
  }, 400);
}
