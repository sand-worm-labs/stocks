"use client";

import Image from "next/image";
import { createContext, useContext } from "react";

import { MessageActions } from "@/components/Agent/MessageActions";
import { SandwormLogo } from "@/components/SandwormLogo/SandwormLogo";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { formatCount } from "@/lib/format";

const MOST_LOGOS = 6;

export type Cover = { title: string; summary: string; stocks: string[] };

// What the workspace is about, for the conversation to open on. Without one the chat opens as it always has.
export const CoverContext = createContext<Cover | undefined>(undefined);
export const useCover = () => useContext(CoverContext);

// The head of the conversation: the strategy's name over its picture, its stocks, and the idea it was made from
export function WorkspaceCover({
  title,
  summary,
  stocks,
  sourceCount,
}: Cover & { sourceCount: number }) {
  return (
    <div className="flex flex-none flex-col gap-5">
      <div className="relative flex h-56 flex-none flex-col justify-end overflow-hidden rounded-3xl p-6 text-white">
        <Image
          src="/img/abstract.webp"
          alt=""
          fill
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover object-[center_35%]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/10" />
        <div className="relative flex flex-col gap-2">
          <div className="flex items-center gap-2.5 text-sm">
            <SandwormLogo size={28} />
            Sandworm Stocks
          </div>
          <h2 className="line-clamp-2 text-3xl leading-tight [overflow-wrap:anywhere]">
            {title}
          </h2>
          <div className="flex items-center gap-2 text-sm">
            <span className="flex -space-x-1.5">
              {stocks.slice(0, MOST_LOGOS).map(symbol => (
                <StockAvatar
                  key={symbol}
                  symbol={symbol}
                  className="size-6 text-[10px]"
                />
              ))}
            </span>
            {formatCount(sourceCount, "source")}
          </div>
        </div>
      </div>
      <p className="text-[15px] leading-6 [overflow-wrap:anywhere]">
        {summary}
      </p>
      <MessageActions text={summary} />
    </div>
  );
}
