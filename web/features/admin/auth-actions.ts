"use server";
import { redirect } from "next/navigation";
import { authenticateOwner, endOwnerSession } from "../../lib/admin-session";

export async function ownerLogin(_: string, data: FormData) {
  const status = await authenticateOwner("login", String(data.get("email") ?? "").trim().toLowerCase().slice(0, 254), String(data.get("password") ?? ""));
  if (status === "limited") return "Слишком много попыток. Попробуйте через 15 минут.";
  if (status !== "ok") return "Проверьте почту и пароль.";
  redirect("/admin");
}

export async function ownerSetup(_: string, data: FormData) {
  const token = String(data.get("token") ?? "");
  const password = String(data.get("password") ?? "");
  if (password.length < 12 || password.length > 128) return "Нужен пароль от 12 до 128 символов.";
  if (!/^[0-9a-f]{64}$/.test(token) || await authenticateOwner("setup", token, password) !== "ok")
    return "Ссылка истекла или уже использована. Выпустите новую ссылку на этом Mac.";
  redirect("/admin");
}

export async function ownerLogout() {
  await endOwnerSession();
  redirect("/admin/login");
}
