import type { ReactNode } from "react";

import { NotebookLayout } from "@/components/Workspace/NotebookLayout";

type FlowLayoutProps = {
  steps?: ReactNode;
  // The agent. With one, the page is the workspace: what is beside it goes in the studio.
  aside?: ReactNode;
  sources?: ReactNode;
  children: ReactNode;
};

export function FlowLayout({
  steps,
  aside,
  sources,
  children,
}: FlowLayoutProps) {
  if (!aside) {
    return (
      <div className="flex flex-col gap-6">
        {steps}
        {children}
      </div>
    );
  }

  return (
    <NotebookLayout
      title={steps}
      sources={sources}
      chat={aside}
      studio={<div className="flex flex-col gap-4">{children}</div>}
    />
  );
}
