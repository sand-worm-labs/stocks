import { getSourceDomain } from "@/lib/sources/logo";

import { SourceLogo } from "./SourceLogo";

// The site's logo ahead of its link inside a line of text, sized to the words beside it
export function InlineLogo({ url }: { url: string }) {
  return (
    <SourceLogo
      name={getSourceDomain("", url) ?? url}
      url={url}
      className="mr-1 inline-flex size-3.5 rounded align-[-2px] text-[8px]"
    />
  );
}
