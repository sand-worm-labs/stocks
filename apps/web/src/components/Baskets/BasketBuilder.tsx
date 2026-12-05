"use client";

import { useMemo } from "react";
import { PiCircleNotch } from "react-icons/pi";

import { BackLink } from "@/components/BackLink/BackLink";
import { buttonVariants } from "@/components/Button/Button";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { useBasketForm } from "@/hooks/use-basket-form";
import { whatIsMissing } from "@/lib/baskets/form";
import type { PickableStock } from "@/types/baskets";
import type { StockCategory } from "@/types/markets";

import { BasketAsk } from "./BasketAsk";
import { BasketSettings } from "./BasketSettings";
import { ChosenStocks } from "./ChosenStocks";
import { DeleteBasket } from "./DeleteBasket";
import { StockChooser } from "./StockChooser";

type BasketBuilderProps = {
  id?: string;
  stocks: PickableStock[];
  categories: StockCategory[];
};

export function BasketBuilder({ id, stocks, categories }: BasketBuilderProps) {
  const basket = useBasketForm(id);
  const { form, change } = basket;
  const onOffer = useMemo(
    () => new Map(stocks.map(stock => [stock.symbol, stock])),
    [stocks]
  );
  const missing = whatIsMissing(form);

  if (basket.isLoading)
    return <p className="text-ink-400 py-16 text-center">Loading</p>;
  if (basket.problem)
    return <p className="text-ink-400 py-16 text-center">{basket.problem}</p>;

  return (
    <div className="flex flex-col gap-5">
      <BackLink route="invest" />
      <PageHeader
        icon="holdings"
        title={id ? form.name || "Basket" : "Design a basket"}
        description="A draft: no money moves, and deploying isn't open yet."
        actions={
          <div className="flex items-center gap-4">
            {id && (
              <DeleteBasket name={form.name} onDelete={() => basket.remove()} />
            )}
            {missing && <span className="text-ink-400 text-sm">{missing}</span>}
            <button
              type="button"
              onClick={() => basket.save()}
              disabled={Boolean(missing) || basket.isSaving}
              aria-busy={basket.isSaving}
              className={buttonVariants({
                intent: "dark",
                size: "compact",
                className: "h-11 disabled:opacity-50",
              })}
            >
              {basket.isSaving && (
                <PiCircleNotch aria-hidden="true" className="animate-spin" />
              )}
              Save draft
            </button>
          </div>
        }
      />
      <BasketAsk
        current={form.symbols}
        onSuggestion={basket.take}
        onUndo={basket.undo}
      />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <BasketSettings form={form} onChange={change} />
          <StockChooser
            stocks={stocks}
            categories={categories}
            chosen={form.symbols}
            onChange={symbols => change({ symbols })}
          />
        </div>
        <div className="min-w-0 lg:sticky lg:top-20">
          <ChosenStocks form={form} onOffer={onOffer} onChange={change} />
        </div>
      </div>
    </div>
  );
}
