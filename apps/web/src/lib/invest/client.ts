import { call } from "@/lib/strategies/client";
import type {
  InvestRequest,
  Offer,
  OfferDetail,
  VaultPlan,
  WalletPlan,
} from "@/types/invest";

const toInvestUrl = (address: string) =>
  `/api/invest/${encodeURIComponent(address)}`;
const toBasketUrl = (id: string) =>
  `/api/invest/baskets/${encodeURIComponent(id)}`;

export const listOffers = () => call<Offer[]>("/api/invest", "GET");

export const getOffer = (address: string, wallet?: string) =>
  call<OfferDetail>(
    wallet ? `${toInvestUrl(address)}?wallet=${wallet}` : toInvestUrl(address),
    "GET"
  );

export const planInvestment = (address: string, request: InvestRequest) =>
  call<WalletPlan>(`${toInvestUrl(address)}/plan`, "POST", request);

export const planBasketDeploy = (id: string, wallet: string) =>
  call<WalletPlan>(`${toBasketUrl(id)}/plan`, "POST", { wallet });

export const confirmBasketDeploy = (id: string, wallet: string, hash: string) =>
  call<{ address: string }>(`${toBasketUrl(id)}/confirm`, "POST", {
    wallet,
    hash,
  });

type FundRequest = { wallet: string; strategyId: string; symbol: string };

export const planFund = (request: FundRequest) =>
  call<VaultPlan>("/api/invest/funds/plan", "POST", request);

export const publishFund = (request: FundRequest & { hash: string }) =>
  call<{ address: string }>("/api/invest/funds", "POST", request);

type VaultRequest = { wallet: string; strategyId: string };

export const planVault = (request: VaultRequest) =>
  call<VaultPlan>("/api/invest/vaults/plan", "POST", request);

export const createVault = (request: VaultRequest & { hash: string }) =>
  call<{ address: string }>("/api/invest/vaults", "POST", request);
