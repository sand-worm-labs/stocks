import type { ReactNode } from "react";

import { AgentSpace } from "@/components/Agent/window/AgentSpace";
import { AgentWindow } from "@/components/Agent/window/AgentWindow";

import { AgentDock } from "./AgentDock";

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
    <AgentSpace isOpen>
      {steps}
      {children}
      <AgentWindow>{aside}</AgentWindow>
    </AgentSpace>
  );
}
