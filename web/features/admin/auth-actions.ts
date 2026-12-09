"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { authenticateOwner, configureOwnerOtp, endOwnerSession, inAdmin, requireAdminFormOrigin } from "../../lib/admin-session";

export async function ownerLogin(_: string, data: FormData) {
  await requireAdminFormOrigin();
  const status = await authenticateOwner("login", String(data.get("email") ?? "").trim().toLowerCase().slice(0, 254), String(data.get("password") ?? ""), String(data.get("code") ?? "").slice(0, 16));
  if (status === "limited") return "Слишком много попыток. Попробуйте через 15 минут.";
  if (status === "limited_account") return "Слишком много попыток входа для этой почты. Попробуйте через час.";
  if (status === "limited_otp") return "Слишком много попыток ввода кода. Попробуйте через 15 минут.";
  if (status === "otp") return "Введите шестизначный код из приложения-аутентификатора.";
  if (status === "otp_invalid") return "Код не подходит или уже использован. Дождитесь нового кода.";
  if (status !== "ok") return "Проверьте почту и пароль.";
  redirect("/admin");
}

export async function ownerSetup(_: string, data: FormData) {
  await requireAdminFormOrigin();
  const token = String(data.get("token") ?? "");
  const password = String(data.get("password") ?? "");
  if (password.length < 12 || password.length > 128) return "Нужен пароль от 12 до 128 символов.";
  if (!/^[0-9a-f]{64}$/.test(token) || await authenticateOwner("setup", token, password, String(data.get("code") ?? "").slice(0, 16)) !== "ok")
    return "Проверьте ссылку и код, если второй шаг включён. Ссылка действует 30 минут.";
  redirect("/admin");
}

export async function ownerLogout() {
  await requireAdminFormOrigin();
  await endOwnerSession();
  redirect("/admin/login");
}

export async function startOwnerOtp() {
  await requireAdminFormOrigin();
  return inAdmin(async () => {
    const bytes = randomBytes(20);
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let remaining = 0;
    let bits = 0;
    let key = "";
    for (const byte of bytes) {
      bits = (bits << 8) | byte;
      remaining += 8;
      while (remaining >= 5) {
        remaining -= 5;
        key += alphabet[(bits >>> remaining) & 31];
      }
    }
    return { secret: bytes.toString("hex"), key };
  });
}

export async function saveOwnerOtp(form: FormData) {
  await requireAdminFormOrigin();
  const secret = String(form.get("secret") ?? "") || null;
  const code = String(form.get("code") ?? "");
  const password = String(form.get("password") ?? "");
  if (!/^\d{6}$/.test(code) || password.length < 12 || password.length > 128 ||
      (secret && !/^[0-9a-f]{40}$/.test(secret))) return { error: "Проверьте пароль и шестизначный код." };
  if (!await configureOwnerOtp(password, secret, code))
    return { error: "Не удалось изменить второй шаг. Проверьте пароль, дождитесь нового кода и повторите." };
  revalidatePath("/admin/system");
  return { error: "" };
}
