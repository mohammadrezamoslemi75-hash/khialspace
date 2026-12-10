/* =====================================================================
   فضای خیال — admin/admin-products.js
   محصولات در پنل: فهرست با ویرایش درجای قیمت/موجودی/فعال، و ویرایشگر کامل
   (نام، توضیح، قیمت، موجودی، عکس‌ها، مشخصات، رنگ‌بندی‌ها، متن‌های انگلیسی).
   وابسته به admin.js (api, el, esc, faDigits, toman, openModal, closeModal,
   setModalGuard, flashMsg). عکس پیش از آبار در مرورگر کوچک می‌شود تا سایت
   سنگین نشود.
   ===================================================================== */
"use strict";

/* ---------- فهرست محصولات ---------- */
function imgSrc(p) {
  /* عکس ثابت سایت (assets/img/…) با اسلش ابتدای مسیر؛ عکس آبارشده همین‌جاست */
  var s = String(p || "");
  return s.indexOf("/uploads/") === 0 || s.indexOf("/") === 0 ? s : "/" + s;
}
var productsById = {};
function variantsCell(p) {
  var vs = p.variants || [];
  if (!vs.length) return '<span class="muted">—</span>';
  return (
    '<span class="dots">' +
    vs.slice(0, 6).map(function (v) { return '<i style="background:' + esc(v.swatch || "#ccc") + '"></i>'; }).join("") +
    "</span>" +
    faDigits(vs.length) + " رنگ"
  );
}
function loadProducts() {
  api("/api/admin/products").then(function (rows) {
    productsById = {};
    el("productsBody").innerHTML = rows
      .map(function (p) {
        productsById[p.id] = p;
        var stock = Number(p.stock);
        var note = stock <= 0 ? '<span class="stock stock--out">ناموجود</span>' : stock <= 3 ? '<span class="stock stock--low">کم</span>' : "";
        return (
          '<tr class="products-row" data-id="' + esc(p.id) + '">' +
          '<td><img class="thumb" src="' + esc(imgSrc(p.image)) + '" alt="" loading="lazy"></td>' +
          "<td><b>" + esc(p.name) + "</b>" +
          '<div class="sub">' + esc([p.nameEn, p.type].filter(Boolean).join(" · ")) + "</div></td>" +
          '<td><input type="number" min="1" step="1000" value="' + p.price + '" data-f="price" class="ltr"></td>' +
          '<td><input type="number" min="0" step="1" value="' + p.stock + '" data-f="stock" class="ltr">' + note + "</td>" +
          "<td>" + variantsCell(p) + "</td>" +
          '<td><input type="checkbox"' + (p.active ? " checked" : "") + ' data-f="active"></td>' +
          '<td class="rowbtns"><button class="save" disabled>ذخیره</button><button class="edit">ویرایش</button></td>' +
          "</tr>"
        );
      })
      .join("");
  }).catch(function () {});
}

/* ویرایش درجا: فعال‌شدن دکمه‌ی ذخیره و ارسال تغییرات */
el("productsTable").addEventListener("input", function (e) {
  var row = e.target.closest("tr.products-row");
  if (row) row.querySelector("button.save").disabled = false;
});
el("productsTable").addEventListener("change", function (e) {
  var row = e.target.closest("tr.products-row");
  if (row) row.querySelector("button.save").disabled = false;
});
el("productsTable").addEventListener("click", function (e) {
  var btn = e.target.closest("button");
  if (!btn) return;
  var row = btn.closest("tr.products-row");
  if (btn.classList.contains("edit")) { openEditor(productsById[row.getAttribute("data-id")]); return; }
  if (!btn.classList.contains("save") || btn.disabled) return;
  var fail = function (msg) {
    btn.textContent = String(msg).slice(0, 80);
    window.setTimeout(function () { btn.textContent = "ذخیره"; }, 2400);
  };
  /* قیمت خالی یا صفر هرگز فرستاده نمی‌شود — سفارش رایگان می‌شد */
  var price = Math.round(Number(row.querySelector('[data-f="price"]').value));
  if (!Number.isFinite(price) || price < 1) return fail("قیمت باید بزرگ‌تر از صفر باشد");
  var body = {
    price: price,
    stock: Math.max(0, Math.round(Number(row.querySelector('[data-f="stock"]').value) || 0)),
    active: row.querySelector('[data-f="active"]').checked ? 1 : 0,
  };
  api("/api/admin/products/" + encodeURIComponent(row.getAttribute("data-id")), { method: "PATCH", body: JSON.stringify(body) })
    .then(function () { btn.disabled = true; btn.textContent = "ذخیره شد ✓"; window.setTimeout(function () { btn.textContent = "ذخیره"; }, 1200); })
    .catch(function (err) { fail(err.status ? err.message : "ارتباط با سرور برقرار نشد"); });
});
el("newProductBtn").addEventListener("click", function () { openEditor(null); });

/* =====================================================================
   ویرایشگر کامل محصول (پنجره)
   وضعیت ویرایش در `editing` نگه داشته می‌شود؛ فهرست‌های پویا (مشخصات و
   رنگ‌بندی) از همین وضعیت کشیده می‌شوند و ورودی‌ها با رویدادهای نماینده‌ای
   (delegation) به وضعیت می‌رسند.
   ===================================================================== */
var editing = null, dirty = false, saving = false, pickTarget = "";

function newProduct() {
  return {
    id: "", name: "", nameEn: "", type: "", typeEn: "", tagline: "", taglineEn: "",
    price: "", stock: 10, active: true, image: "", grid: "",
    specs: [["", ""]], enSpecs: [["", ""]],
    variants: [],
  };
}
function openEditor(p) {
  editing = p
    ? {
        id: p.id, name: p.name, nameEn: p.nameEn, type: p.type, typeEn: p.typeEn, tagline: p.tagline, taglineEn: p.taglineEn,
        price: p.price, stock: p.stock, active: p.active, image: p.image, grid: p.grid,
        specs: p.specs.length ? p.specs : [],
        enSpecs: p.enSpecs.length ? p.enSpecs : [],
        variants: p.variants.map(function (v) {
          return { id: v.id, fa: v.fa, en: v.en, swatch: v.swatch || "#b98f4e", image: v.image || "" };
        }),
      }
    : newProduct();
  dirty = false;
  openModal(editorHtml(), true);
  renderSpecs();
  renderVars();
  syncPicks();
  /* بستن با تغییرات ذخیره‌نشده: یک بار پرسیده می‌شود */
  setModalGuard(function () {
    return !dirty || window.confirm("تغییرات این محصول ذخیره نشده است. بدون ذخیره بسته شود؟");
  });
}

function fld(name, label, value, attrs) {
  return '<label class="fld" data-f="' + name + '"><span>' + label + "</span><input name='" + name + "' value='" + esc(value) + "' " + attrs + "></label>";
}
function pickHtml(key, title, note, canRemove) {
  return (
    '<div class="pick" data-pick="' + key + '"><span class="pick-thumb"></span>' +
    '<span class="pick-side"><b>' + title + "</b><small>" + note + '</small><span class="pick-btns">' +
    '<button type="button" class="ghost pick-btn">انتخاب عکس</button>' +
    (canRemove ? '<button type="button" class="linkish pick-del">حذف عکس</button>' : "") +
    "</span></span></div>"
  );
}
function editorHtml() {
  var e = editing;
  var isNew = !e.id;
  return (
    '<form class="ped" id="pedForm" novalidate>' +
    '<p class="modal-eyebrow">محصولات</p>' +
    '<h2 id="modalTitle">' + (isNew ? "محصول جدید" : esc(e.name)) + "</h2>" +
    '<p class="ped-err" id="pedErr" role="alert" hidden></p>' +
    '<div class="ped-grid">' +
    '<section class="ped-sec"><h3>اطلاعات محصول</h3><div class="fgrid">' +
    fld("name", "نام محصول (فارسی) *", e.name, 'maxlength="80"') +
    fld("type", "نوع (مثلاً: جاقلمی)", e.type, 'maxlength="40"') +
    '<label class="fld fld--full" data-f="tagline"><span>توضیح کوتاه</span><textarea name="tagline" maxlength="200" rows="2">' + esc(e.tagline) + "</textarea></label>" +
    fld("price", "قیمت (تومان) *", e.price, 'type="number" min="1" step="1000" class="ltr"') +
    fld("stock", "موجودی (صفر = ناموجود)", e.stock, 'type="number" min="0" step="1" class="ltr"') +
    "</div>" +
    '<label class="check"><input type="checkbox" name="active"' + (e.active ? " checked" : "") + "> فعال (در سایت دیده می‌شود)</label>" +
    "</section>" +
    '<section class="ped-sec"><h3>عکس‌ها</h3><div class="ped-imgs">' +
    pickHtml("image", "عکس اصلی *", "روی دیوار و در کارت محصول و کنار سبد دیده می‌شود.", false) +
    pickHtml("grid", "عکس دوم — نمای دیگر (اختیاری)", "در کاشی‌های «کالکشن» پایین صفحه؛ خالی یعنی همان عکس اصلی.", true) +
    "</div></section>" +
    '<section class="ped-sec"><h3>مشخصات</h3><div class="rows" id="pedSpecs"></div>' +
    '<button type="button" class="ghost add-row" data-add="specs">+ مشخصه</button></section>' +
    '<section class="ped-sec"><h3>رنگ‌بندی‌ها</h3><div class="vars" id="pedVars"></div>' +
    '<button type="button" class="ghost add-row" id="pedAddVar">+ رنگ‌بندی</button>' +
    '<p class="fld-hint">اگر محصول فقط یک شکل دارد، رنگ‌بندی لازم نیست. عکسِ هر رنگ‌بندی اختیاری است؛ خالی یعنی عکس اصلی محصول.</p></section>' +
    '<details class="ped-sec ped-en"><summary>متن‌های انگلیسی (برای حالت EN سایت)</summary><div class="fgrid">' +
    fld("nameEn", "نام انگلیسی", e.nameEn, 'maxlength="80" dir="ltr" class="ltr"') +
    fld("typeEn", "نوع (انگلیسی)", e.typeEn, 'maxlength="40" dir="ltr" class="ltr"') +
    '<label class="fld fld--full" data-f="taglineEn"><span>توضیح کوتاه (انگلیسی)</span><textarea name="taglineEn" dir="ltr" maxlength="200" rows="2">' + esc(e.taglineEn) + "</textarea></label>" +
    '</div><div class="rows" id="pedSpecsEn"></div>' +
    '<button type="button" class="ghost add-row" data-add="enSpecs">+ مشخصه</button></details>' +
    "</div>" +
    '<footer class="ped-foot">' +
    (isNew ? "" : '<button type="button" class="danger" id="pedDel">حذف محصول</button>') +
    '<button type="button" class="ghost" data-close>انصراف</button>' +
    '<button type="submit" class="primary" id="pedSave">ذخیره‌ی محصول</button>' +
    "</footer>" +
    '<input type="file" id="pedFile" accept="image/jpeg,image/png,image/webp" hidden>' +
    "</form>"
  );
}

/* ---------- مشخصات: فهرست [عنوان، متن] ---------- */
function renderSpecs() {
  el("pedSpecs").innerHTML = rowsHtml(editing.specs, "specs", false);
  el("pedSpecsEn").innerHTML = rowsHtml(editing.enSpecs, "enSpecs", true);
}
function rowsHtml(list, which, isEn) {
  if (!list.length) return '<p class="fld-hint">مشخصه‌ای ثبت نشده است.</p>';
  var dir = isEn ? ' dir="ltr"' : "";
  return list
    .map(function (r, i) {
      return (
        '<div class="row2">' +
        '<input data-r="' + which + '" data-i="' + i + '" data-j="0" value="' + esc(r[0]) + '" maxlength="60" placeholder="' + (isEn ? "Label (e.g. Dimensions)" : "عنوان (مثلاً: ابعاد)") + '"' + dir + ">" +
        '<input data-r="' + which + '" data-i="' + i + '" data-j="1" value="' + esc(r[1]) + '" maxlength="400" placeholder="' + (isEn ? "Text" : "متن (مثلاً: قطر ۷ × ارتفاع ۱۲)") + '"' + dir + ">" +
        '<button type="button" class="icon-btn" data-del="' + which + ":" + i + '" title="حذف این مشخصه">×</button>' +
        "</div>"
      );
    })
    .join("");
}
function addSpec(which) {
  editing[which].push(["", ""]);
  dirty = true;
  renderSpecs();
  var box = which === "specs" ? el("pedSpecs") : el("pedSpecsEn");
  var last = box.querySelector('.row2:last-child input[data-j="0"]');
  if (last) last.focus();
}
function removeSpec(key) {
  var parts = key.split(":");
  editing[parts[0]].splice(Number(parts[1]), 1);
  dirty = true;
  renderSpecs();
}

/* ---------- رنگ‌بندی‌ها ---------- */
function thumbBox(key, v) {
  return (
    '<span class="pick pick--sm" data-pick="' + key + '">' +
    '<span class="pick-thumb">' + (v ? '<img src="' + esc(imgSrc(v)) + '" alt="">' : '<span class="pick-empty">بدون عکس</span>') + "</span>" +
    '<span class="pick-btns"><button type="button" class="linkish pick-btn">' + (v ? "تعویض" : "انتخاب عکس") + "</button>" +
    (v ? '<button type="button" class="linkish pick-del">حذف</button>' : "") +
    "</span></span>"
  );
}
function renderVars() {
  var box = el("pedVars");
  box.innerHTML = editing.variants
    .map(function (v, i) {
      return (
        '<div class="var-row">' +
        thumbBox("var:" + i, v.image) +
        '<label class="fld fld--swatch"><span>رنگ نمونه</span><input type="color" data-v="' + i + '" data-vf="swatch" value="' + esc(v.swatch) + '"></label>' +
        '<label class="fld"><span>نام فارسی *</span><input data-v="' + i + '" data-vf="fa" value="' + esc(v.fa) + '" maxlength="40"></label>' +
        '<label class="fld"><span>نام انگلیسی</span><input data-v="' + i + '" data-vf="en" value="' + esc(v.en) + '" maxlength="40" dir="ltr"></label>' +
        '<button type="button" class="icon-btn" data-vdel="' + i + '" title="حذف این رنگ‌بندی">×</button>' +
        "</div>"
      );
    })
    .join("") || '<p class="fld-hint">رنگ‌بندی‌ای ثبت نشده است.</p>';
}

/* ---------- عکس‌ها ---------- */
function pickValue(key) {
  return key.indexOf("var:") === 0 ? editing.variants[Number(key.split(":")[1])].image : editing[key];
}
function setPick(key, url) {
  if (key.indexOf("var:") === 0) editing.variants[Number(key.split(":")[1])].image = url;
  else editing[key] = url;
  /* نشانه‌ی قرمزِ «عکس اجباری» با انتخاب عکس کنار می‌رود */
  Array.prototype.forEach.call(document.querySelectorAll('#pedForm .pick[data-pick="' + key + '"].is-bad'), function (x) { x.classList.remove("is-bad"); });
  dirty = true;
  syncPicks();
  renderVars();
}
/* عکس‌های سطح محصول (اصلی و دوم) */
function syncPicks() {
  Array.prototype.forEach.call(document.querySelectorAll("#pedForm .pick"), function (box) {
    var key = box.getAttribute("data-pick");
    if (key.indexOf("var:") === 0) return;
    var v = editing[key];
    var th = box.querySelector(".pick-thumb");
    th.innerHTML = v ? '<img src="' + esc(imgSrc(v)) + '" alt="">' : '<span class="pick-empty">بدون عکس</span>';
    var del = box.querySelector(".pick-del");
    if (del) del.hidden = !v;
  });
}

/* عکس پیش از آبار کوچک می‌شود (بلندترین ضلع ۱۶۰۰ پیکسل) تا سایت سنگین نشود.
   عکسِ از قبل کوچک دست‌نخورده فرستاده می‌شود. چرخشِ EXIF گوشی همین‌جا اعمال می‌شود. */
var MAX_SIDE = 1600;
function shrink(file) {
  var url = URL.createObjectURL(file);
  return new Promise(function (res) {
    var img = new Image();
    var timer = window.setTimeout(function () { res(null); }, 6000);
    img.onload = function () { window.clearTimeout(timer); res(img); };
    img.onerror = function () { window.clearTimeout(timer); res(null); };
    img.src = url;
  }).then(function (img) {
    if (!img) { URL.revokeObjectURL(url); return file; }
    var scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size <= 900 * 1024) { URL.revokeObjectURL(url); return file; }
    var c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return new Promise(function (res2) {
      c.toBlob(function (b) { res2(b && b.size < file.size * 1.25 ? b : file); }, file.type, 0.9);
    });
  });
}
function pedMsg(text, bad) {
  var m = el("pedErr");
  if (!m) return;
  m.textContent = text || "";
  m.classList.toggle("bad", !!bad);
  m.hidden = !text;
}
function handleFile(file) {
  var target = pickTarget;
  if (!file || !editing) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return pedMsg("فقط عکس JPEG، PNG یا WebP قبول است.", true);
  if (file.size > 25 * 1024 * 1024) return pedMsg("فایل بزرگ‌تر از ۲۵ مگابایت است؛ عکس کوچک‌تری انتخاب کنید.", true);
  pedMsg("در حال آبارِ عکس…");
  shrink(file)
    .then(function (blob) {
      return new Promise(function (res, rej) {
        var r = new FileReader();
        r.onload = function () { res(r.result); };
        r.onerror = function () { rej(new Error("read failed")); };
        r.readAsDataURL(blob);
      });
    })
    .then(function (data) { return api("/api/admin/upload", { method: "POST", body: JSON.stringify({ data: data }) }); })
    .then(function (r) {
      setPick(target, r.url);
      pedMsg("");
    })
    .catch(function (err) {
      pedMsg(err.status ? String(err.message).slice(0, 140) : "آبار انجام نشد؛ دوباره تلاش کنید.", true);
    });
}

/* ---------- ذخیره / حذف ---------- */
function readForm() {
  var f = el("pedForm");
  ["name", "nameEn", "type", "typeEn", "tagline", "taglineEn", "price", "stock"].forEach(function (k) {
    var i = f.querySelector('[name="' + k + '"]');
    if (i) editing[k] = i.value;
  });
}
function clientProblems() {
  var p = [];
  if (editing.name.trim().length < 2) p.push(["name", "نام محصول را بنویسید (حداقل ۲ نویسه)."]);
  if (!(Math.round(Number(editing.price)) >= 1)) p.push(["price", "قیمت باید بزرگ‌تر از صفر باشد."]);
  if (!(Math.round(Number(editing.stock)) >= 0)) p.push(["stock", "موجودی یک عدد مساوی یا بزرگ‌تر از صفر است."]);
  if (!editing.image) p.push(["image", "عکس اصلی محصول را انتخاب کنید."]);
  editing.variants.forEach(function (v, i) {
    if (!v.fa.trim()) p.push(["var:" + i + ":fa", "نام فارسی رنگ‌بندی " + faDigits(i + 1) + " را بنویسید (یا آن را حذف کنید)."]);
  });
  return p;
}
function markProblems(probs) {
  Array.prototype.forEach.call(el("pedForm").querySelectorAll(".is-bad"), function (x) { x.classList.remove("is-bad"); });
  probs.forEach(function (p) {
    var t;
    if (p[0] === "image") t = el("pedForm").querySelector('.pick[data-pick="image"]');
    else if (p[0].indexOf("var:") === 0) {
      var parts = p[0].split(":");
      t = el("pedForm").querySelector('[data-v="' + parts[1] + '"][data-vf="' + parts[2] + '"]');
      if (t) t = t.closest(".fld");
    } else {
      t = el("pedForm").querySelector('[name="' + p[0] + '"]');
      if (t) t = t.closest(".fld");
    }
    if (t) t.classList.add("is-bad");
  });
  if (!probs.length) return;
  /* اولین مورد: پنجره تا آن اسکرول شود و فوکوس رویش برود */
  var first = el("pedForm").querySelector(".is-bad");
  if (first) {
    var d = first.closest("details");
    if (d) d.open = true;
    first.scrollIntoView({ block: "center", behavior: "smooth" });
    var input = first.querySelector("input, textarea, button");
    if (input) input.focus({ preventScroll: true });
  }
}
function saveEditor(ev) {
  ev.preventDefault();
  if (saving) return;
  readForm();
  var probs = clientProblems();
  markProblems(probs);
  if (probs.length) return pedMsg(probs[0][1], true);
  pedMsg("");
  var body = {
    name: editing.name.trim(),
    nameEn: editing.nameEn.trim(),
    type: editing.type.trim(),
    typeEn: editing.typeEn.trim(),
    tagline: editing.tagline.trim(),
    taglineEn: editing.taglineEn.trim(),
    price: Math.round(Number(editing.price)),
    stock: Math.max(0, Math.round(Number(editing.stock))),
    active: editing.active ? 1 : 0,
    image: editing.image,
    grid: editing.grid,
    specs: editing.specs,
    enSpecs: editing.enSpecs,
    variants: editing.variants.map(function (v) {
      return { id: v.id || "", fa: v.fa.trim(), en: v.en.trim(), swatch: v.swatch, image: v.image };
    }),
  };
  saving = true;
  var btn = el("pedSave");
  btn.disabled = true;
  btn.textContent = "در حال ذخیره…";
  api(editing.id ? "/api/admin/products/" + encodeURIComponent(editing.id) : "/api/admin/products", {
    method: editing.id ? "PUT" : "POST",
    body: JSON.stringify(body),
  })
    .then(function () {
      dirty = false;
      closeModal(true);
      loadProducts();
      flashMsg("productsMsg", "محصول ذخیره شد ✓");
    })
    .catch(function (err) {
      pedMsg(err.status ? faDigits(String(err.message).slice(0, 180)) : "ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.", true);
    })
    .then(function () {
      saving = false;
      if (btn.isConnected) { btn.disabled = false; btn.textContent = "ذخیره‌ی محصول"; }
    });
}
function deleteProduct() {
  if (!editing.id) return;
  if (!window.confirm("«" + editing.name + "» حذف شود؟\nاگر در سفارشِ ثبت‌شده‌ای استفاده شده باشد حذف نمی‌شود و باید به‌جایش غیرفعالش کنید.")) return;
  api("/api/admin/products/" + encodeURIComponent(editing.id), { method: "DELETE" })
    .then(function () {
      dirty = false;
      closeModal(true);
      loadProducts();
      flashMsg("productsMsg", "محصول حذف شد ✓");
    })
    .catch(function (err) {
      pedMsg(err.status ? faDigits(String(err.message).slice(0, 200)) : "حذف انجام نشد؛ دوباره تلاش کنید.", true);
    });
}

/* ---------- رویدادهای ویرایشگر (روی بدنه‌ی پنجره — عناصر پویا هستند) ---------- */
el("modalBody").addEventListener("input", function (e) {
  var t = e.target;
  if (!editing || !t.closest("#pedForm") || t.type === "checkbox") return;
  var name = t.getAttribute("name");
  var f;
  if (name) {
    editing[name] = t.value;
    dirty = true;
    f = t.closest(".fld");
    if (f) f.classList.remove("is-bad");
    return;
  }
  var r = t.getAttribute("data-r");
  if (r) {
    editing[r][Number(t.getAttribute("data-i"))][Number(t.getAttribute("data-j"))] = t.value;
    dirty = true;
    return;
  }
  var vf = t.getAttribute("data-vf");
  if (vf) {
    editing.variants[Number(t.getAttribute("data-v"))][vf] = t.value;
    dirty = true;
    f = t.closest(".fld");
    if (f) f.classList.remove("is-bad");
  }
});
el("modalBody").addEventListener("change", function (e) {
  var t = e.target;
  if (!editing) return;
  if (t.id === "pedFile") {
    var file = t.files && t.files[0];
    t.value = ""; /* انتخاب دوباره‌ی همان فایل هم رویداد می‌دهد */
    handleFile(file);
  } else if (t.name === "active" && t.type === "checkbox") {
    editing.active = t.checked;
    dirty = true;
  }
});
el("modalBody").addEventListener("click", function (e) {
  if (!editing) return;
  var t = e.target;
  var b;
  if ((b = t.closest("[data-add]"))) return addSpec(b.getAttribute("data-add"));
  if ((b = t.closest("[data-del]"))) return removeSpec(b.getAttribute("data-del"));
  if (t.closest("#pedAddVar")) {
    editing.variants.push({ fa: "", en: "", swatch: "#b98f4e", image: "" });
    dirty = true;
    renderVars();
    var last = el("pedVars").querySelector('.var-row:last-child input[data-vf="fa"]');
    if (last) last.focus();
    return;
  }
  if ((b = t.closest("[data-vdel]"))) {
    editing.variants.splice(Number(b.getAttribute("data-vdel")), 1);
    dirty = true;
    renderVars();
    return;
  }
  if (t.closest("#pedDel")) return deleteProduct();
  if (t.closest("[data-close]")) return closeModal();
  if ((b = t.closest(".pick-del"))) return setPick(b.closest(".pick").getAttribute("data-pick"), "");
  if ((b = t.closest(".pick-btn"))) {
    pickTarget = b.closest(".pick").getAttribute("data-pick");
    el("pedFile").click();
  }
});
el("modalBody").addEventListener("submit", function (e) {
  if (e.target && e.target.id === "pedForm") saveEditor(e);
});
