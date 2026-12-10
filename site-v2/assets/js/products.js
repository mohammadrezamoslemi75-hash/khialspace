/* =====================================================================
   فضای خیال — داده محصولات (کاتالوگ جاقلمی و جاشمعی)
   ---------------------------------------------------------------------
   قیمت‌ها «نمونه» هستند (فروشگاه نمایشی)؛ برای تغییر فقط عدد را عوض کنید.
   wall: true یعنی محصول روی دیوار هیرو آویزان می‌شود.
   soft: true یعنی عکس پس‌زمینه‌دار است و بی‌برش (contain) نشان داده می‌شود.
   en: متن‌های انگلیسی برای حالت EN.
   variants: رنگ‌بندی — key/نام/رنگ نمونه/عکس هر رنگ.
   grid: عکسِ نمای دیگر (زاویه) که در کاشی کالکشن نشان داده می‌شود.
   ===================================================================== */

window.KHIAL_PRODUCTS = [
  {
    id: "pencyl",
    name: "جاقلمی استوانه",
    type: "جاقلمی",
    tagline: "استوانه‌ی فلزی با نقش خوشنویسی و پایه‌ی چوبی؛ در سه رنگ.",
    price: 1550000, /* قیمت نمونه — قابل ویرایش */
    image: "assets/img/prod-pencyl-gold.jpg?v=44",
    grid: "assets/img/prod-pencyl-gold-angle.jpg?v=44",
    specs: [
      ["متن اثر", "«فقیر و خسته به درگاهت آمدم، رحمی»"],
      ["ابعاد", "قطر ۷٫۵ × ارتفاع ۱۲ سانتی‌متر"],
      ["متریال", "فلز آبکاری‌شده و چوب"],
      ["کاربرد", "جاقلمی"],
    ],
    en: {
      name: "CYLINDER",
      type: "Pen Holder",
      tagline: "A metal cylinder with calligraphy cut-outs on a wooden base; three finishes.",
      specs: [
        ["Script", "\u201cI came to your door, poor and weary; have mercy\u201d"],
        ["Dimensions", "\u00d8 7.5 \u00d7 H 12 cm"],
        ["Material", "Plated metal & wood"],
        ["Use", "Pen holder"],
      ],
    },
    variants: [
      { key: "gold", fa: "طلایی", en: "Gold", swatch: "#b98f4e", image: "assets/img/prod-pencyl-gold.jpg?v=44" },
      { key: "silver", fa: "نقره‌ای", en: "Silver", swatch: "#b9bec4", image: "assets/img/prod-pencyl-silver.jpg?v=44" },
      { key: "olive", fa: "زیتونی مات", en: "Matte Olive", swatch: "#73764b", image: "assets/img/prod-pencyl-olive.jpg?v=44" },
    ],
    wall: true,
    soft: true,
  },
  {
    id: "candles",
    name: "جاشمعی کوچک",
    type: "جاشمعی",
    tagline: "جاشمعی استوانه‌ای کوچک با سیاه‌مشق نستعلیق.",
    price: 1250000, /* قیمت نمونه — قابل ویرایش */
    image: "assets/img/prod-candles-shadow.jpg?v=44",
    specs: [
      ["متن اثر", "سیاه‌مشق نستعلیق"],
      ["ابعاد", "قطر ۷٫۵ × ارتفاع ۵٫۵ سانتی‌متر"],
      ["متریال", "فلز آبکاری‌شده و چوب"],
      ["کاربرد", "جاشمعی"],
    ],
    en: {
      name: "SMALL HOLDER",
      type: "Candle Holder",
      tagline: "A small cylinder candle holder with Nastaliq calligraphy practice.",
      specs: [
        ["Script", "Nastaliq calligraphy practice"],
        ["Dimensions", "\u00d8 7.5 \u00d7 H 5.5 cm"],
        ["Material", "Plated metal & wood"],
        ["Use", "Candle holder"],
      ],
    },
    wall: true,
    soft: true,
  },
  {
    id: "candlel",
    name: "جاشمعی بزرگ",
    type: "جاشمعی",
    tagline: "جاشمعی استوانه‌ای؛ غزل حافظ بر بدنه بریده شده.",
    price: 1500000, /* قیمت نمونه — قابل ویرایش */
    image: "assets/img/prod-candlel-gold.jpg?v=44",
    specs: [
      ["متن اثر", "«به بوی زلف و رخت می‌روند می‌آیند» (حافظ)"],
      ["ابعاد", "قطر ۹ × ارتفاع ۷٫۵ سانتی‌متر"],
      ["متریال", "فلز آبکاری‌شده و چوب"],
      ["کاربرد", "جاشمعی"],
    ],
    en: {
      name: "LARGE HOLDER",
      type: "Candle Holder",
      tagline: "A large cylinder candle holder carrying a Hafez ghazal cut into the body.",
      specs: [
        ["Script", "\u201cThey come and go, drawn by the scent of your hair\u201d (Hafez)"],
        ["Dimensions", "\u00d8 9 \u00d7 H 7.5 cm"],
        ["Material", "Plated metal & wood"],
        ["Use", "Candle holder"],
      ],
    },
    variants: [
      { key: "gold", fa: "طلایی", en: "Gold", swatch: "#b98f4e", image: "assets/img/prod-candlel-gold.jpg?v=44" },
      { key: "olive", fa: "زیتونی مات", en: "Matte Olive", swatch: "#73764b", image: "assets/img/prod-candlel-olive.jpg?v=44" },
    ],
    wall: true,
    soft: true,
  },
  {
    id: "pen4",
    name: "جاقلمی قطر ۴",
    type: "جاقلمی",
    tagline: "جاقلمی باریک و کشیده با سیاه‌مشق نستعلیق.",
    price: 1650000, /* قیمت نمونه — قابل ویرایش */
    image: "assets/img/prod-pen4-gold.jpg?v=44",
    specs: [
      ["متن اثر", "سیاه‌مشق نستعلیق"],
      ["ابعاد", "قطر ۴ × ارتفاع ۲۵ سانتی‌متر"],
      ["متریال", "فلز آبکاری‌شده و چوب"],
      ["کاربرد", "جاقلمی"],
    ],
    en: {
      name: "SLIM \u00d84",
      type: "Pen Holder",
      tagline: "A slim, tall pen holder with Nastaliq calligraphy practice.",
      specs: [
        ["Script", "Nastaliq calligraphy practice"],
        ["Dimensions", "\u00d8 4 \u00d7 H 25 cm"],
        ["Material", "Plated metal & wood"],
        ["Use", "Pen holder"],
      ],
    },
    variants: [
      { key: "gold", fa: "طلایی", en: "Gold", swatch: "#b98f4e", image: "assets/img/prod-pen4-gold.jpg?v=44" },
      { key: "olive", fa: "زیتونی مات", en: "Matte Olive", swatch: "#73764b", image: "assets/img/prod-pen4-olive.jpg?v=44" },
      { key: "shadow", fa: "شادو", en: "Shadow", swatch: "#4a4e55", image: "assets/img/prod-pen4-shadow.jpg?v=44" },
    ],
    wall: true,
    soft: true,
  },
  {
    id: "penreed",
    name: "جاقلمی طرح قلم‌نی",
    type: "جاقلمی",
    tagline: "بدنه‌ی مشبک با طرح قلم‌نی؛ سیاه‌مشق نستعلیق.",
    price: 1650000, /* قیمت نمونه — قابل ویرایش */
    image: "assets/img/prod-penreed-olive.jpg?v=44",
    grid: "assets/img/prod-penreed-olive-angle.jpg?v=44",
    specs: [
      ["متن اثر", "سیاه‌مشق نستعلیق"],
      ["ابعاد", "قطر ۷٫۵ × ارتفاع ۱۸ سانتی‌متر"],
      ["متریال", "فلز آبکاری‌شده و چوب"],
      ["کاربرد", "جاقلمی"],
    ],
    en: {
      name: "REED PEN",
      type: "Pen Holder",
      tagline: "An openwork body after the reed pen; Nastaliq calligraphy practice.",
      specs: [
        ["Script", "Nastaliq calligraphy practice"],
        ["Dimensions", "\u00d8 7.5 \u00d7 H 18 cm"],
        ["Material", "Plated metal & wood"],
        ["Use", "Pen holder"],
      ],
    },
    variants: [
      { key: "olive", fa: "زیتونی مات", en: "Matte Olive", swatch: "#73764b", image: "assets/img/prod-penreed-olive.jpg?v=44" },
      { key: "shadow", fa: "شادو", en: "Shadow", swatch: "#4a4e55", image: "assets/img/prod-penreed-shadow.jpg?v=44" },
    ],
    wall: true,
    soft: true,
  },
  {
    id: "candlepyr",
    name: "جاشمعی هرمی",
    type: "جاشمعی",
    tagline: "فرم هرمی با نقش خط؛ در دو رنگ.",
    price: 1350000, /* قیمت نمونه — قابل ویرایش */
    image: "assets/img/prod-pyr-gold.jpg?v=44",
    grid: "assets/img/prod-pyr-gold-angle.jpg?v=44",
    specs: [
      ["متن اثر", "«عطر بوی تو گرفته عالمی را»"],
      ["ابعاد", "۸ × ۸ × ۸ سانتی‌متر"],
      ["متریال", "فلز آبکاری‌شده و چوب"],
      ["کاربرد", "جاشمعی"],
    ],
    en: {
      name: "PYRAMID",
      type: "Candle Holder",
      tagline: "A pyramid form with calligraphy cut-outs; two finishes.",
      specs: [
        ["Script", "\u201cThe whole world has taken your scent\u201d"],
        ["Dimensions", "8 \u00d7 8 \u00d7 8 cm"],
        ["Material", "Plated metal & wood"],
        ["Use", "Candle holder"],
      ],
    },
    variants: [
      { key: "gold", fa: "طلایی براق", en: "Polished Gold", swatch: "#c9a24a", image: "assets/img/prod-pyr-gold.jpg?v=44" },
      { key: "olive", fa: "زیتونی", en: "Olive", swatch: "#73764b", image: "assets/img/prod-pyr-olive.jpg?v=44" },
    ],
    wall: true,
    soft: true,
  },
  {
    id: "pencube",
    name: "جاقلمی مکعبی",
    type: "جاقلمی",
    tagline: "مکعبی با دو غزل حافظ؛ بلندترین اثر کالکشن.",
    price: 1750000, /* قیمت نمونه — قابل ویرایش */
    image: "assets/img/prod-pencube-gold.jpg?v=44",
    grid: "assets/img/prod-pencube-angle.jpg?v=44",
    specs: [
      ["متن اثر", "«به بوی زلف و رخت می‌روند و می‌آیند، صبا به غالیه‌سایی و گل به جلوه‌گری» (حافظ)"],
      ["ابعاد", "طول ۷ × عرض ۷ × ارتفاع ۱۴ سانتی‌متر"],
      ["متریال", "فلز آبکاری‌شده و چوب"],
      ["کاربرد", "جاقلمی"],
    ],
    en: {
      name: "CUBE",
      type: "Pen Holder",
      tagline: "A cube carrying two Hafez ghazals; the tallest piece of the collection.",
      specs: [
        ["Script", "\u201cThey come and go, drawn by the scent of your hair; the east wind plays the matchmaker\u201d (Hafez)"],
        ["Dimensions", "L 7 \u00d7 W 7 \u00d7 H 14 cm"],
        ["Material", "Plated metal & wood"],
        ["Use", "Pen holder"],
      ],
    },
    variants: [
      { key: "gold", fa: "طلایی", en: "Gold", swatch: "#b98f4e", image: "assets/img/prod-pencube-gold.jpg?v=44" },
      { key: "shadow", fa: "شادو", en: "Shadow", swatch: "#4a4e55", image: "assets/img/prod-pencube-shadow.jpg?v=44" },
    ],
    wall: true,
    soft: true,
  },
  {
    id: "candlecube",
    name: "جاشمعی مکعبی",
    type: "جاشمعی",
    tagline: "مکعب کوچک با غزل حافظ؛ هم‌خانواده‌ی جاقلمی مکعبی.",
    price: 1350000, /* قیمت نمونه — قابل ویرایش */
    image: "assets/img/prod-candlecube-gold.jpg?v=44",
    grid: "assets/img/prod-candlecube-shadow-angle.jpg?v=44",
    specs: [
      ["متن اثر", "«به بوی زلف و رخت می‌روند و می‌آیند» (حافظ)"],
      ["ابعاد", "طول ۷ × عرض ۷ × ارتفاع ۷٫۵ سانتی‌متر"],
      ["متریال", "فلز آبکاری‌شده و چوب"],
      ["کاربرد", "جاشمعی"],
    ],
    en: {
      name: "CUBE LITE",
      type: "Candle Holder",
      tagline: "A small cube with a Hafez ghazal; kin to the cube pen holder.",
      specs: [
        ["Script", "\u201cThey come and go, drawn by the scent of your hair\u201d (Hafez)"],
        ["Dimensions", "L 7 \u00d7 W 7 \u00d7 H 7.5 cm"],
        ["Material", "Plated metal & wood"],
        ["Use", "Candle holder"],
      ],
    },
    variants: [
      { key: "gold", fa: "طلایی", en: "Gold", swatch: "#b98f4e", image: "assets/img/prod-candlecube-gold.jpg?v=44" },
      { key: "shadow", fa: "شادو", en: "Shadow", swatch: "#4a4e55", image: "assets/img/prod-candlecube-shadow.jpg?v=44" },
    ],
    wall: true,
    soft: true,
  },
];

/* متن‌های ثابت برند */
window.KHIAL_TEXT = {
  shop: "فضای خیال",
  enShop: "Khial Space",
  latin: "KHIAL SPACE",
  wordmark: "خیال",
  email: "hello@khialspace.com",
  site: "https://www.khialspace.com",
  instagram: "https://instagram.com/khial.space",
  address: "تهران، خیابان آزادی، بلوار اشرفی اصفهانی، خیابان مسکن، پلاک ۷۹",
  demo: {
    name: "کاربر نمونه",
    phone: "۰۹۱۲ ۳۴۵ ۶۷۸۹",
    email: "shoma@example.com",
    address: "تهران، خیابان نمونه، پلاک ۱۲",
    addressEn: "Tehran, Sample Street, No. 12",
    province: "تهران",
    city: "تهران",
    postalCode: "۱۱۱۱۱۱۱۱۱۱",
    card: "6037 9912 3456 7890",
    expiry: "08 / 29",
    cvc: "123",
  },
};
