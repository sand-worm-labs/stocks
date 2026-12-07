import { CheckRow } from "@/components/Check/CheckRow";
import { getCountryName, isRegionSupported } from "@/lib/region/countries";

import { RegionPicker } from "./RegionPicker";

export function RegionCheckRow({ region }: { region?: string }) {
  if (!region) {
    return (
      <CheckRow
        status="warn"
        title="Where do you live?"
        description="Tokenized stocks are offered outside the US. Tell me once."
        action={<RegionPicker />}
      />
    );
  }

  const supported = isRegionSupported(region);
  const name = getCountryName(region);

  return (
    <CheckRow
      status={supported ? "pass" : "warn"}
      title={`Where you live: ${name}`}
      description={
        supported
          ? "Tokenized stocks are offered outside the US. You confirm this once."
          : `Tokenized stocks aren't offered in ${name}.`
      }
      action={<RegionPicker region={region} />}
    />
  );
}
