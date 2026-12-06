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
  // Written in the new Uzbek Latin alphabet (ç ş ö ğ), as the owner writes it.
  const lines = [
    `${dateUz(p.startedAt)} dan ${dateUz(p.endsAt)} gaça saytning pullik tarifidan bepul foydalanasiz (oyiga 12 tagaça AI feedback). Bu imkoniyat faqat sizning özingiz uçun.`,
    "",
    "Şartlar:",
    "",
    "1. Ruxsat berilgan kundan 2 kun içida kamida 1 ta essay yozib, AI feedback olasiz.",
    "2. Keyin har hafta kamida 2 ta essay yozasiz, har biri boşqa savolga. Task 1 kamida 150 söz, Task 2 kamida 250 söz.",
    "3. Hisobga faqat Mock, Practice va Quick rejimlaridagi essaylar kiradi. Relax rejimidan xohlagança foydalanişingiz mumkin, lekin u hisobga kirmaydi: unda oldindan yozib qöygan essayingizni ham tekşirtiriş mumkin, men esa hozir yozgan işingizni körmoqçiman.",
    "4. Men faolligingizni köraman: qaçon, qaysi rejimda yozganingizni va qança ball olganingizni. 7 kun ketma-ket hisobga kiradigan essay yozmasangiz, oldindan yozib sörab, bepul tarifni öçirişim mumkin.",
    "5. Kasal bölib qolsangiz yoki boşqa imtihonlaringiz çiqsa, oldindan yozing, 1 haftagaça tanaffus beraman.",
    p.examDate
      ? `6. Imtihon sanangiz: ${dateUz(p.examDate)}. Özgarsa, menga yozing.`
      : "6. IELTS topşiradigan kuningizni ayting.",
    "",
    "Real imtihondan keyin:",
    "",
    "1. Imtihondan keyin 2 kun içida Writing qismida tuşgan savollarni menga yozib yuborasiz.",
    "2. Natija çiqqaç, 3 kun içida Writing balingizni (skrinşot yoki sertifikat) yuborasiz. Faqat Writing bali kerak, Overall va boşqa skillar qiziq emas.",
    "3. Writing 6.5 yoki undan baland bölsa, ruxsatingiz bilan ismingizni (yoki boş harfini) va balingizni saytdagi natijalar bölimiga qöyaman.",
    "",
    "Ball 6.5 dan past çiqsa ham heç narsa tölamaysiz. Faqat tuşgan savollarni yuborsangiz yetadi.",
    "",
    p.examDate ? "Rozi bölsangiz, boşlaymiz." : "Rozi bölsangiz, imtihon sanangizni yozing, boşlaymiz.",
  ];
  return lines.join("\n");
}
