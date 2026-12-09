#!/bin/bash
# بسته‌ی نصب روی سرور: فقط فایل‌های اجرای سایت + پنل + API (به‌همراه وابستگی‌ها).
# رازها (.env)، دیتابیس (data/)، بک‌آپ‌ها و فایل‌های شخصی هرگز وارد بسته نمی‌شوند.
# اجرا: bash scripts/pack.sh   ← خروجی: deploy/khial-site.tar.gz
set -e
cd "$(dirname "$0")/.."
OUT="deploy/khial-site.tar.gz"
# فقط این‌ها می‌روند؛ وابستگی‌ها خالص JS هستند و روی سرور npm لازم نیست
ITEMS=(app.js package.json package-lock.json .env.example server admin site-v2 scripts node_modules)

# هر موردِ لازم باید موجود باشد؛ کمبود یعنی بسته‌ی ناقص
for f in "${ITEMS[@]}"; do
  [ -e "$f" ] || { echo "موجود نیست: $f" >&2; exit 1; }
done
mkdir -p deploy
rm -f "$OUT"

# روی macOS فراداده‌ی خودش (فایل‌های ._* و xattr) وارد بسته نشود
TAR_ARGS=(--exclude .DS_Store)
if tar --version 2>/dev/null | grep -q bsdtar; then
  TAR_ARGS+=(--no-xattr --no-mac-metadata)
fi
COPYFILE_DISABLE=1 tar -czf "$OUT" "${TAR_ARGS[@]}" "${ITEMS[@]}"

# محک پایانی: اگر چیزی از فایل‌های ممنوعه در بسته باشد، بسته ساخته‌شده پاک می‌شود
if tar -tzf "$OUT" | grep -Eq '(^|/)\.env$|(^|/)(data|backups)/|\.db(-wal|-shm)?$|(^|/)\._|DS_Store'; then
  echo "بسته فایل ممنوعه (راز/دیتابیس/بک‌آپ) دارد — حذف شد." >&2
  rm -f "$OUT"
  exit 1
fi
echo "بسته ساخته شد: $OUT ($(du -h "$OUT" | cut -f1))"
echo "آپلود: scp \"$PWD/$OUT\" USER@SERVER:~/"
