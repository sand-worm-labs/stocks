"use client";

import type { ReactNode } from "react";
import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";

import { useResearchInStudio } from "@/components/Workspace/OpenResearchContext";
import { cn } from "@/lib/utils";

type NotebookAnchorProps = {
  url: string;
  className: string;
  children: ReactNode;
};

// A link to a notebook. The one the Studio is already drawing is opened there; any other leads out to Sandworm.
export function NotebookAnchor({
  url,
  className,
  children,
}: NotebookAnchorProps) {
  const research = useResearchInStudio();
  const isInStudio =
    research?.documentId !== undefined && url.includes(research.documentId);
  if (!isInStudio)
    return (
      <PublicNotebookLink url={url} className={className}>
        {children}
      </PublicNotebookLink>
    );

  return (
    <button type="button" onClick={research.open} className={cn(className)}>
      Studio / Research
    </button>
  );
}
