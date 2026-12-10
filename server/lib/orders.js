/* =====================================================================
   فضای خیال — server/lib/orders.js
   ساخت کد سفارش و محاسبه‌ی مبلغ از دیتابیس (منبع حقیقت قیمت همین‌جاست).
   ===================================================================== */
"use strict";

var db = require("../db");
var crypto = require("crypto");

/* کد سفارش: KH-YYMMDD-XXXX (ارقام تصادفی) */
function makeOrderCode() {
  var d = new Date();
  var p = function (n) { return String(n).padStart(2, "0"); };
  var date = String(d.getFullYear()).slice(2) + p(d.getMonth() + 1) + p(d.getDate());
  /* مولد رمزنگارانه، نه Math.random: کدِ یک سفارش از کدِ سفارش‌های دیگر قابل پیش‌بینی نیست */
  var rnd;
  do {
    rnd = String(1000 + crypto.randomInt(0, 9000));
  } while (db.prepare("SELECT 1 AS x FROM orders WHERE code = ?").get("KH-" + date + "-" + rnd));
  return "KH-" + date + "-" + rnd;
}

/* آیتم‌های سبد را با قیمت دیتابیس حساب می‌کند؛ هر خط: {product, variant, qty, unitPrice} */
function priceItems(items) {
  return items.map(function (it) {
    var p = db.prepare("SELECT * FROM products WHERE id = ? AND active = 1").get(it.productId);
    if (!p) {
      var e = new Error("محصول یافت نشد یا غیرفعال است: " + it.productId);
      e.status = 400;
      throw e;
    }
    /* موجودی صفر یعنی ناموجود: حتی سبدِ کهنه‌ای که هنوز این محصول را دارد هم رد می‌شود */
    if (p.stock <= 0) {
      var eo = new Error(p.name + " ناموجود است");
      eo.status = 400;
      throw eo;
    }
    var variantKey = it.variantKey || "";
    var name = p.name;
    if (variantKey) {
      var v = db.prepare("SELECT * FROM variants WHERE product_id = ? AND key = ?").get(p.id, variantKey);
      if (!v) {
        var ev = new Error("رنگ‌بندی یافت نشد: " + p.id + ":" + variantKey);
        ev.status = 400;
        throw ev;
      }
      name = p.name + " " + v.fa;
    }
    return {
      product: p,
      variantKey: variantKey,
      qty: it.qty,
      unitPrice: p.price,
      name: name,
    };
  });
}

module.exports = { makeOrderCode: makeOrderCode, priceItems: priceItems };
