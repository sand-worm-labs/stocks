import type { ReactNode } from "react";

import { CardRow } from "@/components/ui/card";

type SettingRowProps = {
  title: string;
  description: ReactNode;
  children?: ReactNode;
};

export function SettingRow({ title, description, children }: SettingRowProps) {
  return (
    <CardRow className="flex flex-wrap items-center justify-between gap-4 p-4">
      <div className="flex min-w-0 flex-col">
        <span className="font-medium">{title}</span>
        <span className="text-ink-400 text-sm">{description}</span>
      </div>
      {children}
    </CardRow>
  );
}
