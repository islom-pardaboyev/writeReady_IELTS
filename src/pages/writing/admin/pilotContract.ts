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
    `Sizga saytdan ${dateUz(p.startedAt)} dan ${dateUz(p.endsAt)} gacha bepul foydalanish uchun to'liq (pullik) tarif beraman. Esseylarni yozib, AI feedbacklardan foydalaning (oyiga 12 tagacha). Access faqat sizning o'zingiz uchun.`,
    "",
    "Shartlar:",
    "1. Access berilgan kundan boshlab 2 kun ichida kamida 1 ta report feedback olasiz.",
    "2. Keyin haftasiga kamida 2 ta essay yozib, feedback olasiz. Har biri boshqa-boshqa savolga bo'lsin. Task 2 kamida 250 so'z, Task 1 kamida 150 so'z.",
    "3. Hisobga faqat Mock, Practice va Quick rejimlaridagi esselar kiradi. Relax rejimidan xohlagancha foydalanishingiz mumkin, lekin u yerdagi reportlar hisobga kirmaydi. Sababi: Relax'da vaqt yo'q, oldindan yozilgan essayni ham yuborish mumkin. Men sizning o'sha paytda yozgan ishingizni ko'rmoqchiman.",
    "4. Men faolligingizni ko'raman: qachon, qaysi rejimda, nechta ball olganingizni. Maqsadim saytning o'zi sizga rostan ham kerakmi yoki yo'qmi, shuni bilish. 7 kun ketma-ket hech narsa qilmasangiz, accessni to'xtatishim mumkin. Avval yozib so'rayman.",
    "5. Imtihon yoki kasallik sabab ishlay olmasangiz, oldindan yozing, 1 haftagacha tanaffus bor.",
    p.examDate
      ? `6. Imtihon sanangiz: ${dateUz(p.examDate)}. O'zgarsa, menga yozing.`
      : "6. Hozir imtihon sanangizni ayting.",
    "",
    "Real examdan keyin:",
    "1. Writing qismida tushgan savollarni 2 kun ichida menga yuborasiz.",
    "2. Natija chiqqach, 3 kun ichida Writing balingizni yuborasiz (skrinshot yoki sertifikat bilan). Faqat Writing kerak, Overall va boshqa skillar qiziq emas.",
    "3. Writing 6.5 yoki undan baland bo'lsa, ismingiz (yoki xohlasangiz faqat birinchi harfi) va balingizni saytning \"natijalar\" qismiga qo'shaman. Avval sizdan ruxsat so'rayman.",
    "",
    "Ball 6.5 dan past chiqsa, hech qanday ziyoni yo'q va pul so'ramayman. Faqat Writing savollarini yuborsangiz yetadi.",
    "",
    "Rozi bo'lsangiz, boshlaymiz.",
  ];
  return lines.join("\n");
}
