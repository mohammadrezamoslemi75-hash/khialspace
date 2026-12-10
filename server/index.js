/* =====================================================================
   فضای خیال — server/index.js
   سرور کامل: سایت استاتیک + پنل ادمین + API. اجرا: npm start
   ===================================================================== */
"use strict";

var path = require("path");

/* ‎.env همیشه از ریشه‌ی پروژه خوانده می‌شود (نه پوشه‌ی فعلیِ فراخوان) */
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

var express = require("express");
var session = require("express-session");
var rateLimit = require("express-rate-limit");

var db = require("./db"); /* اتصال + ساخت جداول */
var api = require("./routes/api");
var admin = require("./routes/admin");
var auth = require("./routes/auth");
var zarinpal = require("./lib/zarinpal");
var uploads = require("./lib/uploads");

var PORT = Number(process.env.PORT || 8043);
var HOST = process.env.HOST || "127.0.0.1"; /* روی هاست: HOST=0.0.0.0 */
var PROD = process.env.NODE_ENV === "production";
var ROOT = path.join(__dirname, "..");

/* در production سشن بدون راز مخفی شروع نمی‌شود */
if (PROD && !process.env.SESSION_SECRET) {
  console.error("SESSION_SECRET در .env اجباری است (production).");
  process.exit(1);
}
if (!process.env.ADMIN_PASS_HASH) {
  console.warn("هشدار: ADMIN_PASS_HASH خالی است — ورود به پنل ممکن نیست (npm run genhash).");
}
/* درگاه پرداخت: در production سندباکس یعنی سفارش بدون پولِ واقعی «پرداخت‌شده» می‌شود؛
   مگر صریحاً اجازه داده شود (ZARINPAL_ALLOW_SANDBOX=1، فقط برای سرور آزمایشی) */
if (zarinpal.enabled() && PROD && zarinpal.sandbox() && process.env.ZARINPAL_ALLOW_SANDBOX !== "1") {
  console.error("در production باید ZARINPAL_SANDBOX=0 باشد (سندباکس پول واقعی نمی‌گیرد).");
  process.exit(1);
}
if (zarinpal.enabled() && !zarinpal.merchantOk()) {
  console.warn("هشدار: ZARINPAL_MERCHANT شکل UUID ندارد — درگاه درخواست پرداخت را رد می‌کند.");
}

var app = express();

app.disable("x-powered-by");
/* پشت پروکسی/هاست، ip واقعی مشتری درست دیده شود (تعداد پرش‌ها؛ پیش‌فرض ۱) */
var hops = Number(process.env.TRUST_PROXY);
app.set("trust proxy", Number.isFinite(hops) ? hops : 1);

/* ---------- امنیت پایه ---------- */
app.use(function (req, res, next) {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "same-origin");
  res.set("X-Frame-Options", "SAMEORIGIN");
  next();
});

/* عکس‌هایی که از پنل آبار شده‌اند: نام فایل تصادفی و برای همیشه ثابت است، پس
   کشِ بلندمدت درست است. (پیش از no-store عمومی نصب می‌شود تا سرآمد کشِ خودش بماند) */
app.use("/uploads", express.static(uploads.DIR, { maxAge: "30d", immutable: true, index: false }));

/* no-store برای همه‌ی پاسخ‌های سایت/ادمین — کش مرورگر بایت کهنه ندهد */
app.use(function (req, res, next) {
  if (req.path.indexOf("/api/") !== 0) {
    res.set("Cache-Control", "no-cache, no-store, must-revalidate");
  }
  next();
});

/* آبارِ عکس در پنل بدنه‌ی بزرگ‌تر دارد (عکس به‌صورت base64). محدودیت نرخ و سقفِ
   بزرگ‌تر فقط برای همین مسیر و پیش از سقفِ عمومی نصب می‌شوند */
app.use(
  "/api/admin/upload",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 80, standardHeaders: true, legacyHeaders: false, message: { error: "rate-limited", message: "آبارهای زیاد — چند دقیقه صبر کنید." } })
);
app.use("/api/admin/upload", express.json({ limit: "12mb" }));
app.use(express.json({ limit: "64kb" }));

/* سشن: پنل ادمین + حساب مشتری */
app.use(
  session({
    name: "khial.sid",
    secret: process.env.SESSION_SECRET || "dev-only-secret",
    resave: false,
    saveUninitialized: false,
    /* auto: پشت پروکسیِ https کوکی secure می‌شود؛ روی http لوکال نه */
    cookie: { httpOnly: true, sameSite: "lax", secure: "auto", maxAge: 1000 * 60 * 60 * 8 }, /* ۸ ساعت */
  })
);

/* ---------- محدودیت نرخ ----------
   لوکال‌هاست همه‌ی درخواست‌ها را از یک IP می‌بیند، پس سقف‌ها برای توسعه
   گذرا بالا گرفته شده‌اند؛ روی هاست پشت پروکسی هر مشتری IP خودش را دارد. */
var tooMany = function (msg) {
  return rateLimit({ windowMs: 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false, message: { error: "rate-limited", message: msg } });
};
app.use("/api/admin/login", rateLimit({ windowMs: 5 * 60 * 1000, max: 25, standardHeaders: true, legacyHeaders: false, message: { error: "rate-limited", message: "تلاش‌های زیاد — چند دقیقه صبر کنید." } }));
app.use("/api/orders", tooMany("درخواست‌های زیاد — یک دقیقه صبر کنید و دوباره امتحان کنید."));
/* حساب مشتری: جلوی حدس‌زدن رمز و انبوه‌سازی حساب */
app.use(
  "/api/auth/login",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false, message: { error: "rate-limited", message: "تلاش‌های زیاد — چند دقیقه صبر کنید و دوباره امتحان کنید." } })
);
app.use(
  "/api/auth/register",
  rateLimit({ windowMs: 60 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false, message: { error: "rate-limited", message: "ثبت‌نام‌های زیاد از این نشانی — کمی بعد دوباره امتحان کنید." } })
);

/* ---------- API ---------- */
app.use("/api/auth", auth);
app.use("/api", api);
app.use("/api/admin", admin);
app.use("/api", function (req, res) {
  res.status(404).json({ error: "not-found" });
});

/* ---------- استاتیک: سایت + پنل ---------- */
app.use("/admin", express.static(path.join(ROOT, "admin")));
app.use(express.static(path.join(ROOT, "site-v2")));

/* مسیر بدون پسوند → صفحه‌ی اصلی (سایت تک‌صفحه است)؛
   مسیر با پسوندِ فایل که پیدا نشد = دارایی گمشده → ۴۰۴ واقعی */
app.get("*", function (req, res, next) {
  if (/\.[a-z0-9]{2,8}$/i.test(req.path)) return res.status(404).send("پیدا نشد");
  res.sendFile(path.join(ROOT, "site-v2", "index.html"), function (err) {
    if (err) next(err);
  });
});

/* ---------- خطاها: برای API همیشه JSON، بدون جزئیات داخلی ---------- */
app.use(function (err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ error: "bad-json", message: "بدنه‌ی درخواست معتبر نیست" });
  }
  if (err && err.type === "entity.too.large") {
    return res.status(413).json({ error: "too-large", message: "درخواست بیش از حد بزرگ است" });
  }
  console.error(err);
  res.status(err.status || 500).json({ error: "server-error", message: "خطای سرور — دوباره تلاش کنید" });
});

/* اجرای مستقیم (npm start) همین‌جا روی پورت گوش می‌دهد. روی هاستی که سرور را
   Passenger اجرا می‌کند (cPanel «Setup Node.js Application»)، فایل app.js در ریشه
   همین app را در اختیار Passenger می‌گذارد و خودِ Passenger پشت درگاه می‌نشیند. */
if (require.main === module) {
  app.listen(PORT, HOST, function () {
    console.log(
      "فضای خیال روی http://" + HOST + ":" + PORT + " — پنل: /admin — درگاه: " +
        (zarinpal.enabled() ? (zarinpal.sandbox() ? "زرین‌پال سندباکس (آزمایشی)" : "زرین‌پال واقعی") : "خاموش (سفارش بدون پرداخت آنلاین ثبت می‌شود)")
    );
  });
}
module.exports = app;
