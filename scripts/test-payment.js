/* =====================================================================
   فضای خیال — scripts/test-payment.js
   آزمون خودکار مسیر پرداخت: روی دیتابیس موقت و با درگاه آزمایشی محلی
   (scripts/mock-zarinpal.js). هیچ چیزی به دیتابیس واقعی یا درگاه واقعی نمی‌رسد.
   اجرا: npm test
   ===================================================================== */
"use strict";

var path = require("path");
var os = require("os");
var fs = require("fs");
var { spawnSync, spawn } = require("child_process");
var bcrypt = require("bcryptjs");
var mock = require("./mock-zarinpal");

var ROOT = path.join(__dirname, "..");
var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "khial-pay-"));
var DB = path.join(tmpDir, "test.db");
var PORT = 8097, PORT2 = 8096, MOCK_PORT = 8098;
var SITE = "http://127.0.0.1:" + PORT;
var SITE2 = "http://127.0.0.1:" + PORT2;
var MOCK = "http://127.0.0.1:" + MOCK_PORT;
var MERCHANT = "11111111-2222-3333-4444-555555555555";
var ADMIN_USER = "admin", ADMIN_PASS = "test-pass-1404";

var results = [];
var mockServer = null;
function check(name, ok, detail) {
  results.push({ name: name, ok: !!ok, detail: detail });
  console.log((ok ? "PASS  " : "FAIL  ") + name + (ok ? "" : "   → " + JSON.stringify(detail)));
}

function http(base, url, opts) {
  opts = opts || {};
  return fetch(url.indexOf("http") === 0 ? url : base + url, {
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
      return { status: res.status, json: json, text: text, location: res.headers.get("location") };
    });
  });
}

var ITEM = { productId: "candles", variantKey: "", qty: 1 };
/* آدرس ارسال ساخت‌یافته: استان/شهر اجباری، کد پستی اختیاری (۱۰ رقم) */
var CUSTOMER = { name: "خریدار آزمایشی", phone: "09120000001", address: "تهران، خیابان آزمایشی ۱، پلاک ۴", email: "", province: "تهران", city: "تهران", postalCode: "" };
function newOrder(jar, extra) {
  return http(SITE, "/api/orders", {
    method: "POST",
    jar: jar,
    body: { customer: CUSTOMER, items: extra || [ITEM] },
  });
}
/* ثبت سفارش فقط با حساب کاربری است: هر سناریویی که سفارش می‌سازد اول یک خریدارِ تازه
   (نام کاربری و موبایلِ یکتا) ثبت‌نام و وارد می‌کند. خروجی: {jar, username} */
var buyerSeq = 0;
async function buyer(base) {
  buyerSeq += 1;
  var username = "buyer_" + buyerSeq; /* خط تیره در نام کاربری مجاز نیست */
  var pass = "buyer-pass-" + buyerSeq;
  var phone = "091200001" + String(buyerSeq).padStart(2, "0");
  var jar = {};
  var reg = await http(base, "/api/auth/register", { method: "POST", body: { username: username, password: pass, name: "خریدار آزمایشی " + buyerSeq, phone: phone, email: "", address: "" } });
  if (reg.status !== 200) throw new Error("buyer register failed " + reg.status + " " + ((reg.json && reg.json.message) || ""));
  var login = await http(base, "/api/auth/login", { jar: jar, method: "POST", body: { user: username, pass: pass } });
  if (login.status !== 200) throw new Error("buyer login failed " + login.status);
  return { jar: jar, username: username };
}
function authorityOf(payUrl) { return /StartPay\/([^/?#]+)/.exec(payUrl)[1]; }

/* مثل مرورگر: صفحه‌ی پرداخت → دکمه‌ی «پرداخت موفق» یا «لغو» → برگشت به سایت.
   خروجی: پاسخ آخر (ردگیری نهایی سرور سایت به ‎/?pay=…‎) */
async function throughGateway(payUrl, action) {
  var page = await http(MOCK, payUrl);
  var m = new RegExp('href="(\\/mock\\/' + (action === "cancel" ? "cancel" : "pay") + '\\/[^"]+)"').exec(page.text);
  if (!m) throw new Error("mock pay page has no " + action + " link");
  var step = await http(MOCK, MOCK + m[1]); /* → callback سایت */
  return http(step.location.indexOf(SITE) === 0 ? SITE : SITE2, step.location);
}
async function adminOrder(code) {
  var r = await http(SITE, "/api/admin/orders?q=" + encodeURIComponent(code), { jar: admin });
  return r.json && r.json[0] ? r.json[0] : null;
}

var admin = {};
var servers = [];
function startServer(port, env) {
  var proc = spawn(process.execPath, [path.join(ROOT, "server", "index.js")], {
    env: Object.assign(
      { PATH: process.env.PATH, HOME: process.env.HOME, DB_PATH: DB, PORT: String(port), HOST: "127.0.0.1", UPLOAD_DIR: path.join(tmpDir, "uploads"), ADMIN_USER: ADMIN_USER, ADMIN_PASS_HASH: bcrypt.hashSync(ADMIN_PASS, 10), SESSION_SECRET: "test-secret" },
      env
    ),
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.log = "";
  proc.stdout.on("data", function (d) { proc.log += d; });
  proc.stderr.on("data", function (d) { proc.log += d; });
  servers.push(proc);
  return proc;
}
async function waitUp(base) {
  for (var i = 0; i < 80; i++) {
    try { var r = await http(base, "/api/health"); if (r.status === 200) return; } catch (e) {}
    await new Promise(function (r) { setTimeout(r, 150); });
  }
  throw new Error("server on " + base + " did not come up");
}

(async function main() {
  mockServer = mock.listen(MOCK_PORT, "127.0.0.1");
  await new Promise(function (r) { mockServer.on("listening", r); });

  var seed = spawnSync(process.execPath, [path.join(ROOT, "scripts", "seed.js")], { env: Object.assign({}, process.env, { DB_PATH: DB }), stdio: "pipe" });
  if (seed.status !== 0) throw new Error("seed failed: " + seed.stderr);

  var server = startServer(PORT, { ZARINPAL_MERCHANT: MERCHANT, ZARINPAL_SANDBOX: "1", ZARINPAL_BASE: MOCK });
  await waitUp(SITE);

  /* ---------- 1: وضعیت درگاه ---------- */
  var h = await http(SITE, "/api/health");
  check("درگاه روشن و در حالت سندباکس شناخته می‌شود", h.json.gateway === true && h.json.sandbox === true, h.json);

  /* ---------- 2: ثبت سفارش فقط با حساب کاربری ---------- */
  var denied = await newOrder({}); /* بدون ورود به حساب */
  check("ثبت سفارش مهمان رد می‌شود (ورود/ثبت‌نام اجباری)", denied.status === 401 && !!denied.json && denied.json.error === "login-required", denied.json);
  var b1 = await buyer(SITE);
  var o1 = await newOrder(b1.jar);
  var payUrl1 = o1.json.payUrl;
  check("ثبت سفارش: نشانی پرداخت از درگاه می‌آید", o1.status === 200 && /^http:\/\/127\.0\.0\.1:8098\/pg\/StartPay\//.test(payUrl1), o1.json);
  check("ثبت سفارش: کوکی نشست برای همین مرورگر ست می‌شود (پرداخت مجدد)", !!b1.jar.cookie, b1.jar.cookie);
  var login = await http(SITE, "/api/admin/login", { jar: admin, method: "POST", body: { user: ADMIN_USER, pass: ADMIN_PASS } });
  if (login.status !== 200) throw new Error("admin login failed " + login.status);
  var a1 = await adminOrder(o1.json.orderCode);
  check("سفارش در انتظار پرداخت با یک تلاشِ «شروع‌شده»", a1 && a1.status === "pending" && a1.payments.length === 1 && a1.payments[0].status === "started" && a1.payments[0].amount === a1.total, a1 && a1.payments);
  check("سفارش به حسابِ صاحبش وصل می‌شود", !!a1 && a1.username === b1.username, a1 && a1.username);
  check("آدرس ارسال ساخت‌یافته روی سفارش ذخیره می‌شود (استان/شهر/آدرس)", !!a1 && a1.province === "تهران" && a1.city === "تهران" && a1.postalCode === "" && a1.address === CUSTOMER.address, a1 && { p: a1.province, c: a1.city, pc: a1.postalCode, a: a1.address });
  var me1 = await http(SITE, "/api/auth/me", { jar: b1.jar });
  check("خانه‌های خالیِ حساب با آدرس همین سفارش پر می‌شود", !!me1.json.user && me1.json.user.province === "تهران" && me1.json.user.city === "تهران" && me1.json.user.address === CUSTOMER.address, me1.json.user);
  var noProv = await http(SITE, "/api/orders", { jar: b1.jar, method: "POST", body: { customer: Object.assign({}, CUSTOMER, { province: "" }), items: [ITEM] } });
  var badProv = await http(SITE, "/api/orders", { jar: b1.jar, method: "POST", body: { customer: Object.assign({}, CUSTOMER, { province: "استان ساختگی" }), items: [ITEM] } });
  var shortCity = await http(SITE, "/api/orders", { jar: b1.jar, method: "POST", body: { customer: Object.assign({}, CUSTOMER, { city: "ت" }), items: [ITEM] } });
  var badPostal = await http(SITE, "/api/orders", { jar: b1.jar, method: "POST", body: { customer: Object.assign({}, CUSTOMER, { postalCode: "۱۲۳۴" }), items: [ITEM] } });
  check(
    "ثبت سفارش بدون استان / استان نامعتبر / شهر یک‌حرفی / کد پستی ناقص رد می‌شود",
    noProv.status === 400 && badProv.status === 400 && shortCity.status === 400 && badPostal.status === 400 && noProv.json.message === "استان را از فهرست انتخاب کنید" && badPostal.json.message === "کد پستی باید ۱۰ رقم باشد",
    [noProv.json, badProv.json, shortCity.json, badPostal.json]
  );
  var faPostal = await http(SITE, "/api/orders", { jar: b1.jar, method: "POST", body: { customer: Object.assign({}, CUSTOMER, { postalCode: "۱۲۳۴۵ ۶۷۸۹۰" }), items: [ITEM] } });
  var pcRow = faPostal.status === 200 ? await adminOrder(faPostal.json.orderCode) : null;
  check("کد پستی با ارقام فارسی و فاصله به ۱۰ رقمِ لاتین ذخیره می‌شود", faPostal.status === 200 && !!pcRow && pcRow.postalCode === "1234567890", pcRow && pcRow.postalCode);

  /* ---------- 3: پرداخت موفق ---------- */
  var done1 = await throughGateway(payUrl1, "pay");
  var refMatch = /[?&]ref=([^&]+)/.exec(done1.location || "");
  var ref1 = refMatch ? decodeURIComponent(refMatch[1]) : "";
  check("برگشت موفق → ردگیری به ‎/?pay=ok&order=…&ref=…‎", done1.status === 302 && /\/\?pay=ok&order=KH-/.test(done1.location || "") && ref1 !== "", done1.location);
  var p1 = await adminOrder(o1.json.orderCode);
  check("سفارش پرداخت‌شده + رسید + زمان + کارت ماسک‌شده", p1.status === "paid" && p1.paymentRef === ref1 && !!p1.paidAt && p1.payments[0].status === "paid" && p1.payments[0].card_pan === "603799******1234", { s: p1.status, ref: p1.paymentRef, pay: p1.payments[0] });

  /* ---------- 4: تکرار همان نشانیِ برگشت بی‌ضرر است ---------- */
  var again = await throughGateway(payUrl1, "pay");
  var p1b = await adminOrder(o1.json.orderCode);
  check("تکرار برگشت (verify = 101) چیزی را عوض نمی‌کند", /pay=ok&order=/.test(again.location || "") && p1b.paymentRef === ref1 && p1b.payments.length === 1 && p1b.payments[0].status === "paid", again.location);
  var track = await http(SITE, "/api/orders/" + o1.json.orderCode);
  check("پیگیری عمومی: وضعیت پرداخت‌شده و بدون داده‌ی خصوصی", track.json.status === "paid" && Object.keys(track.json).sort().join() === "code,createdAt,items,status,total", track.json);

  /* ---------- 5: لغو در درگاه ---------- */
  var o2 = await newOrder(b1.jar);
  var canc = await throughGateway(o2.json.payUrl, "cancel");
  var c2 = await adminOrder(o2.json.orderCode);
  check("لغو پرداخت → سفارش در انتظار می‌ماند و تلاش «ناموفق»", /pay=canceled&order=/.test(canc.location || "") && c2.status === "pending" && c2.payments[0].status === "failed", { loc: canc.location, p: c2.payments[0] });

  /* ---------- 6: پرداخت مجدد از همین مرورگر ---------- */
  var retry = await http(SITE, "/api/orders/" + o2.json.orderCode + "/pay", { jar: b1.jar, method: "POST" });
  var ok2 = await throughGateway(retry.json.payUrl, "pay");
  var p2 = await adminOrder(o2.json.orderCode);
  check("پرداخت مجدد: authority تازه، تلاش قبلی همان‌جا می‌ماند، سفارش پرداخت می‌شود", retry.status === 200 && authorityOf(retry.json.payUrl) !== authorityOf(o2.json.payUrl) && /pay=ok/.test(ok2.location || "") && p2.status === "paid" && p2.payments.length === 2 && p2.payments[0].status === "failed" && p2.payments[1].status === "paid", p2.payments);

  /* ---------- 7: جعل برگشت ---------- */
  var forged = await http(SITE, "/api/payment/callback?Authority=S000000fake0000000000000000000zz&Status=OK");
  check("authority ساختگی → «پرداخت انجام نشد» بدون کد سفارش", forged.status === 302 && forged.location === "/?pay=failed", forged.location);

  /* ---------- 8: اجازه‌ی پرداخت مجدد ---------- */
  var ua = {}, ub = {}, stranger = {};
  /* نام کاربری فقط با حروف، عدد، _ و . — و نتیجه‌ی ثبت‌نام/ورود بررسی می‌شود */
  var regA = await http(SITE, "/api/auth/register", { method: "POST", body: { username: "buyer_a", password: "buyer-pass-1", name: "خریدار الف", phone: "09120000002", email: "", address: "" } });
  var regB = await http(SITE, "/api/auth/register", { method: "POST", body: { username: "buyer_b", password: "buyer-pass-1", name: "خریدار ب", phone: "09120000003", email: "", address: "" } });
  var logA = await http(SITE, "/api/auth/login", { jar: ua, method: "POST", body: { user: "buyer_a", pass: "buyer-pass-1" } });
  var logB = await http(SITE, "/api/auth/login", { jar: ub, method: "POST", body: { user: "buyer_b", pass: "buyer-pass-1" } });
  check("دو حسابِ جدا برای آزمونِ اجازه‌ی پرداخت: ثبت‌نام و ورودِ هر دو موفق", regA.status === 200 && regB.status === 200 && logA.status === 200 && logB.status === 200, [regA.status, regB.status, logA.status, logB.status]);
  var oa = await newOrder(ua);
  var s1 = await http(SITE, "/api/orders/" + oa.json.orderCode + "/pay", { method: "POST", body: {} });
  var s2 = await http(SITE, "/api/orders/" + oa.json.orderCode + "/pay", { jar: stranger, method: "POST", body: {} });
  var s3 = await http(SITE, "/api/orders/" + oa.json.orderCode + "/pay", { jar: ub, method: "POST", body: {} });
  var s4 = await http(SITE, "/api/orders/" + oa.json.orderCode + "/pay", { jar: ua, method: "POST", body: {} });
  check("بدون کوکی / مرورگر دیگر / حساب دیگر → ۴۰۴", s1.status === 404 && s2.status === 404 && s3.status === 404, [s1.status, s2.status, s3.status]);
  check("صاحب سفارش (واردشده) → پرداخت مجدد مجاز", s4.status === 200 && /StartPay\//.test(s4.json.payUrl), s4.json);

  /* ---------- 9: پرداخت تکراری (دو صفحه‌ی پرداخت برای یک سفارش) ---------- */
  var og = await buyer(SITE);
  var og1 = await newOrder(og.jar);
  var og2 = await http(SITE, "/api/orders/" + og1.json.orderCode + "/pay", { jar: og.jar, method: "POST", body: {} });
  var g1 = await throughGateway(og1.json.payUrl, "pay");
  var g2 = await throughGateway(og2.json.payUrl, "pay");
  var pg = await adminOrder(og1.json.orderCode);
  var r1 = decodeURIComponent((/[?&]ref=([^&]+)/.exec(g1.location) || [])[1] || "");
  check("دو پرداخت برای یک سفارش: اولی اعمال، دومی «duplicate» (برای برگشت وجه)", pg.status === "paid" && pg.paymentRef === r1 && pg.payments.filter(function (x) { return x.status === "paid"; }).length === 1 && pg.payments.filter(function (x) { return x.status === "duplicate"; }).length === 1, pg.payments);

  /* ---------- 10: برگشت با متد POST و بدنه‌ی JSON ---------- */
  var op = await buyer(SITE);
  var op1 = await newOrder(op.jar);
  var authP = authorityOf(op1.json.payUrl);
  await http(MOCK, MOCK + "/mock/mark-paid/" + authP, { method: "POST", body: {} });
  var postCb = await http(SITE, SITE + "/api/payment/callback", { method: "POST", body: { Authority: authP, Status: "OK" } });
  var pp = await adminOrder(op1.json.orderCode);
  check("برگشت POST/JSON هم پذیرفته می‌شود", /pay=ok/.test(postCb.location || "") && pp.status === "paid", postCb.location);

  /* ---------- 11: سفارشِ لغوشده و پرداختِ دیرهنگام ---------- */
  var oc = await buyer(SITE);
  var oc1 = await newOrder(oc.jar);
  var rowC = await adminOrder(oc1.json.orderCode);
  await http(SITE, "/api/admin/orders/" + rowC.id, { jar: admin, method: "PATCH", body: { status: "cancelled" } });
  await throughGateway(oc1.json.payUrl, "pay");
  var pc = await adminOrder(oc1.json.orderCode);
  check("پرداختِ سفارشِ لغوشده: سفارش لغو می‌ماند و پول «duplicate»", pc.status === "cancelled" && pc.payments[0].status === "duplicate", pc.payments);

  /* ---------- 12: لینک پرداخت از پنل ---------- */
  var ol = await buyer(SITE);
  var ol1 = await newOrder(ol.jar);
  var rowL = await adminOrder(ol1.json.orderCode);
  var link = await http(SITE, "/api/admin/orders/" + rowL.id + "/pay-link", { jar: admin, method: "POST", body: {} });
  var nolink = await http(SITE, "/api/admin/orders/" + rowL.id + "/pay-link", { method: "POST", body: {} });
  var gl = link.status === 200 ? await throughGateway(link.json.payUrl, "pay") : { location: "" };
  var pl = await adminOrder(ol1.json.orderCode);
  check("لینک پرداخت (فقط ادمین): مشتری با آن پرداخت می‌کند", nolink.status === 401 && link.status === 200 && /pay=ok/.test(gl.location || "") && pl.status === "paid", { link: link.status, nolink: nolink.status, loc: gl.location });

  /* ---------- 13: پرداختِ تأییدنشده (مشتری پرداخته ولی برگشت نرسیده) ---------- */
  var ou = await buyer(SITE);
  var ou1 = await newOrder(ou.jar);
  var authU = authorityOf(ou1.json.payUrl);
  await http(MOCK, MOCK + "/mock/mark-paid/" + authU, { method: "POST", body: {} });
  var beforeSync = await adminOrder(ou1.json.orderCode);
  var sync1 = await http(SITE, "/api/admin/payments/sync", { jar: admin, method: "POST", body: {} });
  var sync2 = await http(SITE, "/api/admin/payments/sync", { jar: admin, method: "POST", body: {} });
  var pu = await adminOrder(ou1.json.orderCode);
  check(
    "«بررسی پرداخت‌های تأییدنشده»: سفارشِ پرداخت‌شده‌ی بی‌برگشت پیدا و تأیید می‌شود",
    beforeSync.status === "pending" && sync1.json.applied.filter(function (x) { return x.code === ou1.json.orderCode && x.ok; }).length === 1 && pu.status === "paid" && sync2.json.applied.length === 0,
    { sync1: sync1.json, sync2: sync2.json }
  );
  var syncNo = await http(SITE, "/api/admin/payments/sync", { method: "POST", body: {} });
  check("بررسی تأییدنشده‌ها فقط با ورود ادمین", syncNo.status === 401, syncNo.status);

  /* ---------- 14: «پرداخت‌شده» با دست ادمین ---------- */
  var om = await buyer(SITE);
  var om1 = await newOrder(om.jar);
  var rowM = await adminOrder(om1.json.orderCode);
  await http(SITE, "/api/admin/orders/" + rowM.id, { jar: admin, method: "PATCH", body: { status: "paid" } });
  var pm = await adminOrder(om1.json.orderCode);
  check("تغییر وضعیت به پرداخت‌شده با دست ادمین: رسید manual + زمان", pm.status === "paid" && pm.paymentRef === "manual" && !!pm.paidAt, { ref: pm.paymentRef, at: pm.paidAt });

  /* ---------- 15: قطعی درگاه هنگام ثبت سفارش ---------- */
  await http(MOCK, MOCK + "/mock/down", { method: "POST", body: { on: true } });
  var od = await buyer(SITE);
  var od1 = await newOrder(od.jar);
  var downPay = await http(SITE, "/api/orders/" + od1.json.orderCode + "/pay", { jar: od.jar, method: "POST", body: {} });
  await http(MOCK, MOCK + "/mock/down", { method: "POST", body: { on: false } });
  var pd = await adminOrder(od1.json.orderCode);
  var upPay = await http(SITE, "/api/orders/" + od1.json.orderCode + "/pay", { jar: od.jar, method: "POST", body: {} });
  var gd = await throughGateway(upPay.json.payUrl, "pay");
  var pd2 = await adminOrder(od1.json.orderCode);
  check(
    "درگاه خاموش: سفارش ثبت می‌ماند (gatewayError)، پرداخت مجدد در قطعی ۵۰۲، بعد از وصل‌شدن پرداخت می‌شود",
    od1.status === 200 && od1.json.gatewayError === true && od1.json.payUrl === null && pd.status === "pending" && pd.payments.length === 0 && downPay.status === 502 && upPay.status === 200 && /pay=ok/.test(gd.location || "") && pd2.status === "paid",
    { od: od1.json, downPay: downPay.status, pd: pd.status, pd2: pd2.status }
  );

  /* ---------- 16: سقف مبلغ تراکنش ---------- */
  var prod = await http(SITE, "/api/admin/products", { jar: admin });
  var first = prod.json[0];
  await http(SITE, "/api/admin/products/" + first.id, { jar: admin, method: "PATCH", body: { price: 100000001 } });
  var big = await http(SITE, "/api/orders", { jar: ua, method: "POST", body: { customer: CUSTOMER, items: [{ productId: first.id, qty: 1 }] } });
  await http(SITE, "/api/admin/products/" + first.id, { jar: admin, method: "PATCH", body: { price: first.price } });
  check("مبلغ بالای ۱۰۰ میلیون تومان با پیام رد می‌شود", big.status === 400 && big.json.error === "over-limit", big.json);

  /* ---------- 17: درگاه خاموش (بدون مرچنت‌کد) ---------- */
  server.kill();
  var server2 = startServer(PORT2, { ZARINPAL_MERCHANT: "" });
  await waitUp(SITE2);
  var offDenied = await http(SITE2, "/api/orders", { method: "POST", body: { customer: CUSTOMER, items: [ITEM] } });
  var offB = await buyer(SITE2);
  var off = await http(SITE2, "/api/orders", { jar: offB.jar, method: "POST", body: { customer: CUSTOMER, items: [ITEM] } });
  var offHealth = await http(SITE2, "/api/health");
  var offCb = await http(SITE2, SITE2 + "/api/payment/callback?Authority=" + authorityOf(o1.json.payUrl) + "&Status=OK");
  var offAgain = await http(SITE2, "/api/orders/" + off.json.orderCode + "/pay", { jar: offB.jar, method: "POST", body: {} });
  var stillPaid = await http(SITE2, "/api/orders/" + o1.json.orderCode);
  check(
    "درگاه غیرفعال: سفارشِ کاربرِ واردشده بدون پرداخت آنلاین ثبت می‌شود، هیچ برگشتی پرداخت‌شده نمی‌کند",
    offHealth.json.gateway === false && off.status === 200 && off.json.payUrl === null && offCb.location === "/?pay=failed" && offAgain.status === 503,
    { off: off.json, cb: offCb.location, again: offAgain.status }
  );
  check("درگاه غیرفعال: سفارش مهمان همچنان رد می‌شود", offDenied.status === 401 && !!offDenied.json && offDenied.json.error === "login-required", offDenied.json);
  check("همه‌ی سفارش‌های این اجرا در یک دیتابیس موقت ماندند (سرور دوم همان داده را می‌بیند)", stillPaid.json.status === "paid", stillPaid.json.status);

  /* ---------- 18: محافظ production ---------- */
  var prodRun = spawnSync(process.execPath, [path.join(ROOT, "server", "index.js")], {
    env: Object.assign({}, process.env, { DB_PATH: DB, NODE_ENV: "production", ZARINPAL_MERCHANT: MERCHANT, ZARINPAL_SANDBOX: "1" }),
    encoding: "utf8",
    timeout: 15000,
  });
  check("در production سندباکس بدون اجازه‌ی صریح بالا نمی‌آید", prodRun.status !== 0 && /ZARINPAL_SANDBOX=0/.test(prodRun.stderr), prodRun.status);

  var failed = results.filter(function (r) { return !r.ok; }).length;
  console.log("\n" + (results.length - failed) + "/" + results.length + " تست پرداخت پاس شد" + (failed ? " — " + failed + " ناموفق" : ""));
  finish(failed ? 1 : 0);
})().catch(function (e) {
  console.error("TEST ERROR:", e && e.stack || e);
  console.error(servers.map(function (s) { return s.log; }).join("\n---\n").slice(-2500));
  finish(2);
});

function finish(code) {
  servers.forEach(function (s) { try { s.kill(); } catch (e) {} });
  if (mockServer) mockServer.close();
  setTimeout(function () {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) {}
    process.exit(code);
  }, 400);
}
