import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ADMIN_SKETCHES, AdminFrame } from "../registry";
import "../admin-sketch.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ screen: string }> }): Promise<Metadata> {
  const { screen } = await params;
  const spec = ADMIN_SKETCHES.find(item => item.key === screen);
  return { title: spec ? `Панель · ${spec.title}` : "Панель" };
}

/* Живой эскиз раздела панели владельца сервиса. Только при `next dev`. */
export default async function AdminSketchPage({ params, searchParams }: { params: Promise<{ screen: string }>; searchParams: Promise<{ theme?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { screen } = await params;
  const spec = ADMIN_SKETCHES.find(item => item.key === screen);
  if (!spec) notFound();
  const theme = (await searchParams).theme === "dark" ? "dark" : "light";
  return <AdminFrame theme={theme} section={spec.section}>{spec.render()}</AdminFrame>;
}
