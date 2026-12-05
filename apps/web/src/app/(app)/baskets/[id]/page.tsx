import type { Metadata } from "next";

import { BasketBuilder } from "@/components/Baskets/BasketBuilder";
import { getBasketChoices } from "@/lib/baskets/source";

export const metadata: Metadata = { title: "Basket" };

type BasketPageProps = { params: Promise<{ id: string }> };

export default async function BasketPage({ params }: BasketPageProps) {
  const [{ id }, choices] = await Promise.all([params, getBasketChoices()]);
  const { stocks, categories } = choices;
  return <BasketBuilder id={id} stocks={stocks} categories={categories} />;
}
