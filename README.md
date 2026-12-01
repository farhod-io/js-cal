# CallJS (`JS daftar`) — O‘zbek tilidagi JavaScript o‘quv platformasi

CallJS — JavaScript sintaksisini tanish, kod bajarilish tartibini kuzatish, xatolarni topib tuzatish va mustaqil kod yozish ko‘nikmasini shakllantirish uchun yaratilgan statik veb-ilova (Vanilla HTML, CSS, JavaScript + PWA).

## Joriy qamrov

- **87 ta dars** (13 bosqichga ajratilgan; 1–12 asosiy yo‘l = 64 ta dars, 13-bosqich = 23 ta ixtiyoriy advanced va Node.js/MDN mavzusi)
- **268 ta intervyu va tekshiruv savoli** (har birida kod, 4 variant, to‘g‘ri/noto‘g‘ri variant izohi va qadam-baqadam tahlil)
- **33 ta kod o‘qish laboratoriyasi** (avval natijani taxmin qilish, satrma-satr izoh, keyin kichik o‘zgartirish mashqi)
- **Interaktiv demolar:** Scope/Hoisting (`scope-demo.js`), Truthy/Falsy (`truthy-demo.js`)
- **AI test generatori:** Faqat foydalanuvchi o‘qilgan deb belgilagan darslar asosida qo‘shimcha test yaratadi (Gemini, DeepSeek yoki OpenAI-mos API kaliti bilan)

## O‘quv bosqichlari (`window.lessonStages`)

1. **1-bosqich: Console, qiymatlar, o‘zgaruvchilar va turlar** (6 dars)
2. **2-bosqich: Operatorlar, expression/statement, shartlar va tsikllar** (6 dars)
3. **3-bosqich: Funksiyalar, bajarilish tartibi va funksiya qiymat sifatida** (4 dars)
4. **4-bosqich: Obyekt va massiv asoslari, reference va destructuring** (6 dars)
5. **5-bosqich: Callback, map/filter/reduce va massiv metodlari** (2 dars)
6. **6-bosqich: Scope, hoisting, TDZ, call stack, lexical environment va closure** (6 dars)
7. **7-bosqich: this, call/apply/bind, arrow va strict mode** (2 dars)
8. **8-bosqich: Error handling, debugger va modullar** (5 dars)
9. **9-bosqich: Brauzer, DOM, eventlar, formalar va storage** (7 dars)
10. **10-bosqich: Timer, Promise, async/await, event loop va Fetch** (7 dars)
11. **11-bosqich: Prototype, class va property descriptorlar** (4 dars)
12. **12-bosqich: Amaliy patternlar, testlar, vositalar va Core tahlil** (9 dars)
13. **13-bosqich: Ixtiyoriy chuqur mavzular, Node.js va MDN standartlari** (23 dars, *Ixtiyoriy Advanced*)

## Fayl tuzilmasi

- `data.js` — `window.lessons`, `window.lessonStages`, `window.interviewQuestions` va `window.codeLabs` yagona ma’lumot manbai.
- `app.js` — navigatsiya, roadmap, qadamma-qadam/to‘liq dars ko‘rinishi, testlar, laboratoriyalar, AI test va `localStorage` (`jsdaftar_progress_v1`) boshqaruvi.
- `index.html`, `style.css`, `theme.js` — sahifa tuzilishi, dizayn (yorug‘/qorong‘i rejim) va PWA ulanishi.
- `scope-demo.js`, `truthy-demo.js` — darslar ichidagi jonli interaktiv demolar.
- `sw.js`, `manifest.webmanifest` — oflayn kesh va PWA konfiguratsiyasi.
- `tests/` — `node:test` asosidagi avtomatik tekshiruvlar.

## Ishga tushirish: `file://` va `localhost` farqi

- **To‘g‘ridan-to‘g‘ri fayl (`file://`):** `index.html` faylini brauzerda ikki marta bosib ochish mumkin. Barcha 87 dars, 268 savol, 33 laboratoriya va `localStorage` progressi ishlaydi.
- **Lokal HTTP server (`localhost` / HTTPS):** PWA o‘rnatish, `sw.js` Service Worker orqali oflayn keshlash hamda ES modullar / Web Workers / Atomics misollarini brauzerda tekshirish uchun lokal serverdan ochish kerak:

```bash
python3 -m http.server 8080
# keyin brauzerda http://localhost:8080 ni oching
```

> Eslatma: **AI Test** bo‘limi tashqi AI provayderiga HTTP so‘rov yuboradi, shuning uchun u oflayn rejimda ishlamaydi va foydalanuvchining o‘z API kalitini talab qiladi (kalitlar faqat brauzeringizdagi `localStorage` da saqlanadi).

## Avtomatik testlar

Node.js (`node:test`) orqali barcha tekshiruvlarni ishga tushirish:

```bash
node --test tests/*.test.cjs
```

Test to‘plamlari (`tests/`):
- `ai.test.cjs` — AI test generatsiyasi, provayderlar izolyatsiyasi, bekor qilish va retry mantiqi.
- `core-reading.test.cjs` — Core tahlil darslari va bajariladigan misollar.
- `course-content.test.cjs` — asosiy/async/Node/ES module darslari va kutilgan konsol natijalari.
- `curriculum-qa.test.cjs` — 87 dars, 13 bosqich, 268 savol, 33 lab, siklsiz prerequisite zanjiri, faktik tuzatishlar va UI/progress mosligi.
- `lessons.test.cjs` — dars bosqichlari, qadamma-qadam ko‘rinish va `localStorage` tiklanishi.
- `offline-update.test.cjs` — Service Worker onlayn yangilash va oflayn kesh fallback mantiqi.
- `pedagogy.test.cjs` — `learningGuide`, `learningPractice` va tuzatilgan debug/warmup kodlari.
- `pwa.test.cjs` — `manifest.webmanifest`, `sw.js` va `index.html` PWA tekshiruvlari.
- `strings.test.cjs` — String darsi misollari va yakuniy mashqlar.
- `theme.test.cjs` — yorug‘/qorong‘i tema saqlanishi va tablararo sinxronlash.

## Mazmun va regressiya tekshiruvi (2026-12-01)

Savol kodlaridagi kommentga yashiringan chaqiruvlar, constructor chaqiruvi,
Intl timezone misoli va non-strict string sharti aniqlashtirildi. Lablarning
prediction/modify vazifalari bajariladigan kodga moslashtirildi. Xotira
boshqaruvi va path.join izohlaridagi ortiqcha kafolatlar olib tashlandi.

Variantlar savol ID siga bog‘liq barqaror tartibda ko‘rsatiladi; qayta ochishda
joylashuv o‘zgarmaydi. Saqlangan javoblar asl variant indeksiga bog‘langanicha
qoladi. Feedbackdagi harflar ham ekrandagi tartibga mos. A/B/C/D kod yorliqlariga
bevosita murojaat qiladigan savollar asl tartibda qoladi.

Avtomatik tekshiruv: **41 ta test o‘tdi**. Yangi regressiyalar savol kodining
kutilgan xatosi, lab yechimlari, variantlar tartibi va eski progress bilan
moslikni tekshiradi. Advanced kontent tekshiruvi endi `javascript` runtime
misollarini ham bajaradi. PWA kesh versiyasi: `js-daftar-cache-v21`.

### Alohida haqiqiy brauzer sinovi

`tests/browser-smoke.cjs` — ixtiyoriy integratsiya sinovi. Playwright va uning
Chromium brauzeri oldindan mavjud bo‘lishi kerak. So‘ng:

```sh
node tests/browser-smoke.cjs
```

`PLAYWRIGHT_MODULE` orqali mavjud Playwright modulining yo‘lini, `CHROME_PATH`
orqali mavjud Chrome executable yo‘lini berish mumkin. Oddiy unit testlar
bu qo‘shimcha paketga bog‘liq emas; skript paket o‘rnatmaydi.

Skript faqat loopback HTTP server va alohida test browser contextidan
foydalanadi. 375/1280px da 14 sahifa holati, haqiqiy oflayn reload, saqlangan
quiz javobi, darsdagi Workerning success/error holati, ArrayBuffer transferi
va ikki Worker bilan atomar hisobni tekshiradi. Skrinshotlar vaqtinchalik
papkaga yoziladi; ular avtomatik layout tekshiruvining o‘rniga vizual ko‘rik
bajarildi degani emas. COOP/COEP headerlari faqat test serverida yoqiladi.

### Haqiqiy brauzer natijalari (2026-12-01)

Foydalanuvchi lokal HTTP serverni ishga tushirgach Chrome orqali tekshirildi:
- Dars va bosh sahifa ochildi; desktop ko‘rinishi skrinshotda ko‘rildi.
- 375px da reference darsi, test, laboratoriya va roadmap tekshirildi;
  o‘lchangan sahifalarda document scrollWidth 375px bo‘lib qoldi.
- To‘g‘ri javob, noto‘g‘ri javob izohi va variant harflari mosligi tekshirildi.
- Javob va uning izohi reload dan keyin saqlandi.
- Laboratoriyada 66 ta practice blok (33 lab) ko‘rindi.
- O‘qilgan dars bo‘lmaganda AI sahifasi test yaratishga o‘tkazmaydi.
- `tests/browser-check.html` sahifasida darsdagi Worker kodi bilan
  21 → 42, xatoni onerror orqali ushlash va cleanup sinovlari o‘tdi.
- Haqiqiy Workerga ArrayBuffer uzatish: yuboruvchida 0 bayt,
  Workerda 16 bayt va boshlang‘ich 42 qiymati saqlandi.

Worker sinovlarini qaytarish uchun lokal serverda
`/tests/browser-check.html` sahifasini ochib tugmani bosing. Test yordamchilari
asosiy ilovaga ulanmagan va PWA kesh ro‘yxatiga kiritilmagan.

**Hali tasdiqlanmagan:** tarmoq uzilgan holda haqiqiy reload;
SharedArrayBuffer/Atomics brauzer sinovi (Python serverda
crossOriginIsolated=false, COOP/COEP headerlari yo‘q); jonli AI API so‘rovi.
`browser-smoke.cjs` hali bajarilmadi, sintaksisi tekshirildi.
Brauzer logida ad-blocker kengaytmasidan JSON parse xatosi kuzatildi;
u CallJS skriptidan kelmagan. Vizual ko‘rik barcha sahifa va barcha
brauzerlarning to‘liq accessibility auditi emas.


### JS Core darslarini chuqurlashtirish

20 ta mavjud darsga qo‘shimcha tushuntirish, ishlaydigan kod, bajarilish
jadvali, taqqoslovchi izoh va javobi dastlab yopiq mustaqil kod tahlili
qo‘shildi. Mavzular: funksiyalar, massiv metodlari, scope, TDZ, closures,
this, Promise, event loop, reference/mutatsiya, coercion, evaluation order,
destructuring/spread, prototype, xatolar, modullar, debugger, descriptorlar,
iterator/generator, Proxy/Reflect va xotira boshqaruvi.

Mavjud dars va savol IDlari, 13 bosqichli tartib saqlandi. Darslar soni
87 bo‘lib qoladi; yangi material shu darslarning ichida ko‘rinadi.
`tests/core-expansion.test.cjs` 38 ta oddiy/asinxron misolni, ikkita haqiqiy
ko‘p faylli modul misolini va javoblarning yopiq renderini tekshiradi.
Bu qo‘shimchalar uchun alohida haqiqiy brauzer ko‘rigi hali bajarilmagan.


### Mustaqil tahlil bo‘limi

`#practice` menyusida 18 ta mashq bor: 13 bosqich yakuniy mashqi (13-bosqich
uchun ixtiyoriy), 3 ta aralash kod tahlili, 4 faylli savat loyihasi va
Debugger bilan amaliy mashq. Roadmap har bosqichdan mos mashqqa olib boradi.
Har mashqda natija/sabab yozish maydoni, kodni o‘zgartirish topshirig‘i,
yopiq yechim, o‘zini tekshirish mezonlari va tegishli darsga havola mavjud.

Matn avtomatik baholanmaydi; belgilangan mezonlar o‘zini tekshirish uchun.
Javoblar va belgilar `jsdaftar_reading_practice_v1` kalitida saqlanadi;
mavjud dars progressi o‘zgartirilmaydi. Saqlash bloklansa foydalanuvchiga
xabar ko‘rsatiladi. Ilova foydalanuvchi kiritgan kodni bajarmaydi.

`tests/integrated-practice.test.cjs` barcha 17 bir faylli misol natijasini,
haqiqiy 4 faylli modul loyihasini va uning o‘zgartirilgan natijasini,
bosqich/dars havolalarini, yopiq javoblarni, draft tiklanishini va HTML
escapingni tekshiradi. To‘liq `node --test tests/*.test.cjs`: 48/48 o‘tdi.
Yangi bo‘limning haqiqiy brauzerda mobil/desktop vizual ko‘rigi hali qilinmagan.

### Telegram @javascript masalalari — birinchi to‘plam

`#practice/telegram` sahifasiga ochiq kanalning 9 ta kodli posti qo‘shildi:
3616, 3618, 3621, 3623, 3625, 3627, 3629, 3631, 3633.
Bu butun kanal arxivi emas: ko‘rilgan oxirgi sahifadagi kodli masalalar.
So‘rovnoma ovozlari to‘g‘ri javob manbasi sifatida ishlatilmadi.
Har masalada asl post havolasi, daraja, yopiq o‘zbekcha qadamli tahlil,
o‘zgartirish mashqi va tegishli darsga havola mavjud.

3618 dagi `export {}` saqlandi; 3625 dagi arrow `this` masalasi aniq ES
modul muhitida tekshirildi va oddiy browser scriptidan farqi yozildi.
`undefined` natija nullga aylantirilmasdan ko‘rsatiladi.
`tests/telegram-challenges.test.cjs` barcha 9 kod natijasini (ikkitasini
haqiqiy .mjs fayllarda), manba havolalarini va alohida bo‘lim renderini
tekshiradi. To‘liq test to‘plami: 51/51 o‘tdi. Yangi bo‘lim uchun haqiqiy
brauzer vizual tekshiruvi hali bajarilmagan.

### Telegram — ikkinchi to‘plam

Yana 10 ta post qo‘shildi: 3596, 3598, 3600, 3602, 3604, 3606, 3608,
3610, 3612, 3614. Jami 19 ta Telegram masalasi mavjud. Har biri original
kod, manba, o‘zbekcha qadamli tahlil va o‘zgartirish mashqi bilan berilgan.
3612 dagi block function uchun ES modul muhiti aniq belgilangan.
Barcha 19 ta kod natijasi avtomatik bajarib tekshirildi; umumiy testlar 51/51.

Davom ettirish nuqtasi: https://t.me/s/javascript?before=3595 .
3595 so‘rovnomasining oldingi kodli posti hali olinmagan. 3596–3634 oralig‘idagi
ko‘rilgan kodli challenge postlari kiritilgan; so‘rovnomalar bir masalaning
ikkinchi nusxasi sifatida qo‘shilmadi, yangilik postlari esa mashq emas.
Undan oldingi arxiv hali ko‘rib chiqilmagan, qolgan masalalarning aniq soni
hozircha noma’lum. Yangi bo‘limning mobil/desktop vizual ko‘rigi ham qolgan.

### Darajaga mos Telegram mashqlari

`#practice/current-level` — 7 ta yangi tanlangan mashq: 3586, 3563, 3589,
3569, 3575, 3557, 3565. Tartib: string/tenglik → nullish/shart → coercion →
obyekt kalitlari → reduce yo‘nalishi → this/bind → allSettled.
Har birida ochiladigan yordamchi ishora mavjud. Bu tanlov suhbatdagi
mustahkamlash ehtiyojiga asoslangan, avtomatik diagnostika natijasi emas.
Telegramdagi jami masalalar: 26. Testlar: 52/52 o‘tdi; async misol ham
haqiqiy Promise va timer bilan bajarildi.
3555–3594 sahifalari tanlab ko‘rildi: generator, Proxy, private class va
boshqa murakkab postlarning barchasi import qilinmadi. Eski arxiv uchun
navbatdagi sahifa: https://t.me/s/javascript?before=3555 .
