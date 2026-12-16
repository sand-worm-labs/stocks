import type { Metadata } from "next";

import { PageHeader } from "@/components/PageHeader/PageHeader";
import { AccountSection } from "@/components/Settings/AccountSection";
import { AppearanceSection } from "@/components/Settings/AppearanceSection";
import { ConnectorSection } from "@/components/Settings/ConnectorSection";
import { WalletSection } from "@/components/Settings/WalletSection";
import { getConnectorUrl } from "@/lib/mcp/connector-url";
import { getSession } from "@/lib/session/source";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await getSession();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <PageHeader title="Settings" />
      <AccountSection name={session.user.firstName} region={session.region} />
      <AppearanceSection />
      <WalletSection session={session} />
      <ConnectorSection url={getConnectorUrl()} />
    </div>
  );
}
