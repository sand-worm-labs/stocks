import type { Metadata } from "next";

import { DeployButton } from "@/components/Funds/DeployButton";
import { FundList } from "@/components/Funds/FundList";
import { KindCards } from "@/components/Funds/KindCards";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { FUND_KINDS } from "@/constants/funds";

export const metadata: Metadata = { title: "Funds & ETFs" };

export default function FundsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="funds"
        title="Funds & ETFs"
        description="Public tokens anyone can invest in"
        actions={<DeployButton label="Deploy fund" />}
      />
      <KindCards kinds={FUND_KINDS} />
      <FundList />
      <p className="text-ink-400 text-xs">
        Test money only. These are not regulated funds.
      </p>
    </div>
  );
}
