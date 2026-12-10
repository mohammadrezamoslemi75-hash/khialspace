#!/bin/bash
# بک‌آپ فروشگاه فضای خیال: دیتابیس + عکس‌هایی که از پنل آبار شده‌اند (data/uploads)
# اجرا: npm run backup
set -e
cd "$(dirname "$0")/.."
mkdir -p backups
STAMP="$(date +%Y-%m-%d-%H%M)"
OUT="backups/khial-$STAMP.db"

# از API بک‌آپ خودِ SQLite استفاده می‌شود: حتی وقتی سرور مشغول نوشتن است یک
# کپی سازگار می‌دهد (کپی ساده‌ی فایل در حالت WAL می‌تواند ناقص باشد)
sqlite3 data/khial.db ".backup '$OUT'"

# بک‌آپ یک فایل مستقل است: حالت WAL که از دیتابیس اصلی به ارث رسیده به حالت
# عادی برمی‌گردد، وگرنه فایل‌های جانبی (-wal/-shm) کنارش می‌ماند و کپیِ کردنِ
# فقط همان یک فایل هنگام بازیابی می‌تواند ناقص باشد
sqlite3 "$OUT" 'PRAGMA journal_mode=DELETE;' >/dev/null
rm -f "$OUT-wal" "$OUT-shm"

# سلامت فایل بک‌آپ بررسی می‌شود؛ بک‌آپ خراب با خطا اعلام می‌شود
if [ "$(sqlite3 "$OUT" 'PRAGMA integrity_check;')" != "ok" ]; then
  echo "بک‌آپ سالم نیست!" >&2
  exit 1
fi
[ -d data/uploads ] && tar -czf "backups/khial-$STAMP-uploads.tar.gz" data/uploads

# فقط ۲۰ بک‌آپ آخر نگه داشته می‌شود (همراه با فایل‌های جانبی و بسته‌ی آپلود همان زمان)
ls -1t backups/khial-*.db 2>/dev/null | tail -n +21 | while read -r old; do
  rm -f "$old" "$old-wal" "$old-shm" "${old%.db}-uploads.tar.gz"
done
echo "بک‌آپ ساخته شد: $OUT"
