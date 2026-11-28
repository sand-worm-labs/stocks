"use client"

import { type Address, formatUnits } from "viem"

import { buttonVariants } from "@/components/Button/Button"
import { Card } from "@/components/ui/card"
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ConnectWalletButton } from "@/components/Wallet/ConnectWalletButton"
import { FAUCET_CHAIN, STOCK_DECIMALS } from "@/constants/faucet"
import { useFaucet } from "@/hooks/use-faucet"
import { type FaucetStock, isReady, readyAt, readyStocks, waitText } from "@/lib/faucet/claim-status"
import { formatAmount } from "@/lib/format"

import { useNowSeconds } from "./useClock"

const units = (value: bigint) => formatAmount(Number(formatUnits(value, STOCK_DECIMALS)))

export function FaucetBoard({ faucet }: { faucet: Address }) {
  const { account, reading, claiming, claim } = useFaucet(faucet)
  const now = useNowSeconds()

  if (reading.status === "loading")
    return <Card className="text-ink-400 p-6 text-sm">Reading the faucet on {FAUCET_CHAIN.name}…</Card>
  if (reading.status === "failed")
    return (
      <Card className="text-ink-400 p-6 text-sm">
        Couldn&apos;t read the faucet on {FAUCET_CHAIN.name}. Try again in a moment.
      </Card>
    )

  const { stocks, amountPerClaim, cooldownSeconds } = reading.faucet
  const ready = readyStocks(stocks, now, cooldownSeconds)
  const isBusy = claiming.length > 0

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-wrap items-center justify-between gap-4 p-4 md:p-6">
        <p className="text-ink-400 text-sm">
          Each claim gives {units(amountPerClaim)} of a stock, once a day for each one. You need a little test ETH on{" "}
          {FAUCET_CHAIN.name} for the network fee.
        </p>
        {account ? (
          <button
            type="button"
            disabled={isBusy || ready.length === 0}
            onClick={() => claim(ready.map(({ address }) => address))}
            className={buttonVariants({ intent: "primary", size: "sm" })}
          >
            {ready.length === 0
              ? "Nothing to claim yet"
              : `Claim ${ready.length} ${ready.length === 1 ? "stock" : "stocks"}`}
          </button>
        ) : (
          <ConnectWalletButton className={buttonVariants({ intent: "primary", size: "sm" })}>
            Connect a wallet to claim
          </ConnectWalletButton>
        )}
      </Card>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Stock</TableHead>
            <TableHead className="text-right">You hold</TableHead>
            <TableHead className="text-right">Claim</TableHead>
          </TableRow>
        </TableHeader>
        <tbody>
          {stocks.map((stock) => (
            <FaucetRow
              key={stock.address}
              stock={stock}
              now={now}
              cooldownSeconds={cooldownSeconds}
              canAct={Boolean(account)}
              isClaiming={claiming.includes(stock.address)}
              isBusy={isBusy}
              onClaim={() => claim([stock.address])}
            />
          ))}
        </tbody>
      </Table>
    </div>
  )
}

type FaucetRowProps = {
  stock: FaucetStock
  now: bigint
  cooldownSeconds: bigint
  canAct: boolean
  isClaiming: boolean
  isBusy: boolean
  onClaim: () => void
}

function FaucetRow({ stock, now, cooldownSeconds, canAct, isClaiming, isBusy, onClaim }: FaucetRowProps) {
  const ready = isReady(stock, now, cooldownSeconds)

  return (
    <TableRow>
      <TableCell>
        <div className="flex flex-col">
          <span className="font-medium">{stock.symbol}</span>
          <span className="text-ink-400 text-xs">{stock.name}</span>
        </div>
      </TableCell>
      <TableCell className="text-right tabular-nums">{units(stock.balance)}</TableCell>
      <TableCell className="text-right">
        <button
          type="button"
          disabled={!canAct || !ready || isBusy}
          onClick={onClaim}
          className={buttonVariants({ intent: ready ? "primary" : "outline", size: "sm" })}
        >
          {isClaiming ? "Claiming…" : ready ? "Claim" : `Again in ${waitText(readyAt(stock, cooldownSeconds) - now)}`}
        </button>
      </TableCell>
    </TableRow>
  )
}
