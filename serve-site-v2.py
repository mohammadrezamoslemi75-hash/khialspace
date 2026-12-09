#!/usr/bin/bin/python3
"""سرور محلی site-v2 با هدرهای no-store.

مرورگر داخلی (IAB) کش صفحه‌بارگذاری دارد که حتی بعد از رفرش می‌تواند بایت‌های
کهنه بدهد (کش روی مسیر فایل کلید می‌خورد، نه روی کوئری ?v=). این هدرها هر بار
fetch تازه را اجباری می‌کنند. اجرا: python3 serve-site-v2.py [port]  (پیش‌فرض 8043)
"""
import http.server
import os
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site-v2")


class NoStoreHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8043
    os.chdir(ROOT)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), NoStoreHandler)
    print("serving %s on http://127.0.0.1:%d (no-store)" % (ROOT, port), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
