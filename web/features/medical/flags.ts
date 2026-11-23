// Регистрация новых функций потока M. Готовность меняют Кит и Финал.
export const medicalFeatures = {
  healthForm: { tier: "basic", ready: false, title: "Анкета здоровья" },
  faceMap: { tier: "pro", ready: false, title: "Карта лица" },
  coursePhotos: { tier: "pro", ready: false, title: "Фото курса" },
  procedurePassport: { tier: "pro", ready: false, title: "Паспорт процедур" },
} as const;
