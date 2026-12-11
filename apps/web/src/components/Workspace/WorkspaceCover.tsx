"use client";

import Image from "next/image";
import { createContext, useContext } from "react";

import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { formatCount } from "@/lib/format";

const MOST_LOGOS = 4;

export type Cover = {
  title: string;
  stocks: string[];
  onOpenSources: () => void;
};

// What the workspace is about, for the head of the conversation
export const CoverContext = createContext<Cover | undefined>(undefined);
export const useCover = () => useContext(CoverContext);

// One slim strip: the strategy's name over its picture, with its stocks' logos and a count of sources
export function WorkspaceCover({
  title,
  stocks,
  sourceCount,
  onOpenSources,
}: Cover & { sourceCount: number }) {
  return (
    <div className="relative flex h-14 flex-none items-center gap-3 overflow-hidden rounded-2xl px-4 text-white">
      <Image
        src="/img/abstract.webp"
        alt=""
        fill
        sizes="(min-width: 1024px) 50vw, 100vw"
        className="object-cover"
      />
      <div className="absolute inset-0 bg-black/55" />
      <h2 className="relative min-w-0 flex-1 truncate font-medium">{title}</h2>
      <button
        type="button"
        onClick={onOpenSources}
        className="relative -mr-2 flex min-h-9 flex-none cursor-pointer items-center gap-2 rounded-full px-2 text-xs transition-colors hover:bg-white/15"
      >
        <span className="flex -space-x-1.5">
          {stocks.slice(0, MOST_LOGOS).map(symbol => (
            <StockAvatar
              key={symbol}
              symbol={symbol}
              className="size-5 text-[9px]"
            />
          ))}
        </span>
        {formatCount(sourceCount, "source")}
      </button>
    </div>
  );
}
