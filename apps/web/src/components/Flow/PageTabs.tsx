"use client";

import { type ReactNode, useState } from "react";

import {
  type WorkspaceTab,
  WorkspaceTabs,
} from "@/components/Workspace/WorkspaceTabs";

type PageTabsProps = {
  title?: ReactNode;
  // The page's own tabs, each a link to another page; without them the page is one tab, called `label`
  links?: ReactNode;
  label?: string;
  // What the studio holds while a strategy is made, each a tab once it trades
  research?: ReactNode;
  backtest?: ReactNode;
  sources?: ReactNode;
  chat: ReactNode;
  children: ReactNode;
};

const PAGE = "page";

/// A page beside the agent: the page, its research, backtest, sources and the chat, each a tab of its own. A new page starts on the
/// page itself.
export function PageTabs({
  title,
  links,
  label = "Overview",
  research,
  backtest,
  sources,
  chat,
  children,
}: PageTabsProps) {
  const [current, setCurrent] = useState(PAGE);
  const tabs: WorkspaceTab[] = [
    {
      id: PAGE,
      label,
      isFromLinks: Boolean(links),
      content: <div className="flex flex-col gap-4">{children}</div>,
    },
  ];
  if (research)
    tabs.push({ id: "research", label: "Research", content: research });
  if (backtest)
    tabs.push({ id: "backtest", label: "Backtest", content: backtest });
  if (sources) tabs.push({ id: "sources", label: "Sources", content: sources });
  tabs.push({
    id: "chat",
    label: "Chat",
    isScrolledInside: true,
    content: chat,
  });

  return (
    <WorkspaceTabs
      title={title}
      links={links}
      tabs={tabs}
      current={current}
      onChange={setCurrent}
    />
  );
}
