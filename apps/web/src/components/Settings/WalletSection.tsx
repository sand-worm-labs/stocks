import { buttonVariants } from "@/components/Button/Button"
import { GetTestUsdcButton } from "@/components/Faucet/GetTestUsdcButton"
import { Switch } from "@/components/ui/switch"
import { ConnectWalletButton } from "@/components/Wallet/ConnectWalletButton"
import { UsdcBalance } from "@/components/Wallet/UsdcBalance"
import { WalletAddress } from "@/components/Wallet/WalletAddress"
import type { Session } from "@/types/session"

import { SettingRow } from "./SettingRow"
import { SettingsSection } from "./SettingsSection"

type WalletSectionProps = { session: Session }

export function WalletSection({ session: { network } }: WalletSectionProps) {
  return (
    <SettingsSection title="Wallet and trading" description="Testnet trading uses live prices with no money.">
      <SettingRow
        title="Wallet"
        description={
          <>
            <WalletAddress /> on {network.chain}
          </>
        }
      >
        <ConnectWalletButton
          className={buttonVariants({ intent: "outline", size: "sm", className: "min-h-9 min-w-0 px-3" })}
        >
          Link wallet
        </ConnectWalletButton>
      </SettingRow>
      <SettingRow title="Testnet trading" description="Turn off to buy with your wallet's USDC">
        <Switch aria-label="Testnet trading" defaultChecked={network.mode === "testnet"} />
      </SettingRow>
      <SettingRow title="USDC in your wallet" description={<UsdcBalance />}>
        <GetTestUsdcButton />
      </SettingRow>
    </SettingsSection>
  )
}
