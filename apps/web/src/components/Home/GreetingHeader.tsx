import type { ReactNode } from "react";

import { PageHeader } from "@/components/PageHeader/PageHeader";
import { displayFont } from "@/config/fonts";
import { cn } from "@/lib/utils";

// The "GM, name" title. The page passes the name, its skeleton passes a placeholder
export function GreetingHeader({ name }: { name: ReactNode }) {
  return (
    <PageHeader
      titleClassName={cn(
        displayFont.className,
        "text-[44px] leading-[48px] font-normal tracking-tight md:text-[60px] md:leading-[64px]"
      )}
      title={
        <span className="flex flex-wrap items-center gap-x-3">GM, {name}</span>
      }
    />
  );
}
