/* ============================================================
   فضای خیال — «تماشای نزدیک» (گالری محصول)
   بازنویسی بومی کامپوننت sneaker-product-hero برای سایت استاتیک:
   شش محصول به‌جای رنگ‌بندی کفش؛ سواچ = انتخاب اثر، تعویض با
   حرکت بالا/پایین، کلمه‌ی بزرگ پشت اثر، شست‌وی نور، بازتاب
   کف، شناورسازی آرام، ذره‌بین با نگه‌داشتن ماوس و مودال گالری.
   بدون قیمت/سبد/امتیاز — فقط تماشا و گالری.
   ============================================================ */
(function () {
  "use strict";

  const section = document.querySelector(".phero");
  if (!section) return;
  const $ = (sel) => section.querySelector(sel);

  const bgsWrap = $("[data-ph-bgs]");
  const stage = $("[data-ph-stage]");
  const descEl = $("[data-ph-desc]");
  const swWrap = $("[data-ph-swatches]");
  const thumbset = $("[data-ph-thumbs]");
  const moreBtn = $("[data-ph-more]");
  const viewerEl = $("[data-ph-viewer]");
  const boxEl = $("[data-ph-box]");
  const vLabelEl = $("[data-ph-vlabel]");
  const vCountEl = $("[data-ph-vcount]");
  const vImgEl = $("[data-ph-vimg]");
  const frameEl = $("[data-ph-frame]");
  const railEl = $("[data-ph-rail]");

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGsap = typeof window.gsap !== "undefined";
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const IMG = "assets/img/";

  /* ---------- داده‌ها: شش محصول سایت ---------- */
  const VARIANTS = [
    {
      name: "چراغ رومیزی عالم", word: "عالم", swatch: "#A8763E", tint: "#A8763E",
      src: IMG + "product-aalam.jpg",
      desc: "چراغ رومیزی با بدنه‌ی برنج و سایه‌بان کاغذی؛ خطّ «عالم» با روشن‌شدن چراغ، روی میز نقش می‌بندد.",
      gallery: [
        { src: IMG + "product-aalam.jpg", label: "نمای اصلی" },
        { src: IMG + "interior.jpg", label: "در دکوراسیون" },
        { src: IMG + "product-aalam.jpg", label: "جزئیات بدنه", focus: [0.5, 0.38], zoom: 1.9 },
        { src: IMG + "hero-main.jpg", label: "نور و خط" },
        { src: IMG + "workshop.jpg", label: "ساخت در کارگاه" },
      ],
    },
    {
      name: "چراغ هوشمند", word: "هوشمند", swatch: "#35443A", tint: "#516B5B",
      src: IMG + "product-smart.jpg",
      desc: "همان حس سنتی با نور امروزی؛ روشنایی گرم و قابل تنظیم، از راه موبایل.",
      gallery: [
        { src: IMG + "product-smart.jpg", label: "نمای اصلی" },
        { src: IMG + "product-smart.jpg", label: "جزئیات نور", focus: [0.5, 0.6], zoom: 1.8 },
        { src: IMG + "interior.jpg", label: "در دکوراسیون" },
        { src: IMG + "hero-main.jpg", label: "نور و خط" },
        { src: IMG + "workshop.jpg", label: "ساخت در کارگاه" },
      ],
    },
    {
      name: "چراغ شهرزاد", word: "شهرزاد", swatch: "#C9A96E", tint: "#C9A96E",
      src: IMG + "product-shahrzad.jpg",
      desc: "چراغ دست‌ساز با نقش‌های شهرزاد؛ نسخه‌ی شارژی‌اش هر جای خانه می‌نشیند.",
      gallery: [
        { src: IMG + "product-shahrzad.jpg", label: "نمای اصلی" },
        { src: IMG + "shahrzad-wide.jpg", label: "نسخه‌ی شارژی" },
        { src: IMG + "product-shahrzad.jpg", label: "جزئیات نقش", focus: [0.5, 0.42], zoom: 1.9 },
        { src: IMG + "hero-main.jpg", label: "نور و خط" },
        { src: IMG + "interior.jpg", label: "در دکوراسیون" },
      ],
    },
    {
      name: "جاشمعی و شمعدان", word: "شمعدان", swatch: "#B0703F", tint: "#B0703F",
      src: IMG + "candles-trio.jpg",
      desc: "شمعدان سه‌تایی با پایه‌ی چوبی و کاسه‌های برنجی؛ برای میز پذیرایی و مجلس.",
      gallery: [
        { src: IMG + "candles-trio.jpg", label: "نمای اصلی" },
        { src: IMG + "candles-trio.jpg", label: "کنار هم", focus: [0.5, 0.55], zoom: 1.7 },
        { src: IMG + "interior.jpg", label: "در دکوراسیون" },
        { src: IMG + "hero-main.jpg", label: "نور و خط" },
        { src: IMG + "workshop.jpg", label: "ساخت در کارگاه" },
      ],
    },
    {
      name: "شمع‌سوز و عودسوز عطار", word: "عطار", swatch: "#8A5A33", tint: "#B07C4F",
      src: IMG + "attar-desk.jpg",
      desc: "شمع‌سوز و عودسوز با درپوش مشبک؛ رایحه از میان گل‌های برنجی بیرون می‌خزد.",
      gallery: [
        { src: IMG + "attar-desk.jpg", label: "نمای اصلی" },
        { src: IMG + "attar-desk.jpg", label: "مشبک‌کاری", focus: [0.5, 0.3], zoom: 1.9 },
        { src: IMG + "incense-copper.jpg", label: "عودسوز مسی" },
        { src: IMG + "incense-group.jpg", label: "مجموعه‌ی عودسوز" },
        { src: IMG + "interior.jpg", label: "در دکوراسیون" },
      ],
    },
    {
      name: "عودسوز شمیم", word: "شمیم", swatch: "#29362D", tint: "#42553F",
      src: IMG + "shamim.jpg",
      desc: "عودسوز کم‌حجم برای میز کار یا قفسه؛ مسی، با مشبک‌کاری دستی.",
      gallery: [
        { src: IMG + "shamim.jpg", label: "نمای اصلی" },
        { src: IMG + "shamim.jpg", label: "جزئیات مشبک", focus: [0.5, 0.45], zoom: 1.9 },
        { src: IMG + "incense-copper.jpg", label: "عودسوز مسی" },
        { src: IMG + "incense-group.jpg", label: "مجموعه‌ی عودسوز" },
        { src: IMG + "workshop.jpg", label: "ساخت در کارگاه" },
      ],
    },
  ];
  const NV = VARIANTS.length;
  const REFLECT = 0.24; // حداکثر شفافیت بازتاب کف
  const FA = "۰۱۲۳۴۵۶۷۸۹";
  const fa = (n) => String(n).replace(/\d/g, (d) => FA[d]);

  /* ---------- ساخت عناصر هر واریانت ---------- */
  const bgEls = [], wordEls = [], photoEls = [], reflectEls = [], swBtns = [];

  VARIANTS.forEach((v, i) => {
    /* شست‌وی پس‌زمینه */
    const bg = document.createElement("span");
    bg.className = "ph-bg";
    bg.style.setProperty("--t", v.tint);
    bg.dataset.on = "false";
    bgsWrap.appendChild(bg);
    bgEls.push(bg);

    /* کلمه‌ی بزرگ پشت اثر */
    const word = document.createElement("span");
    word.className = "ph-word";
    word.textContent = v.word;
    word.style.setProperty("--t", v.tint);
    word.setAttribute("aria-hidden", "true");
    word.style.visibility = "hidden";
    stage.appendChild(word);
    wordEls.push(word);

    /* سواچ انتخاب اثر */
    const sw = document.createElement("button");
    sw.type = "button";
    sw.className = "ph-swatch";
    sw.style.setProperty("--sw", v.swatch);
    sw.setAttribute("aria-pressed", "false");
    sw.setAttribute("aria-label", v.name);
    sw.title = v.name;
    sw.addEventListener("click", () => pick(i));
    swWrap.appendChild(sw);
    swBtns.push(sw);
  });

  /* صحنه: کف، بازتاب، شناور، ذره‌بین */
  const floor = document.createElement("span");
  floor.className = "ph-floor";
  floor.setAttribute("aria-hidden", "true");
  stage.appendChild(floor);

  const media = document.createElement("div");
  media.className = "ph-media";
  stage.appendChild(media);

  const reflectsWrap = document.createElement("div");
  reflectsWrap.className = "ph-reflects";
  reflectsWrap.setAttribute("aria-hidden", "true");
  media.appendChild(reflectsWrap);

  const floatEl = document.createElement("div");
  floatEl.className = "ph-float";
  media.appendChild(floatEl);

  const tilt = document.createElement("div");
  tilt.className = "ph-tilt";
  floatEl.appendChild(tilt);

  const sheen = document.createElement("span");
  sheen.className = "ph-sheen";
  sheen.setAttribute("aria-hidden", "true");
  tilt.appendChild(sheen);

  VARIANTS.forEach((v, i) => {
    const rf = document.createElement("img");
    rf.className = "ph-reflect-img";
    rf.src = v.src;
    rf.alt = "";
    rf.draggable = false;
    rf.style.opacity = "0";
    rf.style.visibility = "hidden";
    reflectsWrap.appendChild(rf);
    reflectEls.push(rf);

    const ph = document.createElement("img");
    ph.className = "ph-photo";
    ph.src = v.src;
    ph.alt = v.name;
    ph.draggable = false;
    ph.style.visibility = "hidden";
    ph.style.opacity = "0";
    tilt.insertBefore(ph, sheen);
    photoEls.push(ph);
  });

  const loupe = document.createElement("span");
  loupe.className = "ph-loupe";
  loupe.setAttribute("aria-hidden", "true");
  const loupeImg = document.createElement("span");
  loupe.appendChild(loupeImg);
  media.appendChild(loupe);

  const hint = document.createElement("span");
  hint.className = "ph-hint";
  hint.dataset.seen = "false";
  hint.setAttribute("aria-hidden", "true");
  hint.innerHTML = '<span class="ph-hint-fine">برای بزرگ‌نمایی، نگه دارید</span>' +
                   '<span class="ph-hint-touch">برای گالری، لمس کنید</span>';
  stage.appendChild(hint);

  /* ---------- ابزارهای نمای گالری ---------- */
  function focusPosition(f, z) {
    if (z <= 1) return 50;
    const p = (f * z - 0.5) / (z - 1);
    return Math.round(Math.min(1, Math.max(0, p)) * 1000) / 10;
  }
  function applyView(el, vw) {
    const z = vw.zoom ?? 1;
    const [fx, fy] = vw.focus ?? [0.5, 0.5];
    el.style.backgroundImage = 'url("' + vw.src + '")';
    el.style.backgroundSize = z <= 1 ? "contain" : (z * 100) + "% auto";
    el.style.backgroundPosition = focusPosition(fx, z) + "% " + focusPosition(fy, z) + "%";
    el.style.transform = "";
    el.style.transformOrigin = "50% 50%";
  }

  /* ---------- وضعیت ---------- */
  let active = 0;      // واریانت روی صحنه
  let thumbSet = 0;    // واریانتی که بندانگشت‌ها از او هستند
  let viewerIdx = null;
  let vZoom = false;
  let holding = false;
  let lastPointer = "mouse";
  let swept = false;

  /* ---------- بندانگشت‌ها و دکمه‌ی «+N» ---------- */
  function buildThumbs() {
    const views = VARIANTS[thumbSet].gallery;
    thumbset.innerHTML = "";
    views.slice(0, 3).forEach((vw, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ph-thumb";
      b.setAttribute("aria-label", "دیدن " + (vw.label || "عکس " + fa(i + 1)));
      const sp = document.createElement("span");
      sp.className = "ph-view";
      applyView(sp, vw);
      b.appendChild(sp);
      b.addEventListener("click", () => openViewer(i));
      thumbset.appendChild(b);
    });
    const moreN = Math.max(0, views.length - 3);
    moreBtn.hidden = moreN <= 0;
    moreBtn.textContent = "+" + fa(moreN);
    moreBtn.setAttribute("aria-label", "دیدن هر " + fa(views.length) + " عکس");
    moreBtn.onclick = () => openViewer(3);
  }

  /* ---------- باند نور روی اثر ---------- */
  function sweep(delay) {
    if (!hasGsap || reduced) return;
    gsap.fromTo(sheen,
      { backgroundPosition: "130% 0%" },
      { backgroundPosition: "-30% 0%", duration: 1.2, ease: "power2.inOut", delay: delay });
  }

  /* ---------- تعویض واریانت ---------- */
  function pick(next) {
    const prev = active;
    if (next === prev || next < 0 || next >= NV) return;
    active = next;
    const v = VARIANTS[next];

    swBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(i === next)));
    bgEls.forEach((b, i) => (b.dataset.on = String(i === next)));
    section.style.setProperty("--t", v.tint);

    const instant = reduced || !hasGsap;
    if (instant) {
      photoEls.forEach((el, i) => {
        el.style.transform = "";
        el.style.opacity = i === next ? "1" : "0";
        el.style.visibility = i === next ? "visible" : "hidden";
      });
      wordEls.forEach((el, i) => {
        el.style.transform = "";
        el.style.opacity = i === next ? "1" : "0";
        el.style.visibility = i === next ? "visible" : "hidden";
      });
      reflectEls.forEach((el, i) => {
        el.style.opacity = i === next ? String(REFLECT) : "0";
        el.style.visibility = i === next ? "visible" : "hidden";
      });
      thumbSet = next;
      buildThumbs();
      descEl.textContent = v.desc;
      return;
    }

    /* انیمیشن تعویض: اثر قبلی از بالا بیرون، جدید از پایین داخل */
    [photoEls, wordEls].forEach((list) =>
      list.forEach((el, i) => {
        gsap.killTweensOf(el);
        if (i !== prev && i !== next) gsap.set(el, { autoAlpha: 0, yPercent: 0, rotation: 0 });
      })
    );
    reflectEls.forEach((el) => el && gsap.killTweensOf(el));
    if (reflectEls[prev]) gsap.to(reflectEls[prev], { autoAlpha: 0, duration: 0.25 });
    if (reflectEls[next]) gsap.to(reflectEls[next], { autoAlpha: REFLECT, duration: 0.6, delay: 0.45 });

    if (photoEls[prev]) gsap.to(photoEls[prev], { yPercent: -130, rotation: -7, autoAlpha: 0, duration: 0.45, ease: "power2.in" });
    if (photoEls[next]) gsap.fromTo(photoEls[next],
      { yPercent: 130, rotation: 9, autoAlpha: 0 },
      { yPercent: 0, rotation: 0, autoAlpha: 1, duration: 0.7, ease: "back.out(1.3)", delay: 0.06 });

    sweep(0.55);

    if (wordEls[prev]) gsap.to(wordEls[prev], { yPercent: -70, autoAlpha: 0, duration: 0.55, ease: "power2.in" });
    if (wordEls[next]) gsap.fromTo(wordEls[next],
      { yPercent: 70, autoAlpha: 0 },
      { yPercent: 0, autoAlpha: 1, duration: 0.9, ease: "power3.out", delay: 0.1 });

    /* توضیح محصول */
    gsap.to(descEl, {
      autoAlpha: 0, y: -6, duration: 0.2, ease: "power1.in",
      onComplete: () => {
        descEl.textContent = v.desc;
        gsap.fromTo(descEl, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out" });
      },
    });

    /* بندانگشت‌ها: محو، تعویض، برگشت */
    thumbSet = next;
    gsap.to(thumbset, {
      autoAlpha: 0, x: -8, duration: 0.16, ease: "power1.in",
      onComplete: () => {
        buildThumbs();
        gsap.fromTo(thumbset, { autoAlpha: 0, x: 8 }, { autoAlpha: 1, x: 0, duration: 0.3, ease: "power2.out" });
      },
    });
  }

  /* ---------- شناورسازی آرام (فقط وقتی در دید است) ---------- */
  let floatTl = null;
  if (hasGsap && !reduced) {
    floatTl = gsap.timeline({ repeat: -1, yoyo: true, defaults: { duration: 2.6, ease: "sine.inOut" } });
    floatTl.to(floatEl, { y: -10 }, 0)
           .to(floor, { scaleX: 0.88, opacity: 0.65 }, 0)
           .to(reflectsWrap, { y: 10 }, 0);
    const io = new IntersectionObserver(
      ([e]) => (e.isIntersecting ? floatTl.resume() : floatTl.pause())
    );
    io.observe(section);
    /* اولین باند نور وقتی بخش از راه می‌رسد */
    const ioSweep = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !swept) { swept = true; sweep(0); ioSweep.disconnect(); }
      },
      { threshold: 0.35 }
    );
    ioSweep.observe(section);
  }

  /* ---------- تیلت به سمت ماوس (فقط اشاره‌گر دقیق) ---------- */
  if (hasGsap && !reduced && finePointer) {
    gsap.set(tilt, { transformPerspective: 1100 });
    const ry = gsap.quickTo(tilt, "rotationY", { duration: 0.8, ease: "power3.out" });
    const rx = gsap.quickTo(tilt, "rotationX", { duration: 0.8, ease: "power3.out" });
    const fx = gsap.quickTo(floor, "x", { duration: 0.9, ease: "power3.out" });
    const glow = { x: 0, y: 0 };
    const drift = (x, y) =>
      gsap.to(glow, {
        x, y, duration: 1, ease: "power3.out", overwrite: true,
        onUpdate: () => {
          section.style.setProperty("--mx", glow.x.toFixed(2) + "%");
          section.style.setProperty("--my", glow.y.toFixed(2) + "%");
        },
      });
    section.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      const r = media.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      const k = holding ? 0 : 1;
      ry(nx * 12 * k);
      rx(-ny * 7 * k);
      fx(-nx * 14 * k);
      drift(nx * 8, ny * 6);
    });
    section.addEventListener("pointerleave", () => { ry(0); rx(0); fx(0); drift(0, 0); });
  }

  /* ---------- ذره‌بین: نگه‌داشتن ماوس روی اثر ---------- */
  const LOUPE_Z = 2.2;
  function placeLoupe(e) {
    const st = media.getBoundingClientRect();
    const r = photoEls[active].getBoundingClientRect();
    const L = loupe.offsetWidth;
    if (hasGsap) gsap.set(loupe, { x: e.clientX - st.left - L / 2, y: e.clientY - st.top - L / 2 });
    else { loupe.style.transform = "translate(" + (e.clientX - st.left - L / 2) + "px," + (e.clientY - st.top - L / 2) + "px)"; }
    loupeImg.style.backgroundImage = 'url("' + photoEls[active].src + '")';
    loupeImg.style.backgroundSize = (r.width * LOUPE_Z) + "px " + (r.height * LOUPE_Z) + "px";
    loupeImg.style.backgroundPosition =
      -((e.clientX - r.left) * LOUPE_Z - L / 2) + "px " + -((e.clientY - r.top) * LOUPE_Z - L / 2) + "px";
  }
  stage.addEventListener("pointerdown", (e) => {
    lastPointer = e.pointerType;
    if (e.pointerType === "touch" || e.button !== 0) return;
    holding = true;
    hint.dataset.seen = "true";
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* اشاره‌گر از قبل آزاد شده */ }
    if (hasGsap && !reduced) {
      gsap.to(tilt, { rotationX: 0, rotationY: 0, duration: 0.3 });
      placeLoupe(e);
      gsap.fromTo(loupe, { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.3, ease: "back.out(2)" });
    } else {
      placeLoupe(e);
      loupe.style.visibility = "visible";
      loupe.style.opacity = "1";
    }
  });
  stage.addEventListener("pointermove", (e) => { if (holding) placeLoupe(e); });
  const endLoupe = () => {
    if (!holding) return;
    holding = false;
    if (hasGsap && !reduced) gsap.to(loupe, { autoAlpha: 0, scale: 0.7, duration: 0.2 });
    else { loupe.style.visibility = "hidden"; loupe.style.opacity = "0"; }
  };
  stage.addEventListener("pointerup", endLoupe);
  stage.addEventListener("pointercancel", endLoupe);
  stage.addEventListener("click", () => { if (lastPointer === "touch") openViewer(0); });

  /* ---------- مودال گالری ---------- */
  const viewsOf = () => VARIANTS[thumbSet].gallery;
  let opener = null;

  function renderViewer() {
    const views = viewsOf();
    const vw = views[viewerIdx];
    if (!vw) return;
    vLabelEl.textContent = vw.label || "عکس";
    vCountEl.textContent = fa(viewerIdx + 1) + " / " + fa(views.length);
    vImgEl.setAttribute("aria-label", VARIANTS[thumbSet].name + " — " + (vw.label || ""));
    applyView(vImgEl, vw);
    if (vZoom) {
      vImgEl.style.transform = "scale(2.2)";
      frameEl.dataset.zoom = "true";
    } else {
      frameEl.dataset.zoom = "false";
    }
    railEl.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-current", String(i === viewerIdx)));
  }

  function buildRail() {
    railEl.innerHTML = "";
    viewsOf().forEach((vw, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", "نمایش " + (vw.label || "عکس " + fa(i + 1)));
      const sp = document.createElement("span");
      sp.className = "ph-view";
      applyView(sp, vw);
      b.appendChild(sp);
      b.addEventListener("click", () => { vZoom = false; viewerIdx = i; renderViewer(); });
      railEl.appendChild(b);
    });
  }

  function openViewer(i) {
    opener = document.activeElement;
    viewerIdx = i;
    vZoom = false;
    buildRail();
    renderViewer();
    viewerEl.hidden = false;
    const closer = $("[data-ph-close]");
    if (closer) closer.focus();
    if (hasGsap && !reduced && boxEl) {
      gsap.fromTo(boxEl, { autoAlpha: 0, scale: 0.94, y: 16 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.45, ease: "power3.out" });
    }
  }

  function closeViewer() {
    viewerEl.hidden = true;
    vZoom = false;
    if (opener && typeof opener.focus === "function") opener.focus();
  }

  function step(d) {
    const views = viewsOf();
    vZoom = false;
    viewerIdx = (viewerIdx + d + views.length) % views.length;
    renderViewer();
    if (hasGsap && !reduced && frameEl) {
      gsap.fromTo(frameEl, { autoAlpha: 0.2, scale: 0.985 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "power2.out" });
    }
  }

  $("[data-ph-close]").addEventListener("click", closeViewer);
  $("[data-ph-scrim]").addEventListener("click", closeViewer);
  $("[data-ph-next]").addEventListener("click", () => step(1));   // در RTL «بعدی» سمت چپ است
  $("[data-ph-prev]").addEventListener("click", () => step(-1));
  window.addEventListener("keydown", (e) => {
    if (viewerEl.hidden) return;
    if (e.key === "Escape") closeViewer();
    else if (e.key === "ArrowLeft") step(1);   // جهت متن: چپ = بعدی
    else if (e.key === "ArrowRight") step(-1);
  });
  frameEl.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    vZoom = !vZoom;
    if (vZoom) vImgEl.style.transform = "scale(2.2)";
    else { vImgEl.style.transform = ""; }
    frameEl.dataset.zoom = String(vZoom);
  });
  frameEl.addEventListener("pointermove", (e) => {
    if (!vZoom) return;
    const r = frameEl.getBoundingClientRect();
    vImgEl.style.transformOrigin =
      (((e.clientX - r.left) / r.width) * 100).toFixed(2) + "% " +
      (((e.clientY - r.top) / r.height) * 100).toFixed(2) + "%";
  });

  /* ---------- وضعیت اولیه ---------- */
  section.style.setProperty("--t", VARIANTS[0].tint);
  swBtns[0].setAttribute("aria-pressed", "true");
  bgEls[0].dataset.on = "true";
  descEl.textContent = VARIANTS[0].desc;
  photoEls[0].style.visibility = "visible";
  photoEls[0].style.opacity = "1";
  wordEls[0].style.visibility = "visible";
  wordEls[0].style.opacity = "1";
  reflectEls[0].style.visibility = "visible";
  reflectEls[0].style.opacity = String(REFLECT);
  buildThumbs();
})();
