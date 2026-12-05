import { buttonVariants } from "@/components/Button/Button";
import { GetTestUsdcButton } from "@/components/scaffold-eth/GetTestUsdcButton";
import { TradingModeSelect } from "@/components/PromptBox/TradingModeSelect";
import { ConnectWalletButton } from "@/components/scaffold-eth/ConnectWalletButton";
import { UsdcBalance } from "@/components/scaffold-eth/UsdcBalance";
import { WalletAddress } from "@/components/scaffold-eth/WalletAddress";
import type { Session } from "@/types/session";

import { SettingRow } from "./SettingRow";
import { SettingsSection } from "./SettingsSection";

type WalletSectionProps = { session: Session };

export function WalletSection({ session: { network } }: WalletSectionProps) {
  return (
    <SettingsSection
      title="Wallet and trading"
      description="Buying and selling use real test USDC from your wallet, on Base Sepolia."
    >
      <SettingRow
        title="Wallet"
        description={
          <>
            <WalletAddress /> on {network.chain}
          </>
        }
      >
        <ConnectWalletButton
          className={buttonVariants({
            intent: "outline",
            size: "sm",
            className: "min-h-9 min-w-0 px-3",
          })}
        >
          Link wallet
        </ConnectWalletButton>
      </SettingRow>
      <SettingRow
        title="Network"
        description="Follows your wallet: Base is live, Base Sepolia is testnet. Change it here when no wallet is connected."
      >
        <TradingModeSelect />
      </SettingRow>
      <SettingRow title="USDC in your wallet" description={<UsdcBalance />}>
        <GetTestUsdcButton />
      </SettingRow>
    </SettingsSection>
  );
}
