/* =====================================================================
   فضای خیال — server/db.js
   اتصال SQLite با ماژول داخلی Node (node:sqlite — بدون وابستگی native)
   + ساخت خودکار جداول + هلپر تراکنش.
   ===================================================================== */
"use strict";

var path = require("path");
var fs = require("fs");
var { DatabaseSync } = require("node:sqlite");

var DATA_DIR = path.join(__dirname, "..", "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

/* DB_PATH فقط برای تست روی دیتابیس جداست؛ پیش‌فرض data/khial.db */
var DB_FILE = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(DATA_DIR, "khial.db");
if (!fs.existsSync(path.dirname(DB_FILE))) fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
var db = new DatabaseSync(DB_FILE);
db.exec("PRAGMA journal_mode = WAL;"); /* خواندن/نوشتن هم‌زمان بدون قفل کل فایل */
db.exec("PRAGMA foreign_keys = ON;");

/* ساخت جداول (idempotent) */
db.exec(
  "CREATE TABLE IF NOT EXISTS products (" +
    "id TEXT PRIMARY KEY," +
    "name TEXT NOT NULL, name_en TEXT," +
    "type TEXT, type_en TEXT," +
    "tagline TEXT, tagline_en TEXT," +
    "price INTEGER NOT NULL," +
    "specs_json TEXT, en_specs_json TEXT," +
    "image TEXT, grid TEXT," +
    "wall INTEGER DEFAULT 1, soft INTEGER DEFAULT 1," +
    "active INTEGER DEFAULT 1, stock INTEGER DEFAULT 10" +
    ");" +
    "CREATE TABLE IF NOT EXISTS variants (" +
    "id TEXT PRIMARY KEY," +
    "product_id TEXT NOT NULL REFERENCES products(id)," +
    "key TEXT NOT NULL," +
    "fa TEXT, en TEXT, swatch TEXT, image TEXT," +
    "UNIQUE(product_id, key)" +
    ");" +
    "CREATE TABLE IF NOT EXISTS orders (" +
    "id INTEGER PRIMARY KEY AUTOINCREMENT," +
    "code TEXT UNIQUE NOT NULL," +
    "customer_name TEXT NOT NULL," +
    "phone TEXT NOT NULL," +
    "address TEXT NOT NULL," +
    "email TEXT NOT NULL," +
    "total INTEGER NOT NULL," +
    "status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','shipped','cancelled'))," +
    "payment_ref TEXT, gateway TEXT," +
    "authority TEXT," +
    /* آدرس ارسال، ساخت‌یافته: استان/شهر برای مرتب‌کردن و ارسال، کد پستی برای پست */
    "province TEXT NOT NULL DEFAULT ''," +
    "city TEXT NOT NULL DEFAULT ''," +
    "postal_code TEXT NOT NULL DEFAULT ''," +
    "created_at TEXT DEFAULT (datetime('now','localtime'))" +
    ");" +
    "CREATE TABLE IF NOT EXISTS order_items (" +
    "id INTEGER PRIMARY KEY AUTOINCREMENT," +
    "order_id INTEGER NOT NULL REFERENCES orders(id)," +
    "product_id TEXT NOT NULL," +
    "variant_key TEXT DEFAULT ''," +
    "qty INTEGER NOT NULL," +
    "unit_price INTEGER NOT NULL," +
    "name_snapshot TEXT" +
    ");" +
    /* حساب مشتری: username یک شکل استاندارد دارد (normalizeUsername) و یکتاست.
       token با تغییر رمز عوض می‌شود تا سشن‌های بازِ دیگرِ همان حساب بی‌اعتبار شوند */
    "CREATE TABLE IF NOT EXISTS users (" +
    "id INTEGER PRIMARY KEY AUTOINCREMENT," +
    "username TEXT UNIQUE NOT NULL," +
    "pass_hash TEXT NOT NULL," +
    "token TEXT NOT NULL DEFAULT ''," +
    "name TEXT NOT NULL," +
    "phone TEXT UNIQUE NOT NULL," +
    "email TEXT NOT NULL DEFAULT ''," +
    "address TEXT NOT NULL DEFAULT ''," +
    /* آدرسِ حساب (اختیاری): از همین‌جا فرم تسویه پیش‌پر می‌شود */
    "province TEXT NOT NULL DEFAULT ''," +
    "city TEXT NOT NULL DEFAULT ''," +
    "postal_code TEXT NOT NULL DEFAULT ''," +
    "created_at TEXT DEFAULT (datetime('now','localtime'))" +
    ");" +
    /* هر تلاشِ پرداخت یک ردیف: authority از درگاه، مبلغ، وضعیت و رسید.
       سفارش با چند تلاشِ پرداختِ هم‌زمان هم درست تشخیص داده می‌شود
       (paid = روی سفارش اعمال شد؛ duplicate = پول گرفته شد ولی سفارش قبلاً
       پرداخت/لغو شده بود و مبلغ باید برگشت داده شود) */
    "CREATE TABLE IF NOT EXISTS payments (" +
    "id INTEGER PRIMARY KEY AUTOINCREMENT," +
    "order_id INTEGER NOT NULL REFERENCES orders(id)," +
    "authority TEXT UNIQUE NOT NULL," +
    "amount INTEGER NOT NULL," +
    "status TEXT NOT NULL DEFAULT 'started' CHECK(status IN ('started','paid','failed','duplicate'))," +
    "gateway TEXT NOT NULL DEFAULT 'zarinpal'," +
    "ref_id TEXT, card_pan TEXT," +
    "created_at TEXT DEFAULT (datetime('now','localtime'))," +
    "paid_at TEXT" +
    ");"
);

/* مهاجرت: ستون‌هایی که بعد از نسخه‌ی اول اضافه شده‌اند
   (user_id = حساب مشتری، paid_at = زمان تأیید پرداخت) */
var orderCols = db.prepare("PRAGMA table_info(orders)").all().map(function (c) { return c.name; });
if (orderCols.indexOf("user_id") === -1) db.exec("ALTER TABLE orders ADD COLUMN user_id INTEGER;");
if (orderCols.indexOf("paid_at") === -1) db.exec("ALTER TABLE orders ADD COLUMN paid_at TEXT;");
/* آدرس ساخت‌یافته روی سفارش و حساب. سفارش‌های قدیمی (پیش از این ستون‌ها) در
   پنل با «—» نشان داده می‌شوند؛ آدرسِ آزادِشان سرِ جایش هست. */
var ADDR_COLS = ["province", "city", "postal_code"];
ADDR_COLS.forEach(function (c) {
  if (orderCols.indexOf(c) === -1) db.exec("ALTER TABLE orders ADD COLUMN " + c + " TEXT NOT NULL DEFAULT ''");
});
var userCols = db.prepare("PRAGMA table_info(users)").all().map(function (c) { return c.name; });
ADDR_COLS.forEach(function (c) {
  if (userCols.indexOf(c) === -1) db.exec("ALTER TABLE users ADD COLUMN " + c + " TEXT NOT NULL DEFAULT ''");
});

/* ایندکس‌ها برای جستجو/فیلتر پنل و «سفارش‌های من» */
db.exec(
  "CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);" +
    "CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);" +
    "CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);" +
    "CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);" +
    "CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);"
);

/* تراکنش اتمیک: همه یا هیچ */
function tx(fn) {
  db.exec("BEGIN");
  try {
    fn();
    db.exec("COMMIT");
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch (_) {}
    throw e;
  }
}

module.exports = db;
module.exports.tx = tx;
