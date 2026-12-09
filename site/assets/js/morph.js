/* ============================================================
   فضای خیال — انیمیشن مورف تصاویر
   بازنویسی بومی کامپوننت scroll-morph-hero برای سایت استاتیک:
   کارت‌های عکس محصول از پراکندگی → خط → دایره → قوس پایین
   می‌رسند و همه‌ی فازها با اسکرول (بدون هجیم‌کردن چرخ موس)
   جلو و عقب می‌روند.
   ============================================================ */
(function () {
  "use strict";

  const section = document.getElementById("showcase");
  const cardsWrap = document.getElementById("morphCards");
  const intro = document.getElementById("morphIntro");
  const content = document.getElementById("morphContent");
  if (!section || !cardsWrap) return;

  /* ---------- تصاویر محصولات — همه محلی ---------- */
  const P = "assets/img/";
  const ITEMS = [
    [P + "product-aalam.jpg", "چراغ رومیزی عالم"],
    [P + "product-smart.jpg", "چراغ هوشمند"],
    [P + "product-shahrzad.jpg", "چراغ شهرزاد"],
    [P + "shahrzad-wide.jpg", "چراغ شارژی شهرزاد"],
    [P + "candles-trio.jpg", "شمعدان سه‌تایی"],
    [P + "incense-copper.jpg", "عودسوز مسی"],
    [P + "incense-group.jpg", "مجموعه‌ی عودسوز"],
    [P + "attar-desk.jpg", "شمع‌سوز عطار"],
    [P + "shamim.jpg", "عودسوز شمیم"],
    [P + "craft-tools.jpg", "ابزار خوشنویسی"],
    [P + "workshop.jpg", "کارگاه ساخت خیال"],
    [P + "interior.jpg", "چراغ در دکوراسیون"],
    [P + "hero-main.jpg", "نور و خط"],
    /* تکرار تا ۲۰ کارت — با ترتیب جابه‌جا تا تکراری‌ها کنار هم نباشند */
    [P + "product-aalam.jpg", "چراغ رومیزی عالم"],
    [P + "product-shahrzad.jpg", "چراغ شهرزاد"],
    [P + "candles-trio.jpg", "شمعدان سه‌تایی"],
    [P + "incense-copper.jpg", "عودسوز مسی"],
    [P + "shamim.jpg", "عودسوز شمیم"],
    [P + "workshop.jpg", "کارگاه ساخت خیال"],
    [P + "interior.jpg", "چراغ در دکوراسیون"]
  ];
  const N = ITEMS.length;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGsap = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";
  /* مرورگر نباید اسکرول را به موقعیت قبلی برگرداند؛ تریگرها باید از صفر محاسبه شوند */
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  /* ---------- ساخت کارت‌های فلیپ ---------- */
  ITEMS.forEach(([src, name]) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "morph-card";
    card.setAttribute("aria-label", name);
    card.innerHTML =
      '<span class="flip-inner">' +
      '<span class="flip-face flip-front"><img src="' + src + '" alt="" loading="lazy" draggable="false"></span>' +
      '<span class="flip-face flip-back"><span class="flip-name">' + name + '</span><span class="flip-view">مشاهده</span></span>' +
      "</span>";
    card.addEventListener("click", () => card.classList.toggle("is-flipped"));
    cardsWrap.appendChild(card);
  });
  const cards = Array.from(cardsWrap.children);

  /* ---------- پراکندگی اولیه — ثابت با seed تا جلو/عقب دقیق بماند ---------- */
  let seed = 42;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const scatter0 = [];
  for (let i = 0; i < N; i++) {
    scatter0.push({
      x: (rnd() - .5) * 1500,
      y: (rnd() - .5) * 1000,
      r: (rnd() - .5) * 180,
    });
  }

  /* ---------- وضعیت هر کارت: مقدار جاری + هدف ---------- */
  const st = cards.map((el) => ({ el, x: 0, y: 0, r: 0, s: .6, o: 0, tx: 0, ty: 0, tr: 0, ts: .6, to: 0 }));

  const seg = (p, a, b) => Math.min(Math.max((p - a) / (b - a), 0), 1);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- هندسه‌ی فازها ---------- */
  let Ww = 0, Wh = 0;
  function measure() {
    Ww = section.clientWidth;
    Wh = section.clientHeight;
  }

  let parallax = 0; // پارالاکس موس (px)
  let targetP = 0;  // پیشرفت اسکرول درون پین

  function computeTargets(p) {
    const isMobile = Ww < 768;
    const minDim = Math.min(Ww, Wh);

    /* دایره */
    const circR = Math.min(minDim * .35, 350);

    /* قوس پایین (رنگین‌کمان: مرکز بالاترین نقطه) */
    const baseR = Math.min(Ww, Wh * 1.5);
    const arcR = baseR * (isMobile ? 1.4 : 1.1);
    const apexY = Wh * (isMobile ? .35 : .25);
    const centerY = apexY + arcR;
    const spread = isMobile ? 100 : 130;
    const startA = -90 - spread / 2;
    const stepA = spread / (N - 1);
    /* لغزش ملایم کل قوس با ادامه‌ی اسکرول — شکل قوس ثابت می‌ماند و کارت‌ها رویش می‌سُرند */
    const slide = -seg(p, .5, 1) * Math.min(Ww * .18, 260);

    /* وزن فازها */
    const sL = seg(p, 0, .15);    // پراکندگی → خط
    const lC = seg(p, .15, .30);  // خط → دایره
    const cA = seg(p, .30, .50);  // دایره → قوس

    const lineSpacing = Math.min(70, (Ww - 100) / N);

    for (let i = 0; i < N; i++) {
      const s = st[i];
      const sx = scatter0[i].x, sy = scatter0[i].y, sr = scatter0[i].r, ss = .6, so = 0;
      /* خط */
      const lx = (i - (N - 1) / 2) * lineSpacing, ly = 0, lr = 0, ls = 1, lo = 1;
      /* دایره */
      const aC = (i / N) * 360;
      const radC = (aC * Math.PI) / 180;
      const cx = Math.cos(radC) * circR, cy = Math.sin(radC) * circR, cr = aC + 90, cs = 1, co = 1;
      /* قوس */
      const aA = startA + i * stepA;
      const radA = (aA * Math.PI) / 180;
      const ax = Math.cos(radA) * arcR + slide + parallax * cA;
      const ay = Math.sin(radA) * arcR + centerY;
      const ar = aA + 90;
      const ascale = isMobile ? 1.4 : 1.8;
      const ao = 1;

      /* ترکیب فازها */
      const x1 = lerp(sx, lx, sL), y1 = lerp(sy, ly, sL), r1 = lerp(sr, lr, sL), s1 = lerp(ss, ls, sL), o1 = lerp(so, lo, sL);
      const x2 = lerp(x1, cx, lC), y2 = lerp(y1, cy, lC), r2 = lerp(r1, cr, lC), s2 = lerp(s1, cs, lC), o2 = o1;
      st[i].tx = lerp(x2, ax, cA);
      st[i].ty = lerp(y2, ay, cA);
      st[i].tr = lerp(r2, ar, cA);
      st[i].ts = lerp(s2, ascale, cA);
      st[i].to = o2;
    }

    /* لایه‌های متن */
    if (intro) {
      const io = 1 - seg(p, .10, .20);
      intro.style.opacity = io;
      intro.style.visibility = io <= 0 ? "hidden" : "visible";
    }
    if (content) {
      const cIn = seg(p, .46, .58);
      content.style.opacity = cIn;
      content.style.transform = "translateY(" + lerp(20, 0, cIn) + "px)";
      content.style.visibility = cIn <= 0 ? "hidden" : "visible";
    }
  }

  /* ---------- رسم و حلقه رندر نرم ---------- */
  function apply(s) {
    s.el.style.transform =
      "translate3d(" + s.x.toFixed(2) + "px," + s.y.toFixed(2) + "px,0) " +
      "rotate(" + s.r.toFixed(2) + "deg) scale(" + s.s.toFixed(3) + ")";
    s.el.style.opacity = s.o.toFixed(3);
  }

  let rafId = null;
  let dirty = true; // با هر تغییر اسکرول/موس/ابعاد یک بار رندر جدید لازم است

  function tick() {
    let moving = false;
    for (let i = 0; i < N; i++) {
      const s = st[i];
      const dx = s.tx - s.x, dy = s.ty - s.y, dr = s.tr - s.r, ds = s.ts - s.s, doo = s.to - s.o;
      if (Math.abs(dx) > .1 || Math.abs(dy) > .1 || Math.abs(dr) > .05 || Math.abs(ds) > .002 || Math.abs(doo) > .004) {
        s.x += dx * .18; s.y += dy * .18; s.r += dr * .18; s.s += ds * .18; s.o += doo * .18;
        apply(s);
        moving = true;
      }
    }
    if (moving || dirty) {
      dirty = false;
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  }

  function wake() {
    dirty = true;
    if (rafId === null) rafId = requestAnimationFrame(tick);
  }

  /* ---------- راه‌اندازی ---------- */
  function initScroll() {
    gsap.registerPlugin(ScrollTrigger);
    const isMobile = window.matchMedia("(max-width: 860px)").matches;
    ScrollTrigger.create({
      trigger: section,
      start: "top top",
      end: isMobile ? "+=220%" : "+=260%",
      pin: true,
      anticipatePin: 1,
      onUpdate: (self) => { targetP = self.progress; computeTargets(targetP); wake(); },
    });
  }

  function setScatterInit() {
    /* در شروع، کارت‌ها در وضعیت پراکندگی نامرئی‌اند و با اسکرول وارد می‌شوند */
    for (let i = 0; i < N; i++) {
      const s = st[i];
      s.x = scatter0[i].x; s.y = scatter0[i].y; s.r = scatter0[i].r; s.s = .6; s.o = 0;
      apply(s);
    }
    computeTargets(targetP);
  }

  measure();
  setScatterInit();

  let resizeRaf = null;
  window.addEventListener("resize", () => {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => { measure(); computeTargets(targetP); wake(); });
  });

  /* پارالاکس موس روی قوس — اهداف باید با parallax تازه شوند */
  if (window.matchMedia("(pointer: fine)").matches) {
    section.addEventListener("mousemove", (e) => {
      const r = section.getBoundingClientRect();
      parallax = ((e.clientX - r.left) / r.width * 2 - 1) * 100;
      if (rafId === null) { computeTargets(targetP); wake(); }
    });
    section.addEventListener("mouseleave", () => { parallax = 0; computeTargets(targetP); wake(); });
  }

  if (reduced || !hasGsap) {
    /* حالت ایستا: قوس کامل بدون پین و بدون اتصال اسکرول */
    section.classList.add("is-static");
    targetP = 1;
    computeTargets(1);
    for (let i = 0; i < N; i++) { const s = st[i]; s.x = s.tx; s.y = s.ty; s.r = s.tr; s.s = s.ts; s.o = s.to; apply(s); }
  } else {
    initScroll();
    computeTargets(0);
    tick();
  }
})();
