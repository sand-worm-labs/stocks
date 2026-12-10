import type { Metadata } from "next";

import { StartPage } from "@/components/Brief/StartPage";

export const metadata: Metadata = { title: "Idea" };

export default async function BriefPage({
  searchParams,
}: {
  searchParams: Promise<{ idea?: string }>;
}) {
  const { idea } = await searchParams;

  return <StartPage briefText={idea?.slice(0, 2000)} briefKey={idea} />;
}
