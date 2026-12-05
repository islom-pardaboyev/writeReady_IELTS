# Google Search Console: tekshiruv ro'yxati (writeready.uz)

Bu ro'yxat saytni Google qidiruvida ko'rinishi uchun qadamma-qadam tekshirish uchun. Har bir qadamdan keyin natijani yozib qo'ying.

Asosiy manzil: **https://www.writeready.uz**

---

## 1. Mulkni qo'shish va tasdiqlash

- [ ] Search Console'ga kiring: https://search.google.com/search-console
- [ ] **Domain** turidagi mulk qo'shing: `writeready.uz`. Bu `www` va `www`siz barcha manzillarni qamraydi.
- [ ] Tasdiqlash uchun DNS'ga **TXT** yozuvini qo'shing (domen registratori yoki Vercel DNS orqali). Yozuvni o'chirmang.
- [ ] Tasdiqlangandan keyin mulk egasi sifatida ikkinchi egani (agar kerak bo'lsa) qo'shing.

## 2. Sitemap yuborish

- [ ] **Sitemaps** bo'limiga o'ting va quyidagini kiriting:
  `https://www.writeready.uz/sitemap.xml`
- [ ] Holati **Success** bo'lishini kuting. "Couldn't fetch" chiqsa, manzilni brauzerda oching va XML ochilishini tekshiring.
- [ ] "Discovered URLs" soni taxminan quyidagicha bo'lishi kerak: asosiy sahifalar (10 ta) + `/questions` + barcha savol sahifalari + blog postlari.

## 3. robots.txt tekshirish

- [ ] **Settings > robots.txt** (yangi hisobot) ochiladi: `https://www.writeready.uz/robots.txt`.
- [ ] Quyidagilar **Disallow** qilingan bo'lishi kerak: `/api/`, `/app`, `/auth`, `/dashboard`, `/account`, `/admin`, `/center-admin`, `/teacher-portal`, `/welcome`, `/feedback/`, `/human-review/`, `/join/`, `/setup/`, `/tg/`, `/writing/`, `/v/`.
- [ ] Quyidagilar ochiq (Allow) bo'lishi kerak: `/`, `/pricing`, `/faq`, `/questions`, `/blog`, `/level-test`, `/band-calculator`, `/results`, `/sample-report`, `/privacy`, `/terms`.

## 4. Asosiy sahifalarni qo'lda tekshirish (URL Inspection)

Har bir manzilni tekshiruv oynasiga kiriting. Natija **"URL is on Google"** bo'lishi kerak. Aks holda **Test live URL** va keyin **Request indexing** tugmasini bosing.

- [ ] https://www.writeready.uz/
- [ ] https://www.writeready.uz/pricing
- [ ] https://www.writeready.uz/faq
- [ ] https://www.writeready.uz/band-calculator
- [ ] https://www.writeready.uz/level-test
- [ ] https://www.writeready.uz/sample-report
- [ ] https://www.writeready.uz/questions
- [ ] Bitta savol sahifasi, masalan: `/questions/task2/<slug>`
- [ ] Bitta blog posti: `/blog/<slug>`

Har bir sahifada **Rendered HTML** (yoki "View crawled page") ko'rinishini tekshiring: sarlavha, meta description va JSON-LD to'liq chiqishi kerak.

## 5. Indekslash hisoboti (Pages)

- [ ] **Indexing > Pages** bo'limini oching.
- [ ] **"Crawled - currently not indexed"** va **"Discovered - currently not indexed"** qatorlarini tekshiring. Bu odatda yangi sahifalar uchun normal, lekin soni ortib ketsa, sifatni oshirish kerak (ko'proq noyob matn, ichki havolalar).
- [ ] **"Excluded by 'noindex' tag"** qatorida faqat ilova sahifalari (login, dashboard, feedback va h.k.) bo'lishi kerak. Ochiq sahifa chiqsa, uni darhol tekshiring.
- [ ] **"Server error (5xx)"** yoki **"Soft 404"** bo'lsa, sabab va manzilni yozib oling.

## 6. Tarkibiy ma'lumot (Rich results)

- [ ] https://search.google.com/test/rich-results orqali bosh sahifani tekshiring. JSON-LD (WebSite, EducationalOrganization) xatosiz o'qilishi kerak.
- [ ] Savol va blog sahifalari uchun ham bitta namuna tekshiring.

## 7. Sahifa tezligi (Core Web Vitals)

- [ ] **Experience > Core Web Vitals** bo'limida mobil natijalarni ko'ring. "Poor" bo'lgan URL guruhlari bo'lsa, yozib qo'ying.
- [ ] Shu sahifalarni PageSpeed Insights (https://pagespeed.web.dev) orqali tekshiring.

## 8. Qidiruv so'rovlari va natijalar

- [ ] **Performance** bo'limida: so'rovlar, ko'rinishlar, CTR va o'rtacha o'rin.
- [ ] Oylik ko'rsatkichlarni jadvalga yozib boring: qaysi sahifalar eng ko'p ko'rinmoqda, qaysi so'rovlar bilan.
- [ ] Ayniqsa "ielts writing feedback", "ielts band score calculator" kabi so'rovlar bo'yicha natijalarni kuzating.

## 9. Bing va boshqa qidiruv tizimlari

- [ ] Bing Webmaster Tools (https://www.bing.com/webmasters) ga saytni qo'shing. Sitemap manzilini bir xil kiriting.
- [ ] Yandex Webmaster ham foydali bo'lishi mumkin (Rossiya va MDH foydalanuvchilari uchun).

## 10. AI qidiruv va llms.txt

- [ ] `https://www.writeready.uz/llms.txt` brauzerda ochilishini tekshiring.
- [ ] Eslatma: `llms.txt` Google qidiruv reytingiga ta'sir qilmaydi. U AI yordamchilar uchun saytning qisqa xulosasi. Uni yangilab turing (narxlar, sahifalar ro'yxati).
- [ ] Narx o'zgarsa, `public/llms.txt`, `src/lib/plans.ts`, `src/lib/pageSeo.ts` va `PricingPage` ni birga yangilang.

## 11. Har hafta va har o'zgarishdan keyin

- [ ] Haftada bir marta: Pages hisoboti, xatolar va Performance ko'rsatkichlari.
- [ ] Sayt tuzilishi yoki narxlar o'zgarganda: deploydan keyin sitemap'ni qayta yuboring (**Sitemaps > Resubmit**).
- [ ] Yangi savol yoki blog posti qo'shilganda sitemap avtomatik yangilanadi (build paytida). Lekin yangi sahifalarni bir hafta ichida **URL Inspection** orqali ham tekshiring.

---

## Eslatmalar

- Google indekslashi odatda bir necha kundan bir necha haftagacha davom etadi. Darhol natija kutmang.
- Sahifa **noindex** bilan bloklangan bo'lsa, u qidiruvda chiqmaydi. Ochiq sahifalar uchun noindex qo'ymang.
- `robots.txt` o'zgarishi faqat keyingi crawl'dan keyin ko'rinadi.
