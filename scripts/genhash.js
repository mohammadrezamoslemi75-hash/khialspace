/* =====================================================================
   فضای خیال — scripts/genhash.js
   ساختن هش bcrypt از رمز ادمین برای گذاشتن در .env (ADMIN_PASS_HASH).
   اجرا: npm run genhash -- "رمز جدید"
   ===================================================================== */
"use strict";

var bcrypt = require("bcryptjs");

var pass = process.argv[2];
if (!pass) {
  console.error('استفاده: npm run genhash -- "رمز جدید"   (حداقل ۸ نویسه)');
  process.exit(1);
}
if (String(pass).length < 8) {
  console.error("رمز باید حداقل ۸ نویسه باشد.");
  process.exit(1);
}
console.log("این خط را در .env بگذارید:\n");
console.log("ADMIN_PASS_HASH=" + bcrypt.hashSync(String(pass), 10));
