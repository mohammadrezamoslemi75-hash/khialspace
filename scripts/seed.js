/* =====================================================================
   فضای خیال — scripts/seed.js
   ریختن محصولات products.js سایت به دیتابیس. چند بار اجرا امن است:
   محصول جدید درج می‌شود؛ محصول موجود فقط در متن/عکس/مشخصات به‌روز می‌شود.
   قیمت، موجودی و فعال‌بودنِ رکوردهای موجود عمداً دست نمی‌خورد — منبع
   حقیقت‌شان پنل ادمین است، نه فایل استاتیک.
   اجرا: npm run seed
   ===================================================================== */
"use strict";

var fs = require("fs");
var path = require("path");

var db = require("../server/db");
var tx = require("../server/db").tx;
var imageUrl = require("../server/lib/normalize").imageUrl;

/* products.js سایت ماژول نیست؛ با window ساختگی اجرا می‌شود */
var src = fs.readFileSync(path.join(__dirname, "..", "site-v2", "assets", "js", "products.js"), "utf8");
var fakeWindow = {};
new Function("window", src)(fakeWindow);
var P = fakeWindow.KHIAL_PRODUCTS || [];
if (!P.length) {
  console.error("محصولی از products.js خوانده نشد!");
  process.exit(1);
}

var exists = db.prepare("SELECT 1 AS x FROM products WHERE id = ?");
var upProduct = db.prepare(
  "INSERT INTO products (id, name, name_en, type, type_en, tagline, tagline_en, price, specs_json, en_specs_json, image, grid, wall, soft, active, stock) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 10) " +
    "ON CONFLICT(id) DO UPDATE SET " +
    "name = excluded.name, name_en = excluded.name_en, type = excluded.type, type_en = excluded.type_en, " +
    "tagline = excluded.tagline, tagline_en = excluded.tagline_en, " +
    "specs_json = excluded.specs_json, en_specs_json = excluded.en_specs_json, " +
    "image = excluded.image, grid = excluded.grid, wall = excluded.wall, soft = excluded.soft"
);

var upVariant = db.prepare(
  "INSERT INTO variants (id, product_id, key, fa, en, swatch, image) VALUES (?, ?, ?, ?, ?, ?, ?) " +
    "ON CONFLICT(id) DO UPDATE SET key = excluded.key, fa = excluded.fa, en = excluded.en, swatch = excluded.swatch, image = excluded.image"
);

var inserted = 0;
var updated = 0;
tx(function () {
  P.forEach(function (p) {
    if (exists.get(p.id)) updated++;
    else inserted++;
    upProduct.run(
      p.id,
      p.name,
      (p.en && p.en.name) || p.name,
      p.type || "",
      (p.en && p.en.type) || "",
      p.tagline || "",
      (p.en && p.en.tagline) || "",
      p.price,
      JSON.stringify(p.specs || []),
      JSON.stringify((p.en && p.en.specs) || []),
      imageUrl(p.image),
      imageUrl(p.grid),
      p.wall ? 1 : 0,
      p.soft ? 1 : 0
    );
    (p.variants || []).forEach(function (v) {
      upVariant.run(p.id + ":" + v.key, p.id, v.key, v.fa, v.en, v.swatch, imageUrl(v.image));
    });
  });
});

var n = db.prepare("SELECT COUNT(*) AS c FROM products").get().c;
var nv = db.prepare("SELECT COUNT(*) AS c FROM variants").get().c;
console.log("seed انجام شد: " + inserted + " محصول جدید، " + updated + " محصول به‌روز (قیمت/موجودی/فعال‌بودن دست نخورد) — مجموع " + n + " محصول، " + nv + " رنگ‌بندی");
