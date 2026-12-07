import { PiShoppingCartSimple } from "react-icons/pi";

import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import type { ResearchResult } from "@/lib/research/result";

import { ResultSection, SectionHeading } from "./SectionFrame";
import {
  ReportTable,
  ReportTableCell,
  ReportTableHead,
  ReportTableRow,
} from "../ReportTable";

const formatDollars = (amount: number) =>
  amount >= 1_000_000
    ? `$${(amount / 1_000_000).toFixed(1)}M`
    : `$${Math.round(amount / 1000)}K`;

type TradabilityCardProps = {
  tradability: NonNullable<ResearchResult["tradability"]>;
  link: string | undefined;
};

// Whether the tokens can be bought without moving their price: how deep each one's pool is
export function TradabilityCard({ tradability, link }: TradabilityCardProps) {
  return (
    <ResultSection>
      <SectionHeading
        icon={PiShoppingCartSimple}
        title="Can it be bought"
        tip="A pool is where a token trades. A bigger pool means your order barely moves the price; a small one means you could pay noticeably more."
        link={link}
        section="buyable"
      />
      <p className="text-ink-200 text-[15px] leading-6">{tradability.text}</p>
      <ReportTable>
        <thead>
          <ReportTableRow>
            <ReportTableHead>Token</ReportTableHead>
            <ReportTableHead className="text-right">Pool</ReportTableHead>
            <ReportTableHead className="text-right">
              Your order moves the price
            </ReportTableHead>
          </ReportTableRow>
        </thead>
        <tbody>
          {tradability.stocks.map(({ symbol, liquidity, impact }) => (
            <ReportTableRow key={symbol}>
              <ReportTableCell>
                <span className="flex items-center gap-2.5 font-medium">
                  <StockAvatar symbol={symbol} className="size-7" />
                  {symbol}
                </span>
              </ReportTableCell>
              <ReportTableCell className="text-right tabular-nums">
                {formatDollars(liquidity)}
              </ReportTableCell>
              <ReportTableCell className="text-right tabular-nums">
                {(impact * 100).toFixed(2)}%
              </ReportTableCell>
            </ReportTableRow>
          ))}
        </tbody>
      </ReportTable>
    </ResultSection>
  );
}
