export const photoLabels = { before: "Фото до", after: "Фото после", control: "Контрольное фото" } as const;
export type PhotoKind = keyof typeof photoLabels;
export type Photo = { id: string; kind: PhotoKind; angle: string; thumbHash?: string | null };
export const photoLimit = 12 * 1024 * 1024;
