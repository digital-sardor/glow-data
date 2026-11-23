// Постоянный порядок хранения тысячных в medical_face_maps.amounts.
export const faceZones = [
  { key: "forehead", label: "Лоб", x: 100, y: 39 },
  { key: "rightCheek", label: "Правая щека", x: 57, y: 97 },
  { key: "leftCheek", label: "Левая щека", x: 143, y: 97 },
  { key: "nose", label: "Нос", x: 100, y: 91 },
  { key: "lips", label: "Губы", x: 100, y: 126 },
  { key: "chin", label: "Подбородок", x: 100, y: 151 },
] as const;
export type MapProduct = {
  id: string;
  name: string;
  unit: string;
  current: number[] | null;
  revision: string | null;
  previous: number[] | null;
  previousDay: string | null;
  used: string | null;
};
