/* =====================================================================
   فضای خیال — server/lib/users.js
   کاربرِ واردشده از روی سشن + شکل عمومیِ مشخصات (بدون هش رمز).
   ===================================================================== */
"use strict";

var crypto = require("crypto");
var db = require("../db");

/* کاربرِ صاحب این سشن. اگر حساب پاک شده باشد یا رمز بعد از ورود عوض شده باشد
   (token سشن با token حساب نمی‌خواند) null */
function currentUser(req) {
  var s = req.session;
  if (!s || !s.userId || !s.userToken) return null;
  var row = db.prepare("SELECT * FROM users WHERE id = ?").get(s.userId);
  if (!row || row.token !== s.userToken) return null;
  return row;
}

/* آنچه به خودِ کاربر دیده می‌شود — هرگز هش رمز و token */
function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    province: row.province || "",
    city: row.city || "",
    postalCode: row.postal_code || "",
    createdAt: row.created_at,
  };
}

/* نشانه‌ی سشن‌ها؛ با هر تغییر رمز تازه می‌شود */
function newToken() {
  return crypto.randomBytes(24).toString("hex");
}

module.exports = { currentUser: currentUser, publicUser: publicUser, newToken: newToken };
