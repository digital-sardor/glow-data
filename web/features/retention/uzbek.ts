import type { MessageKey } from "./messages";

export const uzbekReview = "Нужна вычитка носителем";

export const uzbekTemplates: Record<MessageKey, string> = {
  course: "{имя}, assalomu alaykum! Keyingi tashrif uchun sizga qulay vaqt tanlaymizmi? Bo‘sh vaqt: {окна}.",
  repeat: "{имя}, assalomu alaykum! Keyingi tashrifni rejalashtirmoqchi bo‘lsangiz, sizga qulay kunni topamiz. Bo‘sh vaqt: {окна}.",
  control: "{имя}, assalomu alaykum! Nazorat tashrifi haqida eslatmoqchiman. Qachon kelish sizga qulay? Bo‘sh vaqt: {окна}.",
  cancelled: "{имя}, assalomu alaykum! Bekor qilingan tashrifni boshqa kunga ko‘chirmoqchi bo‘lsangiz, qulay vaqtingizni yozing. Bo‘sh vaqt: {окна}.",
  long: "{имя}, assalomu alaykum! Anchadan beri ko‘rishmadik. Tashrif buyurmoqchi bo‘lsangiz, qulay vaqt tanlashga yordam beraman. Bo‘sh vaqt: {окна}.",
  birthday: "{имя}, tug‘ilgan kuningiz muborak! Sizga sog‘lik va quvonch tilayman.",
  debt: "{имя}, assalomu alaykum! To‘lov qoldig‘i: {сумма}. Kerak bo‘lsa, hisob-kitobni birga tekshiramiz.",
  care_day_two: "{имя}, assalomu alaykum! Tashrifdan keyin o‘zingizni qanday his qilyapsiz? Savolingiz bo‘lsa, menga yozing.",
  care_day_fourteen: "{имя}, assalomu alaykum! Natija sizga yoqdimi? Sizga qulay bo‘lsa, natijani muhokama qilish uchun surat yuboring.",
  care_repeat: "{имя}, assalomu alaykum! Keyingi tashrif vaqti yaqinlashmoqda. Sizga qulay kunni tanlaymizmi? Bo‘sh vaqt: {окна}.",
  campaign: "{имя}, assalomu alaykum! Tashrif buyurmoqchi bo‘lsangiz, sizga qulay vaqtni birga tanlaymiz. Bo‘sh vaqt: {окна}.",
};

export const uzbekMonths = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

export function uzbekWindow(date: string, time: string) {
  return `${Number(date.slice(8, 10))}-${uzbekMonths[Number(date.slice(5, 7)) - 1]} soat ${time}`;
}
