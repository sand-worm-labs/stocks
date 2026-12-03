import type { Metadata } from "next";

import { DeployButton } from "@/components/Funds/DeployButton";
import { EmptyList } from "@/components/Funds/EmptyList";
import { KindCards } from "@/components/Funds/KindCards";
import { PageHeader } from "@/components/PageHeader/PageHeader";
import { BASKET_COLUMNS, BASKET_KINDS } from "@/constants/funds";

export const metadata: Metadata = { title: "Baskets" };

export default function BasketsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon="holdings"
        title="Baskets"
        description="Many stocks held together as one token"
        actions={<DeployButton label="Deploy basket" />}
      />
      <KindCards kinds={BASKET_KINDS} />
      <EmptyList
        columns={BASKET_COLUMNS}
        title="No baskets yet"
        description="Your baskets will be listed here once deploying opens."
      />
    </div>
  );
}
