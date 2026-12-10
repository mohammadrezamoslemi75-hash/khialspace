/* =====================================================================
   فضای خیال — server/routes/auth.js
   حساب مشتری: ثبت‌نام، ورود/خروج، مشخصات، تغییر رمز، سفارش‌های من.
   رمز با bcrypt (ناهمگام — حلقه‌ی رویداد بلاک نمی‌شود) نگه داشته می‌شود و هرگز
   به کلاینت برنمی‌گردد. سشن با هر ورود تازه می‌شود و ۳۰ روز می‌ماند.
   ===================================================================== */
"use strict";

var express = require("express");
var bcrypt = require("bcryptjs");
var { z } = require("zod");
var db = require("../db");
var norm = require("../lib/normalize");
var address = require("../lib/address");
var users = require("../lib/users");

var router = express.Router();

var COST = 10;
var REMEMBER_MS = 1000 * 60 * 60 * 24 * 30; /* حساب مشتری ۳۰ روز یادش می‌ماند */
/* وقتی حساب پیدا نمی‌شود با این هش مقایسه می‌شود تا زمان پاسخ لو ندهد که
   نام کاربری/شماره‌ای ثبت شده است یا نه */
var DUMMY_HASH = bcrypt.hashSync("not-a-real-password", COST);

/* حروف فارسی/انگلیسی، عدد، _ و . — بدون فاصله */
var USERNAME_RE = /^[a-z0-9_.\u0621-\u063A\u0641-\u0648\u067E\u0686\u0698\u06A9\u06AF\u06CC]{3,32}$/;
var USERNAME_HAS_LETTER = /[a-z\u0621-\u063A\u0641-\u0648\u067E\u0686\u0698\u06A9\u06AF\u06CC]/;
var USERNAME_MSG = "نام کاربری باید ۳ تا ۳۲ نویسه باشد: حروف فارسی/انگلیسی، عدد، _ و . — و حداقل یک حرف";
/* نام‌هایی که به فروشگاه شبیه‌اند آزاد نیستند (جلوی جعل هویت) */
var RESERVED = ["admin", "administrator", "root", "support", "manager", "sales", "help", "khial", "khialspace", "فضایخیال"];
/* رایج‌ترین رمزها قبول نمی‌شوند */
var COMMON_PASSWORDS = [
  "12345678", "123456789", "1234567890", "password", "password1", "qwertyuiop", "qwerty123",
  "11111111", "00000000", "12312312", "abcdefgh", "aaaaaaaa", "987654321", "iloveyou", "123456789a",
];

var profileFields = {
  name: z.string().trim().min(3, "نام کوتاه است").max(80, "نام بلند است"),
  phone: z
    .string()
    .trim()
    .max(30, "شماره تماس نامعتبر")
    .refine(function (v) { return !!norm.canonicalPhone(v); }, "شماره موبایل معتبر نیست"),
  /* ایمیل و آدرس اختیاری‌اند: نبودنِشان یعنی خالی */
  email: z
    .string()
    .trim()
    .max(120, "ایمیل بلند است")
    .refine(function (v) { return v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }, "ایمیل نامعتبر")
    .optional()
    .default(""),
  address: z.string().trim().max(500, "آدرس بلند است").optional().default(""),
  /* آدرس ساخت‌یافته (اختیاری): استان/شهر/کد پستی — همان قاعده‌ی ثبت سفارش */
  province: address.optional.province,
  city: address.optional.city,
  postalCode: address.optional.postalCode,
};
var profileSchema = z.object(profileFields);
var registerSchema = z.object(
  Object.assign({}, profileFields, {
    username: z
      .string()
      .trim()
      .max(40, USERNAME_MSG)
      .refine(function (v) {
        var u = norm.normalizeUsername(v);
        return USERNAME_RE.test(u) && USERNAME_HAS_LETTER.test(u);
      }, USERNAME_MSG),
    password: z.string().max(200, "رمز عبور بیش از حد بلند است"),
  })
);

/* رمز: حداقل ۸ نویسه، حداکثر ۷۲ بایت (سقف bcrypt)، نه رایج و نه همان نام کاربری.
   مشکل را برمی‌گرداند یا null */
function passwordProblem(pw, username) {
  if (pw.length < 8) return "رمز عبور باید حداقل ۸ نویسه باشد";
  if (pw.length > 64 || Buffer.byteLength(pw, "utf8") > 72) return "رمز عبور بیش از حد بلند است";
  if (pw === username) return "رمز عبور نباید همان نام کاربری باشد";
  if (COMMON_PASSWORDS.indexOf(pw.toLowerCase()) !== -1) return "این رمز خیلی رایج است؛ رمز دیگری انتخاب کنید";
  return null;
}

function firstIssue(parsed) {
  return parsed.error.issues && parsed.error.issues[0] ? parsed.error.issues[0].message : "داده نامعتبر";
}
function badRequest(res, message) {
  res.status(400).json({ error: "bad-request", message: message });
}
function fail(res, next) {
  return function (err) {
    if (res.headersSent) return next(err);
    console.error("auth error:", err && err.message);
    res.status(500).json({ error: "server-error", message: "خطای سرور — دوباره تلاش کنید" });
  };
}

/* ورود به حساب: سشن تازه (شناسه‌ی قبلی اعتبار ندارد). سشنِ پنل ادمین در همان
   مرورگر دست‌نخورده می‌ماند */
function signIn(req, res, row) {
  var wasAdmin = !!(req.session && req.session.admin);
  req.session.regenerate(function (err) {
    if (err) return res.status(500).json({ error: "server-error", message: "خطای سرور — دوباره تلاش کنید" });
    if (wasAdmin) req.session.admin = true;
    req.session.userId = row.id;
    req.session.userToken = row.token;
    req.session.cookie.maxAge = REMEMBER_MS;
    res.set("Cache-Control", "no-store");
    res.json({ user: users.publicUser(row) });
  });
}

function requireUser(req, res, next) {
  if (users.currentUser(req)) return next();
  res.status(401).json({ error: "unauthorized", message: "برای این کار باید وارد حساب شوید" });
}

/* ---------- ثبت‌نام ---------- */
router.post("/register", function (req, res, next) {
  var parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, firstIssue(parsed));
  var d = parsed.data;
  var username = norm.normalizeUsername(d.username);
  var pass = norm.normalizeCreds(d.password).slice(0, 200);
  var problem = passwordProblem(pass, username);
  if (problem) return badRequest(res, problem);
  if (RESERVED.indexOf(username) !== -1) {
    return res.status(409).json({ error: "username-taken", message: "این نام کاربری در دسترس نیست" });
  }
  var phone = norm.canonicalPhone(d.phone);

  bcrypt
    .hash(pass, COST)
    .then(function (hash) {
      if (db.prepare("SELECT 1 AS x FROM users WHERE username = ?").get(username)) {
        return res.status(409).json({ error: "username-taken", message: "این نام کاربری قبلاً گرفته شده است" });
      }
      if (db.prepare("SELECT 1 AS x FROM users WHERE phone = ?").get(phone)) {
        return res.status(409).json({ error: "phone-taken", message: "این شماره تماس با یک حساب دیگر ثبت شده است؛ با آن وارد شوید" });
      }
      var id;
      try {
        var r = db
          .prepare("INSERT INTO users (username, pass_hash, token, name, phone, email, address, province, city, postal_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .run(username, hash, users.newToken(), d.name, phone, d.email, d.address, d.province, d.city, d.postalCode);
        id = Number(r.lastInsertRowid);
      } catch (e) {
        /* دو درخواست هم‌زمان با یک نام/شماره: دومی این‌جا رد می‌شود */
        var which = db.prepare("SELECT 1 AS x FROM users WHERE username = ?").get(username) ? "username-taken" : "phone-taken";
        return res.status(409).json({ error: which, message: "این نام کاربری یا شماره تماس همین حالا ثبت شد" });
      }
      signIn(req, res, db.prepare("SELECT * FROM users WHERE id = ?").get(id));
    })
    .catch(fail(res, next));
});

/* ---------- ورود / خروج ---------- */
router.post("/login", function (req, res, next) {
  var b = req.body && typeof req.body === "object" ? req.body : {};
  /* با نام کاربری یا شماره تماس — هر دو با ارقام فارسی هم پذیرفته می‌شود */
  var key = norm.normalizeUsername(String(b.user == null ? "" : b.user)).slice(0, 40);
  var pass = norm.normalizeCreds(String(b.pass == null ? "" : b.pass)).slice(0, 200);
  var phone = norm.canonicalPhone(key);
  var row = phone
    ? db.prepare("SELECT * FROM users WHERE phone = ?").get(phone)
    : db.prepare("SELECT * FROM users WHERE username = ?").get(key);

  bcrypt
    .compare(pass, row ? row.pass_hash : DUMMY_HASH)
    .then(function (ok) {
      if (!row || !ok) return res.status(401).json({ error: "wrong-credentials", message: "نام کاربری/شماره تماس یا رمز عبور درست نیست" });
      signIn(req, res, row);
    })
    .catch(fail(res, next));
});

router.post("/logout", function (req, res) {
  var wasAdmin = !!(req.session && req.session.admin);
  /* سشن ادمینِ همان مرورگر می‌ماند؛ فقط حساب مشتری بسته می‌شود */
  req.session.regenerate(function () {
    if (wasAdmin) req.session.admin = true;
    res.set("Cache-Control", "no-store");
    res.json({ ok: true });
  });
});

/* ---------- مشخصات ---------- */
router.get("/me", function (req, res) {
  var u = users.currentUser(req);
  res.set("Cache-Control", "no-store");
  res.json({ user: u ? users.publicUser(u) : null });
});

router.patch("/me", requireUser, function (req, res) {
  var u = users.currentUser(req);
  var parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, firstIssue(parsed));
  var d = parsed.data;
  var phone = norm.canonicalPhone(d.phone);
  var other = db.prepare("SELECT 1 AS x FROM users WHERE phone = ? AND id != ?").get(phone, u.id);
  if (other) return res.status(409).json({ error: "phone-taken", message: "این شماره تماس با یک حساب دیگر ثبت شده است" });
  db.prepare("UPDATE users SET name = ?, phone = ?, email = ?, address = ?, province = ?, city = ?, postal_code = ? WHERE id = ?")
    .run(d.name, phone, d.email, d.address, d.province, d.city, d.postalCode, u.id);
  res.set("Cache-Control", "no-store");
  res.json({ user: users.publicUser(users.currentUser(req)) });
});

/* ---------- تغییر رمز ---------- */
router.post("/password", requireUser, function (req, res, next) {
  var u = users.currentUser(req);
  var b = req.body && typeof req.body === "object" ? req.body : {};
  var cur = norm.normalizeCreds(String(b.current == null ? "" : b.current)).slice(0, 200);
  var nextPass = norm.normalizeCreds(String(b.next == null ? "" : b.next)).slice(0, 200);
  var problem = passwordProblem(nextPass, u.username);
  if (problem) return badRequest(res, problem);

  bcrypt
    .compare(cur, u.pass_hash)
    .then(function (ok) {
      if (!ok) return res.status(400).json({ error: "wrong-password", message: "رمز فعلی درست نیست" });
      return bcrypt.hash(nextPass, COST).then(function (hash) {
        var token = users.newToken();
        db.prepare("UPDATE users SET pass_hash = ?, token = ? WHERE id = ?").run(hash, token, u.id);
        /* این دستگاه واردشده می‌ماند؛ سشن‌های دیگرِ همین حساب باطل می‌شوند */
        req.session.userToken = token;
        res.set("Cache-Control", "no-store");
        res.json({ ok: true });
      });
    })
    .catch(fail(res, next));
});

/* ---------- سفارش‌های من (فقط سفارش‌هایی که با همین حساب ثبت شده‌اند) ---------- */
router.get("/orders", requireUser, function (req, res) {
  var rows = db
    .prepare("SELECT id, code, total, status, created_at FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50")
    .all(req.session.userId);
  var items = db.prepare("SELECT name_snapshot, qty FROM order_items WHERE order_id = ?");
  res.set("Cache-Control", "no-store");
  res.json(
    rows.map(function (o) {
      return {
        code: o.code,
        total: o.total,
        status: o.status,
        createdAt: o.created_at,
        items: items.all(o.id).map(function (it) { return { name: it.name_snapshot, qty: it.qty }; }),
      };
    })
  );
});

module.exports = router;
