import type { Metadata } from "next";

import { BasketBuilder } from "@/components/Baskets/BasketBuilder";
import { getBasketChoices } from "@/lib/baskets/source";

export const metadata: Metadata = { title: "Design a basket" };

export default async function NewBasketPage() {
  const { stocks, categories } = await getBasketChoices();
  return <BasketBuilder stocks={stocks} categories={categories} />;
}
