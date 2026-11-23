export const catalogPath = "/cabinet/settings/services";
export const starterSets = {
  injections: ["Консультация", "Биоревитализация", "Ботулинотерапия", "Мезотерапия"],
  devices: ["Консультация", "Аппаратный уход", "Ультразвуковая чистка"],
  care: ["Консультация", "Чистка лица", "Пилинг"],
} as const;
export type Speciality = keyof typeof starterSets;
