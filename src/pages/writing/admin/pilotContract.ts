import type { Pilot } from "./pilot";

const MONTHS_UZ = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

/** "2026-12-06" as "6-dekabr, 2026"; anything else comes back unchanged. */
function dateUz(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${Number(m[3])}-${MONTHS_UZ[Number(m[2]) - 1]}, ${m[1]}` : s;
}

/**
 * The pilot contract as a Telegram message for one student, with their own
 * dates. The rules are the ones the Pilot signals check (pilotSignals.ts):
 * keep the two in step.
 */
export function pilotContractText(p: Pilot): string {
  const lines = [
    `${dateUz(p.startedAt)} dan ${dateUz(p.endsAt)} gacha saytning pullik tarifidan bepul foydalanasiz (oyiga 12 tagacha AI feedback). Bu imkoniyat faqat sizning o'zingiz uchun.`,
    "",
    "Shartlar:",
    "",
    "1. Ruxsat berilgan kundan 2 kun ichida kamida 1 ta essay yozib, AI feedback olasiz.",
    "2. Keyin har hafta kamida 2 ta essay yozasiz, har biri boshqa savolga. Task 1 kamida 150 so'z, Task 2 kamida 250 so'z.",
    "3. Hisobga faqat Mock, Practice va Quick rejimlaridagi essaylar kiradi. Relax rejimidan xohlagancha foydalanishingiz mumkin, lekin u hisobga kirmaydi: unda oldindan yozib qo'ygan essayingizni ham tekshirtirish mumkin, men esa hozir yozgan ishingizni ko'rmoqchiman.",
    "4. Men faolligingizni ko'raman: qachon, qaysi rejimda yozganingizni va qancha ball olganingizni. 7 kun ketma-ket hisobga kiradigan essay yozmasangiz, oldindan yozib so'rab, bepul tarifni o'chirishim mumkin.",
    "5. Kasal bo'lib qolsangiz yoki boshqa imtihonlaringiz chiqsa, oldindan yozing, 1 haftagacha tanaffus beraman.",
    p.examDate
      ? `6. Imtihon sanangiz: ${dateUz(p.examDate)}. O'zgarsa, menga yozing.`
      : "6. IELTS topshiradigan kuningizni ayting.",
    "",
    "Real imtihondan keyin:",
    "",
    "1. Imtihondan keyin 2 kun ichida Writing qismida tushgan savollarni menga yozib yuborasiz.",
    "2. Natija chiqqach, 3 kun ichida Writing balingizni (skrinshot yoki sertifikat) yuborasiz. Faqat Writing bali kerak, Overall va boshqa skillar qiziq emas.",
    "3. Writing 6.5 yoki undan baland bo'lsa, ruxsatingiz bilan ismingizni (yoki bosh harfini) va balingizni saytdagi natijalar bo'limiga qo'yaman.",
    "",
    "Ball 6.5 dan past chiqsa ham hech narsa to'lamaysiz. Faqat tushgan savollarni yuborsangiz yetadi.",
    "",
    p.examDate ? "Rozi bo'lsangiz, boshlaymiz." : "Rozi bo'lsangiz, imtihon sanangizni yozing, boshlaymiz.",
  ];
  return lines.join("\n");
}
