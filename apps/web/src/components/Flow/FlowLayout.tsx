import type { ReactNode } from "react";

import { AgentDock } from "./AgentDock";
import { AgentSplit } from "./AgentSplit";

type FlowLayoutProps = {
  steps?: ReactNode;
  aside?: ReactNode;
  agent?: "open" | "on-demand";
  children: ReactNode;
};

export function FlowLayout({
  steps,
  aside,
  agent = "open",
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

  if (agent === "on-demand") {
    return (
      <AgentDock aside={aside}>
        {steps}
        {children}
      </AgentDock>
    );
  }

  return (
    <AgentSplit aside={aside}>
      {steps}
      {children}
    </AgentSplit>
  );
}
