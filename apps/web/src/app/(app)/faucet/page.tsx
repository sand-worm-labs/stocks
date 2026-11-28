import type { Metadata } from "next"

import { FaucetBoard } from "@/components/Faucet/FaucetBoard"
import { PageHeader } from "@/components/PageHeader/PageHeader"
import { Card } from "@/components/ui/card"
import { NOT_SET_UP } from "@/constants/faucet"
import { env } from "env.mjs"

export const metadata: Metadata = { title: "Faucet" }

export default function FaucetPage() {
  const faucet = env.NEXT_PUBLIC_STOCK_FAUCET_ADDRESS as `0x${string}` | undefined

  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon="funds" title="Faucet" description="Free test stocks on Base Sepolia, to try a strategy with" />
      {faucet ? <FaucetBoard faucet={faucet} /> : <Card className="text-ink-400 p-6 text-sm">{NOT_SET_UP}</Card>}
    </div>
  )
}
