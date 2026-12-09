/* =====================================================================
   فضای خیال — server/lib/normalize.js
   نرمال‌سازی ورودی‌ها: ارقام فارسی/عربی → لاتین، نویسه‌های نامرئی، شماره‌ی موبایل.
   ===================================================================== */
"use strict";

/* ارقام فارسی و عربی → لاتین */
function latinDigits(s) {
  return String(s)
    .replace(/[۰-۹]/g, function (d) { return String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)); })
    .replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
}

/* نام کاربری/رمز: نویسه‌های دوجهته‌ی مخفی، نیم‌فاصله، خط‌تیره‌های غیرلاتین */
function normalizeCreds(s) {
  return latinDigits(s)
    .replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[ـ−–—]/g, "-")
    .trim();
}

/* شماره‌ی موبایل ایران (همان قاعده‌ی فرم سایت). معتبر نباشد null */
function normalizePhone(s) {
  var p = latinDigits(s).replace(/[\s\-().]/g, "");
  return /^(\+98|0098|0)?9\d{9}$/.test(p) ? p : null;
}

/* شکل یکسانِ شماره برای ذخیره و مقایسه‌ی یکتایی حساب‌ها: همیشه با صفرِ اول */
function canonicalPhone(s) {
  var p = normalizePhone(s);
  return p ? "0" + p.slice(-10) : null;
}

/* نام کاربری مشتری: یک شکل استاندارد برای ذخیره و مقایسه — ارقام لاتین،
   ي/ك عربی → ی/ک فارسی، بدون نویسه‌های نامرئی، حروف کوچک (فارسی case ندارد) */
function normalizeUsername(s) {
  return normalizeCreds(s)
    .replace(/\u064A/g, "\u06CC") /* ي → ی */
    .replace(/\u0643/g, "\u06A9") /* ك → ک */
    .toLowerCase();
}

/* نشانی تصویر بدون کوئری‌کش (?v=…) — سرور خودش no-store می‌فرستد */
function imageUrl(s) {
  return String(s || "").replace(/[?#].*$/, "");
}

module.exports = {
  latinDigits: latinDigits,
  normalizeCreds: normalizeCreds,
  normalizePhone: normalizePhone,
  canonicalPhone: canonicalPhone,
  normalizeUsername: normalizeUsername,
  imageUrl: imageUrl,
};
