# Daily practice: replacing the daily word

29-noyabr, 2026. Holati: loyiha, tasdiqlanmagan. Commit qilinmagan.

## Nima uchun
Hozirgi daily word har kuni bitta so'z yuboradi va u so'z boshqa qaytmaydi. Bitta so'zni eslab qolish uchun uni 6–12 marta uchratish kerak. So'z boyligi esa Writing balining atigi 25 foizi. Maqsad: talaba kuniga taxminan **30 soniya** sarflab, to'rtala mezon bo'yicha o'sishi va eski narsalarni qayta eslashi. Tadqiqot: `docs/research/2026-11-29-daily-words-and-mini-app.md`.

## Maqsadlar
- Har kuni bitta qisqa mashq keladi, javob tugma bilan beriladi.
- Hafta kunlari bo'yicha har xil mashq turlari almashinadi.
- Noto'g'ri javob berilgan savollar keyinroq qaytadi.
- Streak va haftalik natija.
- Talaba javob berganda AI chaqirilmaydi va oylik xarajat bo'lmaydi.

## Maqsad emas (hozircha)
- Mini App.
- AI tekshiradigan erkin javob ("o'z gapingizni yozing").
- Talabaning inshodagi xatosidan mashq tuzish.
- Kuniga bir nechta mashqni sozlama sifatida berish.

## Muvaffaqiyatsizlik deb hisoblanadi
- Javobi noto'g'ri yoki ikki xil tushunsa bo'ladigan savollar.
- 30 soniyadan uzun mashqlar.
- Hozirgi obunachilarning soati yoki obunasi yo'qolib qolishi.

## Ko'rib chiqilgan yondashuvlar
1. **Har kuni har xil mashq (tanlandi).** To'rtala mezonni qamrab oladi va 30 soniyaga sig'adi.
2. **Haftalik insho yo'li.** Kuniga 3–5 daqiqa talab qiladi. U 30 soniyalik maqsadga to'g'ri kelmaydi.
3. **Talabaning o'z xatosidan mashq.** Faqat inshosini tekshirtirganlar uchun ishlaydi. Keyinroq qo'shiladi.

## Hafta tartibi (Toshkent vaqti bo'yicha)
| Kun | Tur | Ko'rinishi |
|---|---|---|
| Dushanba | `word` | So'z yoki birikma, o'zbekcha ma'nosi, qisqa izoh va gapda bo'sh joyli savol |
| Seshanba | `error` | Xatosi bor gap: "Qaysi variant to'g'ri?" |
| Chorshanba | `paraphrase` | IELTS savolidagi ibora: "Qaysi biri eng yaxshi paraphrase?" |
| Payshanba | `linker` | Ikki gap: "Qaysi bog'lovchi mos keladi?" |
| Juma | `task1` | Kichik ma'lumot (raqamlar): "Qaysi gap uni to'g'ri tasvirlaydi?" |
| Shanba | `review` | Shu hafta yoki undan oldin noto'g'ri javob berilgan savol. Bunday savol bo'lmasa, eski savol |
| Yakshanba | `summary` | Hafta natijasi (necha javob, nechtasi to'g'ri), streak va bitta takrorlash savoli |

Har bir savol: savol matni, 3 ta variant (tugmalar), to'g'ri variant va 1–2 gaplik izoh. Izoh inglizcha bo'ladi, kerak joyda o'zbekcha qo'shiladi, hozirgi daily word qanday bo'lsa shunday.

## Kontent
- Taxminan **500 ta** savol bitta TypeScript faylida, `DAILY_WORDS` qanday saqlansa shunday saqlanadi.
- Taxminiy taqsimot: `word` 150, `error` 90, `paraphrase` 90, `linker` 80, `task1` 90.
- Hozirgi 182 ta so'z saqlanadi va `word` savollariga manba bo'ladi (bo'sh joyli gap misoldan olinadi).
- Yangi so'z va birikmalar Academic Word List va Academic Collocation List asosida tanlanadi. Ular Task 2 mavzulariga ko'ra guruhlanadi.
- Savollar ichida shu yerda yoziladi, AI API ishlatilmaydi. Har bir savol skript bilan tekshiriladi: 3 ta variant bormi, to'g'ri javob ko'rsatilganmi, takror savol yo'qmi, uzunligi chegarada-mi.

## Bot qanday ishlaydi
- `/word` va "📚 Daily word" tugmasi saqlanadi, nomi **"📚 Daily practice"** bo'ladi. Talaba hozirgidek soat tanlaydi. Mavjud `wordHour` maydoni ishlatiladi, shuning uchun obunachilar hech narsa qilishi shart emas.
- Har soatlik cron o'sha `sendDailyWords` joyidan kunning mashqini yuboradi.
- Har bir tur uchun talabaning o'z ko'rsatkichi bor, ro'yxatda tartib bilan oldinga yuradi, hozirgi `wordIndex` kabi.
- Tugma `px:<id>:<variant>` ko'rinishida bo'ladi. Javobdan keyin bot o'sha xabarni tahrirlaydi: ✅ yoki ❌, to'g'ri javob va izoh. Tugmalar olib tashlanadi, shuning uchun ikkinchi marta javob berib bo'lmaydi.
- Noto'g'ri javob berilgan savolning id'si talabaning `missed` ro'yxatiga tushadi (cheklangan, masalan 30 ta). Shanba va yakshanba avval shu ro'yxatdan oladi. To'g'ri javob berilsa, savol ro'yxatdan chiqadi.
- Javobdan keyin ixtiyoriy "➕ One more" tugmasi bor: talaba xohlasa, bitta eski savolni takrorlaydi. Majburiy emas.
- Streak: ketma-ket necha kun javob berilgani. Javob berilmagan kun streak'ni nolga tushiradi. Ertangi mashq baribir keladi.
- Telegram javob bermasa yoki foydalanuvchi botni bloklagan bo'lsa, hozirgidek ishlaydi: o'chiriladi va `blocked` qo'yiladi.
- Admin bo'limidagi "Daily word on" hisobi o'z joyida qoladi. Unga haftalik javob soni va to'g'ri javoblar foizi qo'shiladi.

## Mening qarorlarim (tekshiring)
- Kuniga 1 ta savol, qo'shimchasi ixtiyoriy.
- Bot matni inglizcha qoladi, hozirgi bot qanday bo'lsa shunday.
- Hafta dushanbadan boshlanadi.
- Tugmalar Telegram'ning quiz-poll'i emas, oddiy inline tugmalar. Chunki xabarni tahrirlab izoh ko'rsatish mumkin va javoblar Firestore'da saqlanadi.
- Repoga test fayllari qo'shilmaydi. Tekshirish scratchpad'dagi skript bilan qilinadi.
- Commit qilinmaydi, siz aytmaguningizcha.

## Quruvchiga qoldirilgan
Firestore maydonlarining aniq nomlari, xabar matnlari va admin raqamlari qanday ko'rinishi.
