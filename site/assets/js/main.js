/* ============================================================
   فضای خیال — اسکریپت اصلی
   ============================================================ */

/* ------------------------------------------------------------
   پیکربندی تماس — این مقادیر را بعد از دریافت شماره تماس تکمیل کنید:
   WHATSAPP_NUMBER : شماره بین‌المللی بدون + و بدون صفر ابتدای عدد
                     (مثال: 989121234567)
   PHONE_DISPLAY   : شماره‌ای که در صفحه نمایش داده می‌شود (مثال: ۰۹۱۲ ۱۲۳ ۴۵۶۷)
   ------------------------------------------------------------ */
const WHATSAPP_NUMBER = "";           // TODO: جایگزین کنید
const PHONE_DISPLAY  = "۰۹۱۲ ۰۰۰ ۰۰۰۰"; // TODO: جایگزین کنید

(function () {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- هدر: سایه هنگام اسکرول ---------- */
  const header = document.querySelector(".site-header");
  const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- منوی موبایل ---------- */
  const toggle = document.getElementById("navToggle");
  const mobileNav = document.getElementById("mobileNav");

  function setMenu(open) {
    toggle.setAttribute("aria-expanded", String(open));
    mobileNav.hidden = !open;
  }
  toggle.addEventListener("click", () => {
    setMenu(toggle.getAttribute("aria-expanded") !== "true");
  });
  mobileNav.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => setMenu(false))
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !mobileNav.hidden) setMenu(false);
  });

  /* ---------- اسکرول نرم لینک‌های داخلی (جایگزین scroll-behavior که با ScrollTrigger تداخل دارد) ---------- */
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const href = a.getAttribute("href");
      if (href.length < 2) return;
      const target = document.querySelector(href);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth" });
    });
  });

  /* ---------- انیمیشن ورود بخش‌ها ---------- */
  const revealEls = document.querySelectorAll(".reveal");
  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    revealEls.forEach((el) => el.classList.add("is-in"));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );
    revealEls.forEach((el) => io.observe(el));
  }

  /* ---------- تکمیل راه‌های تماس از پیکربندی ---------- */
  const phoneLink = document.getElementById("phoneLink");
  if (phoneLink && WHATSAPP_NUMBER) {
    phoneLink.textContent = PHONE_DISPLAY;
    phoneLink.href = `tel:+${WHATSAPP_NUMBER}`;
  }

  /* ---------- فرم مشاوره ---------- */
  const form = document.getElementById("consultForm");
  const status = document.getElementById("formStatus");

  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arDigits = "٠١٢٣٤٥٦٧٨٩";
  function toEnDigits(str) {
    return str.replace(/[۰-۹٠-٩]/g, (d) => {
      const i = faDigits.indexOf(d) !== -1 ? faDigits.indexOf(d) : arDigits.indexOf(d);
      return String(i);
    });
  }

  function setError(input, errEl, hasError) {
    input.closest(".field").classList.toggle("has-error", hasError);
    errEl.hidden = !hasError;
    input.setAttribute("aria-invalid", String(hasError));
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();

    const name = form.elements.name;
    const phone = form.elements.phone;
    const product = form.elements.product;
    const message = form.elements.message;
    const errName = document.getElementById("errName");
    const errPhone = document.getElementById("errPhone");

    const nameBad = name.value.trim().length < 2;
    const phoneDigits = toEnDigits(phone.value).replace(/\D/g, "");
    const phoneBad = !/^09\d{9}$/.test(phoneDigits);

    setError(name, errName, nameBad);
    setError(phone, errPhone, phoneBad);

    if (nameBad) { name.focus(); return; }
    if (phoneBad) { phone.focus(); return; }

    status.classList.remove("is-error", "is-success");

    if (WHATSAPP_NUMBER) {
      // ساخت پیام واتساپ با محتوای فرم
      const lines = [
        "درخواست مشاوره از وبسایت فضای خیال:",
        `نام: ${name.value.trim()}`,
        `تلفن: ${toEnDigits(phone.value).trim()}`,
        product.value ? `محصول: ${product.value}` : null,
        message.value.trim() ? `پیام: ${message.value.trim()}` : null,
      ].filter(Boolean);
      const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
      window.open(url, "_blank", "noopener");
      status.textContent = "درخواست شما آماده‌ی ارسال در واتساپ شد؛ اگر پنجره باز نشد، شماره‌ی تماس را بررسی کنید.";
      status.classList.add("is-success");
      form.reset();
    } else {
      status.textContent = "درخواست شما ثبت شد؛ به‌زودی برای مشاوره با شما تماس می‌گیریم.";
      status.classList.add("is-success");
      form.reset();
    }
  });

  /* ---------- «درخواست مشاوره» کارت‌ها: پرکردن خودکار فرم ---------- */
  const productSelect = document.getElementById("fProduct");
  const productMap = {
    "چراغ رومیزی عالم": "چراغ رومیزی و آباژور",
    "چراغ هوشمند": "چراغ رومیزی و آباژور",
    "چراغ شارژی شهرزاد": "چراغ رومیزی و آباژور",
    "جاشمعی و شمعدان": "جاشمعی و شمعدان",
    "شمع‌سوز و عودسوز عطار": "جاعودی",
    "عودسوز شمیم": "جاعودی",
  };
  document.querySelectorAll(".product-link[data-product]").forEach((link) => {
    link.addEventListener("click", () => {
      const title = link.dataset.product;
      const category = productMap[title];
      if (category) productSelect.value = category;
      const msg = document.getElementById("fMessage");
      if (msg && !msg.value) msg.value = `درباره‌ی «${title}» مشاوره می‌خواهم.`;
    });
  });
})();
