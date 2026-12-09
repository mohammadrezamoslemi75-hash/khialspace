/* =====================================================================
   فضای خیال — scripts/mock-zarinpal.js
   درگاه آزمایشی محلی: همان قرارداد REST v4 زرین‌پال را بدون شبکه اجرا می‌کند
   تا کل مسیر پرداخت (ثبت سفارش → صفحه‌ی پرداخت → برگشت → وریفای) بی‌خطر
   آزموده شود. پولی در کار نیست و مرچنت‌کد واقعی لازم نیست.

   اجرا:                        npm run mockpay            (پورت 8098)
   اتصال سرور سایت به آن:       ZARINPAL_BASE=http://127.0.0.1:8098 npm start
   فقط برای توسعه است — در production مقدار ZARINPAL_BASE بی‌اثر است.
   ===================================================================== */
"use strict";

var express = require("express");

var app = express();
app.use(express.json());

/* هر تلاش: {amount (ریال), callbackUrl, paid, verified, refId} */
var attempts = Object.create(null);
var seq = 0;
var down = false;

function ok(data) { return { data: data, errors: [] }; }
function bad(code, message) { return { data: {}, errors: { code: code, message: message, validations: [] } }; }

/* وقتی «درگاه خاموش» است مثل قطعی واقعی پاسخ غیر JSON می‌دهد */
app.use("/pg/v4", function (req, res, next) {
  if (down) return res.status(500).type("text/html").send("<html>gateway down</html>");
  next();
});

app.post("/pg/v4/payment/request.json", function (req, res) {
  var b = req.body || {};
  if (!b.merchant_id || String(b.merchant_id).length < 36) return res.status(422).json(bad(-9, "The merchant id must be at least 36 characters."));
  if (!b.callback_url) return res.status(422).json(bad(-9, "callback url is required."));
  if (!b.description) return res.status(422).json(bad(-9, "description is required."));
  if (!(Number(b.amount) > 0)) return res.status(422).json(bad(-9, "amount is required."));
  if (Number(b.amount) > 1000000000) return res.status(422).json(bad(-41, "Maximum amount is 100,000,000 tomans."));
  seq += 1;
  var authority = "S000000mock" + String(seq).padStart(25, "0");
  attempts[authority] = { amount: Number(b.amount), callbackUrl: String(b.callback_url), paid: false, verified: false, refId: "" };
  res.json(ok({ code: 100, message: "Success", authority: authority, fee_type: "Merchant", fee: 0 }));
});

/* صفحه‌ی پرداخت: دو دکمه — پرداخت موفق / لغو (مثل صفحه‌ی سندباکس زرین‌پال) */
app.get("/pg/StartPay/:authority", function (req, res) {
  var a = attempts[req.params.authority];
  if (!a) return res.status(404).type("text/plain").send("unknown authority");
  res.type("html").send(
    '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>درگاه آزمایشی</title></head>' +
      '<body style="font-family:Tahoma,sans-serif;max-width:420px;margin:60px auto;text-align:center">' +
      "<h2>درگاه آزمایشی زرین‌پال</h2>" +
      "<p>مبلغ: " + Math.round(a.amount / 10).toLocaleString("en-US") + " تومان (بدون پرداخت واقعی)</p>" +
      '<p><a id="pay-ok" style="display:block;padding:14px;background:#2f7a4f;color:#fff;border-radius:10px;text-decoration:none" href="/mock/pay/' + req.params.authority + '">پرداخت موفق</a></p>' +
      '<p><a id="pay-cancel" style="display:block;padding:14px;background:#b3261e;color:#fff;border-radius:10px;text-decoration:none" href="/mock/cancel/' + req.params.authority + '">لغو پرداخت</a></p>' +
      "</body></html>"
  );
});

app.get("/mock/pay/:authority", function (req, res) {
  var a = attempts[req.params.authority];
  if (!a) return res.status(404).type("text/plain").send("unknown authority");
  a.paid = true;
  if (!a.refId) a.refId = String(100000000 + seq * 7919);
  res.redirect(a.callbackUrl + (a.callbackUrl.indexOf("?") === -1 ? "?" : "&") + "Authority=" + req.params.authority + "&Status=OK");
});

app.get("/mock/cancel/:authority", function (req, res) {
  var a = attempts[req.params.authority];
  if (!a) return res.status(404).type("text/plain").send("unknown authority");
  res.redirect(a.callbackUrl + (a.callbackUrl.indexOf("?") === -1 ? "?" : "&") + "Authority=" + req.params.authority + "&Status=NOK");
});

app.post("/pg/v4/payment/verify.json", function (req, res) {
  var b = req.body || {};
  var a = attempts[b.authority];
  if (!a) return res.status(401).json(bad(-54, "Invalid authority."));
  if (!a.paid) return res.status(401).json(bad(-51, "Session is not valid, session is not active paid try."));
  if (Number(b.amount) !== a.amount) return res.status(401).json(bad(-50, "Session is not valid, amounts values is not the same."));
  if (a.verified) return res.json(ok({ code: 101, message: "Verified" }));
  a.verified = true;
  res.json(
    ok({
      code: 100,
      message: "Verified",
      card_hash: "1EBE3EBEBE35C7EC0F8D6EE4F2F859107A87822CA179BC9528767EA7B5489B69",
      card_pan: "603799******1234",
      ref_id: a.refId,
      fee_type: "Merchant",
      fee: 0,
    })
  );
});

app.post("/pg/v4/payment/unVerified.json", function (req, res) {
  var b = req.body || {};
  if (!b.merchant_id) return res.status(422).json(bad(-9, "merchant id is required."));
  res.json(
    ok({
      code: 100,
      message: "Success",
      authorities: Object.keys(attempts)
        .filter(function (k) { return attempts[k].paid && !attempts[k].verified; })
        .map(function (k) {
          return { authority: k, amount: attempts[k].amount, callback_url: attempts[k].callbackUrl, referer: "", date: "" };
        }),
    })
  );
});

/* ---------- دستورهای آزمون (فقط همین درگاه آزمایشی) ---------- */
/* مشتری در درگاه پرداخته ولی برگشت به سایت نرسیده: paid بدون redirect */
app.post("/mock/mark-paid/:authority", function (req, res) {
  var a = attempts[req.params.authority];
  if (!a) return res.status(404).json({ ok: false });
  a.paid = true;
  if (!a.refId) a.refId = String(100000000 + seq * 7919);
  res.json({ ok: true, refId: a.refId });
});
/* درگاه خاموش/روشن (شبیه‌سازی قطعی) */
app.post("/mock/down", function (req, res) {
  down = String((req.body || {}).on) !== "false";
  res.json({ ok: true, down: down });
});
app.get("/mock/state/:authority", function (req, res) {
  var a = attempts[req.params.authority];
  res.json(a ? { paid: a.paid, verified: a.verified, amount: a.amount } : { ok: false });
});

module.exports = app;
module.exports.attempts = attempts;

if (require.main === module) {
  var PORT = Number(process.env.MOCK_PORT || 8098);
  app.listen(PORT, "127.0.0.1", function () {
    console.log("درگاه آزمایشی زرین‌پال روی http://127.0.0.1:" + PORT + " — سرور سایت را با ZARINPAL_BASE=http://127.0.0.1:" + PORT + " راه بیندازید");
  });
}
