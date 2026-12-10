/* =====================================================================
   فضای خیال — server/lib/address.js
   آدرس ساخت‌یافته (استان / شهر / کد پستی): فهرست استان‌ها و فیلدهای
   اعتبارسنجی که ثبت سفارش، ثبت‌نام و پروفایل مشتری به یک شکل استفاده می‌کنند.
   ===================================================================== */
"use strict";

var { z } = require("zod");
var norm = require("./normalize");

/* فهرست استان‌ها همان فایلِ سایت است (site-v2/assets/js/provinces.js) — یک منبع، دو مصرف */
var PROVINCES = require("../../site-v2/assets/js/provinces.js");

/* کد پستی: ۱۰ رقم (با ارقام فارسی هم). معتبر نباشد "" */
function normalizePostal(s) {
  var d = norm.latinDigits(String(s == null ? "" : s)).replace(/[\s-]/g, "");
  return /^[0-9]{10}$/.test(d) ? d : "";
}

var inProvinces = function (v) { return PROVINCES.indexOf(v) !== -1; };
var postalOk = function (v) { return v === "" || !!normalizePostal(v); };
var POSTAL_MSG = "کد پستی باید ۱۰ رقم باشد";
var CITY_LONG = "نام شهر بلند است";
var toPostal = function (v) { return normalizePostal(v); };

module.exports = {
  PROVINCES: PROVINCES,
  normalizePostal: normalizePostal,
  /* اجباری — برای ثبت سفارش (کد پستی اختیاری است) */
  required: {
    province: z.string().trim().max(40).refine(inProvinces, "استان را از فهرست انتخاب کنید"),
    city: z.string().trim().min(2, "نام شهر را بنویسید").max(60, CITY_LONG),
    postalCode: z.string().trim().max(20, POSTAL_MSG).refine(postalOk, POSTAL_MSG).transform(toPostal),
  },
  /* اختیاری — برای حساب مشتری */
  optional: {
    province: z
      .string()
      .trim()
      .max(40)
      .refine(function (v) { return v === "" || inProvinces(v); }, "استان معتبر نیست")
      .optional()
      .default(""),
    city: z.string().trim().max(60, CITY_LONG).refine(function (v) { return v.length !== 1; }, "نام شهر کوتاه است").optional().default(""),
    postalCode: z.string().trim().max(20, POSTAL_MSG).refine(postalOk, POSTAL_MSG).transform(toPostal).optional().default(""),
  },
};
