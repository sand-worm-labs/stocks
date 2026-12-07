import { call } from "@/lib/strategies/client";
import type {
  Basket,
  BasketInput,
  BasketSuggestion,
  BasketSummary,
} from "@/types/baskets";

const toBasketUrl = (id: string) => `/api/baskets/${encodeURIComponent(id)}`;

export const listBaskets = () => call<BasketSummary[]>("/api/baskets", "GET");
export const getBasket = (id: string) => call<Basket>(toBasketUrl(id), "GET");
export const createBasket = (basket: BasketInput) =>
  call<Basket>("/api/baskets", "POST", basket);
export const saveBasket = (id: string, basket: BasketInput) =>
  call<Basket>(toBasketUrl(id), "PUT", basket);
export const deleteBasket = (id: string) =>
  call<{ deleted: string }>(toBasketUrl(id), "DELETE");
export const suggestBasket = (request: string, current: string[]) =>
  call<BasketSuggestion>("/api/baskets/suggest", "POST", { request, current });
