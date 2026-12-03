import type { Metadata } from "next";

import { StartingStrategy } from "@/components/Brief/StartingStrategy";
import { StartPage } from "@/components/Brief/StartPage";
import { getStarter } from "@/lib/onboarding/source";

export const metadata: Metadata = { title: "Idea" };

export default async function BriefPage({
  searchParams,
}: {
  searchParams: Promise<{ starter?: string; idea?: string; start?: string }>;
}) {
  const { starter, idea, start } = await searchParams;
  const chosen = await getStarter(starter);

  if (chosen && start === "1")
    return (
      <StartingStrategy
        title={chosen.title}
        brief={chosen.brief}
        starterId={chosen.id}
      />
    );

  return (
    <StartPage
      briefText={idea?.slice(0, 2000) ?? chosen?.brief}
      briefKey={idea ?? chosen?.id}
    />
  );
}
