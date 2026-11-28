"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import type { Address } from "viem"

import { useWallet } from "@/components/Wallet/WalletContext"
import { FAUCET_CHAIN } from "@/constants/faucet"
import { claimCall } from "@/lib/faucet/claim-call"
import { faucetClient, type FaucetState, readFaucet } from "@/lib/faucet/read-faucet"

type Reading = { status: "loading" } | { status: "failed" } | { status: "ready"; faucet: FaucetState }

// The faucet's stocks as the connected wallet stands with them, and a way to claim. The numbers are read again after each claim lands.
export function useFaucet(faucet: Address) {
  const { address, send } = useWallet("now")
  const account = address as Address | undefined
  const [reading, setReading] = useState<Reading>({ status: "loading" })
  const [claiming, setClaiming] = useState<Address[]>([])

  // Counting up is how the numbers are asked for again, after a claim lands
  const [version, setVersion] = useState(0)
  const refresh = useCallback(() => setVersion((current) => current + 1), [])

  useEffect(() => {
    let isCurrent = true
    readFaucet(faucet, account)
      .then((state) => isCurrent && setReading({ status: "ready", faucet: state }))
      .catch(() => isCurrent && setReading({ status: "failed" }))
    return () => {
      isCurrent = false
    }
  }, [faucet, account, version])

  const claim = useCallback(
    async (tokens: Address[]) => {
      setClaiming(tokens)
      try {
        const { to, data } = claimCall(faucet, tokens)
        const hash = await send({ chainId: FAUCET_CHAIN.id, to, data })
        toast("Claiming…", { description: "Waiting for the network to confirm it." })
        const receipt = await faucetClient.waitForTransactionReceipt({ hash })
        if (receipt.status !== "success") throw new Error("The network turned the claim down.")
        toast.success(tokens.length === 1 ? "Claimed" : `Claimed ${tokens.length} stocks`)
        refresh()
      } catch (error) {
        toast.error("Couldn't claim", { description: messageOf(error) })
      } finally {
        setClaiming([])
      }
    },
    [faucet, send, refresh]
  )

  return { account, reading, claiming, claim }
}

// A wallet that is turned down says so in a long line with the request in it; the first line is what a person needs
function messageOf(error: unknown): string {
  const message = error instanceof Error ? error.message : "Try again in a moment."
  return message.split("\n")[0]?.slice(0, 160) ?? message
}
