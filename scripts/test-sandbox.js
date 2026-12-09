// آزمون سرتاسری با سندباکس واقعی زرین‌پال (بدون پول) — روی دیتابیس موقت.
// اجرا: npm run test:sandbox -- <مرچنت‌کد سندباکس>
// سندباکس هر UUID معتبر را قبول می‌کند (مثلاً خروجیِ uuidgen) و پول واقعی در کار نیست.
// آزمون روی دیتابیس موقت و پورت ۸۰۹۶ اجرا می‌شود؛ دیتابیس اصلی و فایل ‎.env دست نمی‌خورند.
// نشان می‌دهد این ماشین به زرین‌پال می‌رسد و مسیر کامل
// (ثبت سفارش → صفحه‌ی پرداخت → برگشت → تأیید → رسید) کار می‌کند.
const { spawnSync, spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const bcrypt = require("bcryptjs");

const MERCHANT = (process.argv[2] || "").trim();
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(MERCHANT)) {
  console.error("استفاده: npm run test:sandbox -- <مرچنت‌کد سندباکس>");
  process.exit(2);
}

const ROOT = path.join(__dirname, "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "khial-sbx-"));
const DB = path.join(dir, "sbx.db");
const PORT = 8096, SITE = "http://127.0.0.1:" + PORT;
const ADMIN = { user: "admin", pass: "sbx-pass-1404" };
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? "PASS  " : "FAIL  ") + name + (ok ? "" : "   → " + JSON.stringify(detail))); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// مرورگر ساده با ظرف کوکی: ریدایرکت‌ها را خودمان دنبال می‌کنیم
async function browse(url, jar, stopAt) {
  let res, hops = 0;
  const cookies = [];
  while (hops < 10) {
    res = await fetch(url, { redirect: "manual", headers: cookies.length ? { Cookie: cookies.join("; ") } : {} });
    for (const c of res.headers.getSetCookie ? res.headers.getSetCookie() : []) cookies.push(c.split(";")[0]);
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      url = new URL(loc, url).href;
      if (stopAt && url.indexOf(stopAt) === 0) return { stopped: url, status: res.status };
      hops++;
      continue;
    }
    return { url, status: res.status, text: hops === 0 && !stopAt ? await res.text() : "", final: await res.text().catch(() => "") };
  }
  throw new Error("too many redirects");
}

(async () => {
  const seed = spawnSync(process.execPath, [path.join(ROOT, "scripts", "seed.js")], { env: { ...process.env, DB_PATH: DB }, stdio: "pipe" });
  if (seed.status !== 0) throw new Error("seed failed " + seed.stderr);
  /* محیط این نمونه کاملاً مستقل است: نشانیِ برگشت و اجازه‌ی سندباکس صریح داده می‌شود تا
     حتی روی هاستی که ‎.env آن NODE_ENV=production و نشانی عمومی دارد، برگشتِ درگاه به همین
     نمونه‌ی آزمایشی بیاید (نه سایت واقعی) و سرور با خطای «سندباکس در production» بالا نرود */
  const srv = spawn(process.execPath, [path.join(ROOT, "server", "index.js")], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, DB_PATH: DB, PORT: String(PORT), HOST: "127.0.0.1", ADMIN_USER: ADMIN.user, ADMIN_PASS_HASH: bcrypt.hashSync(ADMIN.pass, 10), SESSION_SECRET: "sbx-secret", ZARINPAL_MERCHANT: MERCHANT, ZARINPAL_SANDBOX: "1", ZARINPAL_ALLOW_SANDBOX: "1", PUBLIC_URL: SITE },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  srv.stdout.on("data", (d) => (log += d)); srv.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 80; i++) { try { if ((await fetch(SITE + "/api/health")).status === 200) break; } catch (e) {} await sleep(150); }
  console.log("server:", log.trim().split("\n").pop());

  const admin = {};
  const post = (p, body, jar) => fetch(SITE + p, { method: "POST", headers: { "Content-Type": "application/json", Cookie: jar && jar.cookie || "" }, body: JSON.stringify(body) }).then(async (r) => { const sc = r.headers.getSetCookie(); if (jar && sc[0]) jar.cookie = sc[0].split(";")[0]; return { status: r.status, json: await r.json().catch(() => ({})) }; });
  await post("/api/admin/login", ADMIN, admin);
  const order = () => post("/api/orders", { customer: { name: "خریدار سندباکس", phone: "09120000009", address: "تهران، آزمایش سندباکس ۱", email: "" }, items: [{ productId: "candles", variantKey: "", qty: 1 }] });
  const row = async (code) => (await (await fetch(SITE + "/api/admin/orders?q=" + code, { headers: { Cookie: admin.cookie } })).json())[0];
  const startLink = async (payUrl, kind) => { const page = await (await fetch(payUrl)).text(); const re = /href="([^"]*\?status=(OK|NOK))"/g; let m, hit = null; while ((m = re.exec(page))) if (m[2] === kind) { hit = m[1]; break; } if (!hit) throw new Error("sandbox page has no " + kind + " link: " + page.slice(0, 300)); return hit.replace(/&amp;/g, "&"); };

  // 1) پرداخت موفق
  const o1 = await order();
  const isSbx = /^https:\/\/sandbox\.zarinpal\.com\/pg\/StartPay\/S/.test(o1.json.payUrl);
  const okLink = await startLink(o1.json.payUrl, "OK");
  const end1 = await browse(okLink, []);
  const r1 = await row(o1.json.orderCode);
  check("سفارش → نشانی پرداخت از سندباکس واقعی", isSbx, o1.json);
  check("پرداخت آزمایشی موفق → برگشت به سایت با رسید", /\/\?pay=ok&order=KH-/.test(end1.url) && /[?&]ref=\d+/.test(end1.url), end1.url);
  check("سفارش در دیتابیس پرداخت‌شده + رسید + کارت ماسک‌شده", r1.status === "paid" && /^\d+$/.test(r1.paymentRef) && r1.payments[0].status === "paid" && /\*{4,}/.test(r1.payments[0].card_pan), { s: r1.status, ref: r1.paymentRef, p: r1.payments[0] });
  console.log("      رسید زرین‌پال:", r1.paymentRef, "| کارت:", r1.payments[0].card_pan, "| زمان:", r1.paidAt);

  // 2) لغو
  const o2 = await order();
  const nokLink = await startLink(o2.json.payUrl, "NOK");
  const end2 = await browse(nokLink, []);
  const r2 = await row(o2.json.orderCode);
  check("لغو در درگاه → سفارش در انتظار می‌ماند", /pay=canceled&order=/.test(end2.url) && r2.status === "pending", { url: end2.url, s: r2.status });

  // 3) پرداخت مجدد و پرداخت
  const jar = {};
  const o3 = await post("/api/orders", { customer: { name: "خریدار سندباکس", phone: "09120000009", address: "تهران، آزمایش سندباکس ۲", email: "" }, items: [{ productId: "candles", variantKey: "", qty: 1 }] }, jar);
  const again = await post("/api/orders/" + o3.json.orderCode + "/pay", {}, jar);
  const end3 = await browse(await startLink(again.json.payUrl, "OK"), []);
  const r3 = await row(o3.json.orderCode);
  check("پرداخت مجدد با authority تازه → پرداخت موفق", again.status === 200 && /pay=ok/.test(end3.url) && r3.status === "paid" && r3.payments.length === 2, { again: again.status, url: end3.url, n: r3.payments.length });

  // 4) پرداخت انجام شد ولی برگشت به سایت نرسید (لینک تا مرز سایت دنبال می‌شود، نه بیشتر)
  const o4 = await order();
  const ok4 = await startLink(o4.json.payUrl, "OK");
  const stop = await browse(ok4, [], SITE + "/api/payment/callback");
  const before = await row(o4.json.orderCode);
  const sync = await post("/api/admin/payments/sync", {}, admin);
  const after = await row(o4.json.orderCode);
  check("پرداختِ بی‌برگشت در سندباکس ثبت شده ولی سفارش هنوز در انتظار است", stop.stopped && before.status === "pending", { stopped: !!stop.stopped, s: before.status });
  /* سندباکس برای «تأییدنشده‌ها» داده‌ی نمونه‌ی ثابت برمی‌گرداند (نه تراکنش‌های همین مرچنت)؛
     پس این‌جا فقط بررسی می‌شود که فهرست واقعی بدون خطا خوانده می‌شود و authority ناشناس نادیده گرفته می‌شود.
     خودِ منطق تأیید در scripts/test-payment.js با درگاه آزمایشی آزموده شده است. */
  check("فهرست واقعی «تأییدنشده‌ها» خوانده می‌شود و authority ناشناس نادیده گرفته می‌شود", sync.status === 200 && sync.json.checked > 0 && sync.json.applied.length === 0 && after.status === "pending", { sync: sync.json, s: after.status });

  // 5) لینک پرداخت از پنل
  const o5 = await order();
  const link = await post("/api/admin/orders/" + (await row(o5.json.orderCode)).id + "/pay-link", {}, admin);
  const end5 = await browse(await startLink(link.json.payUrl, "OK"), []);
  check("لینک پرداختِ پنل → پرداخت موفق", link.status === 200 && /pay=ok/.test(end5.url) && (await row(o5.json.orderCode)).status === "paid", { link: link.status, url: end5.url });

  const failed = results.filter((x) => !x).length;
  console.log("\n" + (results.length - failed) + "/" + results.length + " آزمونِ سندباکس واقعی پاس شد");
  srv.kill();
  setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} process.exit(failed ? 1 : 0); }, 500);
})().catch((e) => { console.error("SBX TEST ERROR:", e && e.stack || e); process.exit(2); });
