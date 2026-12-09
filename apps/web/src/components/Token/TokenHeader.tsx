import { TokenAvatar } from "@/components/Markets/TokenAvatar";
import { StartResearchButton } from "@/components/StartResearchButton/StartResearchButton";
import { Tag } from "@/components/ui/tag";
import type { BaseToken } from "@/lib/markets/tokens";

import { LiveChanges } from "./LiveChanges";
import { LivePrice } from "./LivePrice";

type TokenHeaderProps = { token: BaseToken };

// On a phone the logo and name share a row and the price and changes have the full width under it, so the four changes fit
// on one line. From a tablet up the logo is beside all of it.
export function TokenHeader({ token }: TokenHeaderProps) {
  const { image, symbol, company, issuer, price, address } = token;

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3 md:gap-x-4 md:gap-y-1">
        <TokenAvatar
          image={image}
          symbol={symbol}
          className="size-12 text-base md:row-span-2 md:size-14"
        />
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-medium md:text-[32px] md:leading-10">
            {company}
          </h1>
          <Tag>{symbol}</Tag>
          <Tag>{issuer}</Tag>
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-x-5 gap-y-2 md:col-span-1">
          <LivePrice address={address} initial={price} />
          <LiveChanges token={token} />
        </div>
      </div>
      <StartResearchButton symbol={symbol} className="w-full md:w-auto" />
    </div>
  );
}
