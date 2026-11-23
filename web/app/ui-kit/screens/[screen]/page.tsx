import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SketchFrame } from "../frame";
import { SKETCHES } from "../registry";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ screen: string }> }): Promise<Metadata> {
  const { screen } = await params;
  const spec = SKETCHES.find(item => item.key === screen);
  return { title: spec ? `Эскиз · ${spec.title}` : "Эскиз" };
}

/* Живой эскиз экрана v9. Только при `next dev`. */
export default async function SketchPage({ params, searchParams }: { params: Promise<{ screen: string }>; searchParams: Promise<{ theme?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { screen } = await params;
  const spec = SKETCHES.find(item => item.key === screen);
  if (!spec) notFound();
  const theme = (await searchParams).theme === "dark" ? "dark" : "light";
  return <SketchFrame theme={theme} section={spec.section} task={spec.task}>{spec.render()}</SketchFrame>;
}
