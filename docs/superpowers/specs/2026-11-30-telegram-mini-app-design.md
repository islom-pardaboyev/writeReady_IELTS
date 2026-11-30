# Telegram Mini App

30-noyabr, 2026. Holati: tasdiqlangan (C + A), qurilgan.

## Nima uchun
Bot foydalanuvchilarining katta qismi WriteReady bilan birinchi marta botda tanishadi va saytga hech qachon kirmaydi. Mini App ularga saytning to'liq imkoniyatlarini Telegram'dan chiqmasdan beradi. Daily practice'ni esa xabarlardan ko'ra qulayroq va ko'rinarliroq qiladi: streak, hafta, xatolar ro'yxati. Kompyuterdagi talabalar ham Telegram orqali kira oladi.

## Maqsadlar
1. Botdagi menyu tugmasi ("Open WriteReady") Mini App'ni ochadi: telefonda, Telegram Desktop'da va Telegram Web'da.
2. **Hamma uchun, hisob ulanmasdan:** Telegram home ekrani: streak, hafta, bugungi savol (shu yerda javob beriladi), xatolarim, "Insho tekshirish".
3. **Hisobi ulangan talaba:** Mini App'ni ochishi bilan saytga avtomatik kiradi va saytning hamma qismi (Dashboard, Practice, Mock exam, hisobotlar, planlar) Mini App ichida ishlaydi.
4. **Hisobi ulanmagan talaba:** "Connect account" tugmasi. U brauzerda saytga kiradi yoki ro'yxatdan o'tadi, Telegram'ga qaytadi va shundan keyin doim avtomatik kiradi.
5. **Brauzerda:** saytning kirish sahifasida "Log in with Telegram" tugmasi. U faqat ulangan hisoblar uchun ishlaydi.

## Maqsad emas
- Emailsiz sayt hisobini avtomatik ochish (u tanlanmadi).
- Talabaning o'z xatolaridan mashq (keyinga qoldirildi).
- Telegram Stars orqali to'lov. Planlar hozirgidek sotiladi.
- Saytni Mini App uchun qayta chizish. Sayt sahifalari o'zgarmaydi, faqat Telegram ichida ochiladi.

## Bu muvaffaqiyatsizlik bo'ladi, agar
- Begona odam boshqa talabaning Telegram id'sini yuborib, uning hisobiga kira olsa. Har bir so'rov Telegram imzosi bilan tekshirilishi shart.
- Bitta savol uchun daily practice ikki marta yuborilsa (Mini App'da ham, cron'da ham).
- Oddiy brauzerdagi sayt sekinlashsa yoki o'zgarsa.

## Yondashuvlar
- **A.** Butun saytni ochish va avtomatik kirish.
- **B.** Alohida kichik Telegram ilovasi.
- **C.** B'dagi home ekrani bilan ochiladi, saytga o'tiladi. **Tanlandi: C + A.** Sayt allaqachon telefonga mos va hamma funksiyaga ega. Home ekrani esa ulanmagan talabaga ham birinchi soniyadanoq foydali narsa beradi.

## Hammasi qanday bog'lanadi
Sayt va Mini App bitta React ilova, bitta domen. Mini App bu shunchaki `writeready.uz/app` manzili, Telegram uni o'z oynasida ochadi.

```
Bot menyu tugmasi ──► writeready.uz/app  (Telegram ichida)
                         │ Telegram imzolangan initData beradi
                         ▼
                 POST /api/tg-app  ── imzoni bot token bilan tekshiradi
                         │            bot_users/<telegramId> ni o'qiydi
            ┌────────────┴─────────────┐
     hisob ulangan                hisob ulanmagan
  customToken qaytaradi        faqat practice ma'lumoti
  → saytga avtomatik kirish    → home ekrani + "Connect account"
            │
   Home ekrani: streak, hafta, bugungi savol, xatolarim
   + Dashboard / Practice / Mock exam / Hisobotlar tugmalari
     (saytning mavjud sahifalari, shu oynada)
```

- Daily practice ma'lumoti botdagi bilan bir joyda (`bot_users`) qoladi. Bot va Mini App bir xil funksiyalardan foydalanadi (`dailyPractice.ts`), shuning uchun streak, hafta va xatolar ikkala joyda bir xil ko'rinadi.
- Bugungi savol bir marta tanlanadi va saqlanadi (`todayQuestion: {day, id}`). Talaba Mini App'ni cron'dan oldin ochib javob bersa, cron o'sha kuni xabar yubormaydi. Cron yuborgan bo'lsa, Mini App o'sha savolni ko'rsatadi.
- Telegram ichidagi saytda yuqorida Telegram'ning "orqaga" tugmasi ishlaydi va home ekraniga qaytaradi. Ranglar Telegram'ning kunduzgi yoki tungi rejimiga moslashadi.

## Server: `/api/tg-app` (mavjud `api/combined.ts` yo'naltirishi orqali)
Har bir so'rov `initData` olib keladi. Server uni Telegram qoidasi bo'yicha tekshiradi: HMAC-SHA256, kalit `WebAppData` + bot token, `auth_date` 24 soatdan eski bo'lmasligi kerak. Amallar:
- `open`: practice holati (streak, hafta, bugungi savol va uning javobi berilganmi, xatolar soni), `connected` va ulangan bo'lsa `customToken`.
- `answer {id, option}`: botdagi bilan bir xil hisoblash. Javob, izoh va yangilangan holat qaytariladi.
- `more`: takrorlash uchun yana bir savol.
- `mistakes`: xatolar ro'yxati (savol, to'g'ri javob, izoh).
- `connect`: "Connect" havolasini yaratadi (`/tg/<code>`, botdagi bilan bir xil) va URL'ni qaytaradi.
- `check`: botga "inshoni yuboring" xabarini jo'natadi va Mini App yopiladi. Insho botda odatdagidek tekshiriladi.

## Brauzerda "Log in with Telegram"
Telegram Login Widget (`telegram.org/js/telegram-widget.js`). Widget imzolagan ma'lumot `/api/tg-app` ga `action: 'login'` bilan yuboriladi. Tekshiruv boshqacha: kalit = bot token'ning SHA-256 hashi. Telegram id'ga hisob ulangan bo'lsa, `customToken` qaytadi. Ulanmagan bo'lsa: "Avval botda /account → Connect".
**Sizdan bitta qo'lda qilinadigan ish:** BotFather → `/setdomain` → `writeready.uz`. Busiz widget ishlamaydi.

## Mening qarorlarim (tekshiring)
- Manzil `writeready.uz/app`. Menyu tugmasi matni "Open WriteReady". Uni kod (`setChatMenuButton`) har soatlik tekshiruvda o'rnatadi, BotFather kerak emas.
- Mini App interfeysi inglizcha bo'ladi, bot va sayt qanday bo'lsa shunday.
- Telegram skripti (`telegram-web-app.js`) faqat `/app` sahifasida va Telegram ichida ochilgan saytda yuklanadi. Oddiy sayt o'zgarmaydi.
- Repoga test fayllari qo'shilmaydi. Tekshirish scratchpad'dagi skriptlar bilan qilinadi.
- Commit qilinadi, lekin push qilinmaydi, siz aytmaguningizcha.

## Quruvchiga qoldirilgan
Home ekranining aniq dizayni (saytning mavjud uslubida), xato matnlari va yuklanish holatlari.
