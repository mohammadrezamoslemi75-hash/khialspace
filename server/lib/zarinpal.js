/* =====================================================================
   فضای خیال — server/lib/zarinpal.js
   درگاه زرین‌پال (REST v4 — مستندات رسمی zarinpal.com/docs/paymentGateway):
     • درخواست پرداخت:  POST /pg/v4/payment/request.json
     • صفحه‌ی پرداخت:    /pg/StartPay/{authority}
     • برگشت مشتری:      callback_url?Authority=…&Status=OK | NOK
     • تأیید (verify):   POST /pg/v4/payment/verify.json → code 100
                         (101 = همین تراکنش قبلاً تأیید شده)
   اگر ZARINPAL_MERCHANT خالی باشد درگاه غیرفعال است: هیچ پرداختی شروع
   نمی‌شود و هیچ سفارشی «پرداخت‌شده» نمی‌گردد.
   ===================================================================== */
"use strict";

var PROD = process.env.NODE_ENV === "production";
var MERCHANT = (process.env.ZARINPAL_MERCHANT || "").trim();
/* 1 = سندباکس (آزمایشی، بدون پول)؛ 0 = درگاه واقعی */
var SANDBOX = (process.env.ZARINPAL_SANDBOX || "1") !== "0";

/* نشانی‌های رسمی: واقعی payment.zarinpal.com و آزمایشی sandbox.zarinpal.com */
var HOST = SANDBOX ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
/* نشانی جایگزین فقط برای آزمون محلی (npm run mockpay)؛ در production بی‌اثر است */
var BASE = (!PROD && process.env.ZARINPAL_BASE ? process.env.ZARINPAL_BASE.trim() : HOST).replace(/\/+$/, "");
var TIMEOUT_MS = 20000;

var MAX_TOMAN = 100000000; /* سقف هر تراکنش در زرین‌پال (خطای ‎-41) */
var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function enabled() { return MERCHANT.length >= 36; }
function sandbox() { return SANDBOX; }
/* مرچنت‌کد واقعی یک UUID است؛ اگر شکلش درست نباشد درگاه با ‎-10/-11 رد می‌کند */
function merchantOk() { return UUID_RE.test(MERCHANT); }
function name() { return SANDBOX ? "zarinpal-sandbox" : "zarinpal"; }

/* خطای درگاه: code = کد خطای زرین‌پال (‎-11، ‎-33…) یا 0 برای شبکه/پاسخ نامعتبر.
   detail = متن خام درگاه (برای لاگ)، message = کلید کوتاه (برای کد) */
function GatewayError(code, message, detail) {
  var e = new Error(message);
  e.code = code;
  e.detail = detail || "";
  return e;
}

/* پاسخ خطای زرین‌پال هم JSON است (HTTP 4xx): errors یا آرایه است یا یک شیء */
function fail(j, fallback) {
  var errs = (j && j.errors) || [];
  var first = Array.isArray(errs) ? errs[0] : errs;
  var code = first && typeof first.code === "number" ? first.code : 0;
  var detail = first && first.message ? String(first.message) : JSON.stringify(j || {}).slice(0, 300);
  throw new GatewayError(code, fallback, detail);
}

function call(pathname, payload) {
  return fetch(BASE + pathname, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
    .then(function (r) {
      /* متن غیر JSON (صفحه‌ی خطا/قطعی) = بدون داده */
      return r.json().catch(function () { return {}; });
    })
    .catch(function (e) {
      if (e instanceof GatewayError) throw e;
      throw new GatewayError(0, "gateway-unreachable", String((e && e.message) || e));
    });
}

/* شروع پرداخت.
   pay = {amount (تومان), description, callbackUrl, mobile, email, orderId}
   خروجی: Promise<{authority, payUrl}> — در خطا GatewayError پرتاب می‌کند */
function startPay(pay) {
  var amount = Math.round(pay.amount);
  if (!(amount > 0)) return Promise.reject(new GatewayError(0, "bad-amount"));
  if (amount > MAX_TOMAN) return Promise.reject(new GatewayError(-41, "over-limit"));
  var body = {
    merchant_id: MERCHANT,
    amount: amount * 10, /* زرین‌پال مبلغ را به ریال می‌گیرد */
    callback_url: pay.callbackUrl,
    description: String(pay.description || "").slice(0, 500),
    metadata: {},
  };
  if (pay.mobile) body.metadata.mobile = String(pay.mobile).slice(0, 15);
  if (pay.email) body.metadata.email = String(pay.email).slice(0, 120);
  if (pay.orderId) body.metadata.order_id = String(pay.orderId).slice(0, 50);
  return call("/pg/v4/payment/request.json", body).then(function (j) {
    var d = j && j.data;
    if (d && d.authority && (d.code === 100 || d.code === 101)) {
      var authority = String(d.authority).slice(0, 80);
      return { authority: authority, payUrl: BASE + "/pg/StartPay/" + encodeURIComponent(authority) };
    }
    fail(j, "request-rejected");
  });
}

/* تأیید پس از برگشت از درگاه. خروجی: Promise<{ok, code, refId, cardPan}> */
function verifyPay(pay) {
  return call("/pg/v4/payment/verify.json", {
    merchant_id: MERCHANT,
    amount: Math.round(pay.amount) * 10,
    authority: pay.authority,
  }).then(function (j) {
    var d = j && j.data;
    /* 100 = موفق؛ 101 = قبلاً وریفای شده — هر دو یعنی پول گرفته شده است */
    if (d && (d.code === 100 || d.code === 101)) {
      return {
        ok: true,
        code: d.code,
        refId: d.ref_id == null ? "" : String(d.ref_id).slice(0, 40),
        cardPan: d.card_pan ? String(d.card_pan).slice(0, 30) : "",
      };
    }
    return { ok: false, code: d && typeof d.code === "number" ? d.code : 0 };
  });
}

/* پرداخت‌های موفقی که هنوز وریفای نشده‌اند (مشتری پرداخته ولی برگشت به سایت نرسیده).
   خروجی: [{authority, amount (تومان), date}] — حداکثر ۱۰۰ ردیف آخر */
function unverified() {
  return call("/pg/v4/payment/unVerified.json", { merchant_id: MERCHANT }).then(function (j) {
    var d = j && j.data;
    if (!d || !Array.isArray(d.authorities)) {
      if (d && d.code === 100) return [];
      fail(j, "unverified-failed");
    }
    return d.authorities
      .filter(function (a) { return a && a.authority; })
      .map(function (a) {
        return { authority: String(a.authority).slice(0, 80), amount: Math.round(Number(a.amount) / 10), date: a.date || "" };
      });
  });
}

module.exports = {
  enabled: enabled,
  sandbox: sandbox,
  merchantOk: merchantOk,
  name: name,
  MAX_TOMAN: MAX_TOMAN,
  GatewayError: GatewayError,
  startPay: startPay,
  verifyPay: verifyPay,
  unverified: unverified,
};
