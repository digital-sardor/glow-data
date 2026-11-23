// Регистрация новых функций потока M. Готовность меняют Кит и Финал.
export const medicalFeatures = {
  healthForm: { tier: "basic", ready: true, title: "Анкета здоровья" },
  faceMap: { tier: "pro", ready: true, title: "Карта лица" },
  coursePhotos: { tier: "pro", ready: true, title: "Фото курса" },
  procedurePassport: { tier: "pro", ready: true, title: "Паспорт процедур" },
} as const;
