/* =====================================================================
   فضای خیال — scripts/seed.js
   ریختن محصولات products.js سایت به دیتابیس — فقط محصولاتی که در دیتابیس
   هنوز نیستند. چند بار اجرا امن است و به محصولِ موجود دست نمی‌زند: منبع
   حقیقتِ محصولات از این پس پنل مدیریت است (متن، عکس، قیمت، موجودی، رنگ‌بندی).
   اگر این‌جا محصول موجود را به‌روز می‌کردیم، هر اجرا ویرایش‌های پنل را پاک می‌کرد.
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
var insProduct = db.prepare(
  "INSERT INTO products (id, name, name_en, type, type_en, tagline, tagline_en, price, specs_json, en_specs_json, image, grid, wall, soft, active, stock) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 10)"
);
var insVariant = db.prepare("INSERT OR IGNORE INTO variants (id, product_id, key, fa, en, swatch, image) VALUES (?, ?, ?, ?, ?, ?, ?)");

var inserted = 0, skipped = 0;
tx(function () {
  P.forEach(function (p) {
    if (exists.get(p.id)) {
      skipped++;
      return;
    }
    inserted++;
    insProduct.run(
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
      insVariant.run(p.id + ":" + v.key, p.id, v.key, v.fa, v.en, v.swatch, imageUrl(v.image));
    });
  });
});

var n = db.prepare("SELECT COUNT(*) AS c FROM products").get().c;
var nv = db.prepare("SELECT COUNT(*) AS c FROM variants").get().c;
console.log(
  "seed انجام شد: " + inserted + " محصول جدید درج شد، " + skipped + " محصولِ موجود دست نخورد — مجموع " + n + " محصول، " + nv + " رنگ‌بندی"
);
