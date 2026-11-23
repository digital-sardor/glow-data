import { revalidatePath } from "next/cache";

export const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const field = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
export const unavailable = "Действие недоступно в этом кабинете.";

export function refresh(clientId?: string) {
  revalidatePath("/cabinet");
  revalidatePath("/cabinet/retention");
  revalidatePath("/cabinet/analytics");
  if (clientId) revalidatePath(`/cabinet/clients/${clientId}`);
}
