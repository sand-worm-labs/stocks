"use client";

import type { MouseEvent, ReactNode } from "react";
import { toast } from "sonner";

import { findPublicNotebookUrl } from "@/lib/notebook/public";
import { getErrorMessage } from "@/lib/strategies/client";

type PublicNotebookLinkProps = {
  // The notebook's own address in Sandworm, which is the editor and asks for a login: a click never goes there
  url: string;
  // The address anyone reads it at, when it is already published
  publicUrl?: string;
  className?: string;
  "aria-label"?: string;
  children: ReactNode;
};

// A link to a notebook that always opens its public view, so nobody needs a Sandworm login. One already published is a plain link, which a
// reader with no account can follow. Otherwise it is published on the click: the tab is opened at once, which is what a browser lets
// through, and sent to the page when Sandworm has made it.
export function PublicNotebookLink({
  url,
  publicUrl,
  children,
  ...anchor
}: PublicNotebookLinkProps) {
  const openPublished = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (publicUrl) return;
    event.preventDefault();
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const shared = await findPublicNotebookUrl(url);
      if (tab) tab.location.href = shared;
      else window.location.assign(shared);
    } catch (error) {
      tab?.close();
      toast.error("Couldn't open the notebook", {
        description: getErrorMessage(error),
      });
    }
  };

  // The middle button opens a tab too, and says so with an event of its own
  const openOnMiddleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button === 1) void openPublished(event);
  };

  return (
    <a
      {...anchor}
      href={publicUrl ?? url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={openPublished}
      onAuxClick={openOnMiddleClick}
    >
      {children}
    </a>
  );
}
