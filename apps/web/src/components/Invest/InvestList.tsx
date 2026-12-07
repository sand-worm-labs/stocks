"use client";

import Link from "next/link";
import { useState } from "react";

import { buttonVariants } from "@/components/Button/Button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  FILTER_OF_KIND,
  INVEST_FILTERS,
  type InvestFilter,
  OFFER_LABEL,
} from "@/constants/invest";
import { useInvestLists } from "@/hooks/use-invest-lists";
import type { Offer, OfferKind, OwnStrategy } from "@/types/invest";

import { DraftActions } from "./DraftActions";
import { InvestCard } from "./InvestCard";
import { MakeVaultDialog } from "./MakeVaultDialog";
import { OfferDialog } from "./OfferDialog";
import { PublishFundDialog } from "./PublishFundDialog";

const BUTTON = buttonVariants({
  intent: "primary",
  size: "compact",
  className: "h-10 px-5",
});
const SECOND = buttonVariants({
  intent: "outline",
  size: "compact",
  className: "h-10 px-5",
});

function describeOffer({ kind, isMine }: Offer) {
  if (kind === "vault") return "Only yours";
  return isMine ? "Made by you" : "Open to everyone";
}

export function InvestList({
  strategies,
  initialFilter,
}: {
  strategies: OwnStrategy[];
  initialFilter: InvestFilter;
}) {
  const [filter, setFilter] = useState(initialFilter);
  const [opened, setOpened] = useState<Offer>();
  const [publishing, setPublishing] = useState<OwnStrategy>();
  const [vaulting, setVaulting] = useState<OwnStrategy>();
  const { offers, drafts, problem, refresh } = useInvestLists();

  const isShown = (kind: InvestFilter) => filter === "all" || filter === kind;
  const shownOffers = (offers ?? []).filter(offer =>
    isShown(FILTER_OF_KIND[offer.kind])
  );
  const shownDrafts = drafts.filter(({ visibility }) =>
    isShown(visibility === "public" ? "etfs" : "baskets")
  );
  const shownStrategies = isShown("strategies") ? strategies : [];
  // A strategy becomes at most one vault and one fund
  const hasMade = (strategyId: string, kind: OfferKind) =>
    offers?.some(
      offer => offer.strategyId === strategyId && offer.kind === kind
    );
  const isEmpty =
    !shownOffers.length && !shownDrafts.length && !shownStrategies.length;

  return (
    <div className="flex flex-col gap-5">
      <SegmentedControl
        label="Show"
        options={INVEST_FILTERS}
        value={filter}
        onChange={setFilter}
      />
      {problem && <p className="text-ink-400 text-sm">{problem}</p>}
      {isEmpty && !problem && (
        <p className="text-ink-400 py-16 text-center text-sm">
          {offers ? "Nothing here yet." : "Loading"}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shownOffers.map(offer => (
          <InvestCard
            key={offer.address}
            name={offer.name}
            kind={OFFER_LABEL[offer.kind]}
            detail={describeOffer(offer)}
            symbols={offer.stocks.map(({ symbol }) => symbol)}
            actions={
              <button
                type="button"
                onClick={() => setOpened(offer)}
                className={BUTTON}
              >
                Invest
              </button>
            }
          />
        ))}
        {shownDrafts.map(basket => (
          <InvestCard
            key={basket.id}
            name={basket.name}
            kind={basket.visibility === "public" ? "ETF" : "Basket"}
            detail="Draft: deploy it to put money in"
            symbols={basket.topStocks}
            stockCount={basket.stockCount}
            actions={<DraftActions id={basket.id} onDeployed={refresh} />}
          />
        ))}
        {shownStrategies.map(strategy => (
          <InvestCard
            key={strategy.id}
            name={strategy.name}
            kind="Strategy"
            detail="Your strategy"
            symbols={strategy.symbols}
            actions={
              <>
                <Link href={`/strategies/${strategy.id}`} className={BUTTON}>
                  Invest
                </Link>
                {offers && !hasMade(strategy.id, "vault") && (
                  <button
                    type="button"
                    onClick={() => setVaulting(strategy)}
                    className={SECOND}
                  >
                    Private vault
                  </button>
                )}
                {offers && !hasMade(strategy.id, "fund") && (
                  <button
                    type="button"
                    onClick={() => setPublishing(strategy)}
                    className={SECOND}
                  >
                    Publish as fund
                  </button>
                )}
              </>
            }
          />
        ))}
      </div>

      {opened && (
        <OfferDialog offer={opened} onClose={() => setOpened(undefined)} />
      )}
      {vaulting && (
        <MakeVaultDialog
          strategy={vaulting}
          onClose={() => setVaulting(undefined)}
          onMade={refresh}
        />
      )}
      {publishing && (
        <PublishFundDialog
          strategy={publishing}
          onClose={() => setPublishing(undefined)}
          onPublished={refresh}
        />
      )}
    </div>
  );
}
