import type { ReactNode } from "react";
import { createPortal } from "react-dom";

import { SourceLogo } from "@/components/SourceLink/SourceLogo";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import type { Finding } from "@/types/design";

import { RAIL_BUTTON, useRail } from "./RailContext";

type SourcesRailProps = {
  stocks: string[];
  findings: Finding[];
};

const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

// The sources as a column of logos, for when the panel is shut. Any of them opens it again.
export function SourcesRail({ stocks, findings }: SourcesRailProps) {
  const { slot, show } = useRail();
  if (!slot) return null;

  const pages = [...new Set(findings.map(({ url }) => url))];
  const icon = (key: string, name: string, picture: ReactNode) => (
    <button
      key={key}
      type="button"
      aria-label={`Open ${name}`}
      title={name}
      onClick={show}
      className={RAIL_BUTTON}
    >
      {picture}
    </button>
  );

  return createPortal(
    <>
      {stocks.map(symbol =>
        icon(
          symbol,
          symbol,
          <StockAvatar symbol={symbol} className="size-6 text-[10px]" />
        )
      )}
      {pages.map(url =>
        icon(url, siteOf(url), <SourceLogo name={siteOf(url)} url={url} />)
      )}
    </>,
    slot
  );
}
