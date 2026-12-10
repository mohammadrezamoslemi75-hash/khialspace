/* =====================================================================
   فضای خیال — server/lib/uploads.js
   عکس‌هایی که از پنل آبار می‌شوند (عکس محصول و رنگ‌بندی).
   نوع واقعی فایل از روی بایت‌های آغازین تشخیص داده می‌شود، نه از چیزی که
   مرورگر گفته است — فقط JPEG / PNG / WebP؛ SVG و هر چیزِ دیگر (حتی با
   پسوندِ عکس) رد می‌شود. نام فایل را سرور می‌سازد (تصادفی) و نشانی‌اش
   برای همیشه ثابت است، پس کش‌شدنِ بلندمدت درست است.
   ===================================================================== */
"use strict";

var path = require("path");
var fs = require("fs");
var crypto = require("crypto");

/* UPLOAD_DIR فقط برای تست (پوشه‌ی جداست)؛ پیش‌فرض data/uploads */
var DIR = process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(__dirname, "..", "..", "data", "uploads");
var MAX_BYTES = 8 * 1024 * 1024; /* سقف هر عکس */

function kindOf(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { type: "jpeg", ext: "jpg" };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { type: "png", ext: "png" };
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") {
    return { type: "webp", ext: "webp" };
  }
  return null;
}

/* ذخیره‌ی عکس: {ok, url} یا {err} */
function save(buf) {
  var kind = kindOf(buf);
  if (!kind) return { err: "فقط عکس JPEG، PNG یا WebP قبول است" };
  if (buf.length > MAX_BYTES) return { err: "عکس بزرگ‌تر از ۸ مگابایت است" };
  fs.mkdirSync(DIR, { recursive: true });
  var name = crypto.randomBytes(8).toString("hex") + "." + kind.ext;
  fs.writeFileSync(path.join(DIR, name), buf);
  return { ok: true, url: "/uploads/" + name };
}

module.exports = { DIR: DIR, MAX_BYTES: MAX_BYTES, save: save };
