import { AuthForm } from "../auth-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  // Сессия закончилась или вход сброшен — говорим об этом, а не молча показываем вход (находка Т3-17).
  return <AuthForm expired={params.expired === "1"} />;
}
