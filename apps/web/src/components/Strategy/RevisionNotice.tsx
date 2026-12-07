import { PiGitBranch } from "react-icons/pi";

import { AppLink } from "@/components/AppLink/AppLink";
import { Card } from "@/components/ui/card";
import type { BasedOn } from "@/types/store";

const describeChanges = (changes: BasedOn["changes"]) => {
  const listSymbolsOfKind = (kind: "remove" | "add") =>
    changes
      .filter(change => change.kind === kind)
      .map(({ symbol }) => symbol)
      .join(", ");
  return [
    listSymbolsOfKind("remove") && `removed ${listSymbolsOfKind("remove")}`,
    listSymbolsOfKind("add") && `added ${listSymbolsOfKind("add")}`,
  ]
    .filter(Boolean)
    .join(" · ");
};

// Said on a strategy that was made from another: which one, what was changed, and that a change made after seeing results can't be shown to help
// by testing it on the same past. It is said where the rules are read, so nobody finds it out from a better number in the results.
export function RevisionNotice({ basedOn }: { basedOn: BasedOn }) {
  const changes = describeChanges(basedOn.changes);

  return (
    <Card
      role="note"
      aria-label="This is a revision"
      className="flex items-start gap-3 p-4 md:p-5"
    >
      <PiGitBranch
        aria-hidden="true"
        size={20}
        className="text-ink-400 mt-0.5 flex-none"
      />
      <div className="flex flex-col gap-1">
        <h2 className="text-[15px] font-medium">
          Version {basedOn.number} of{" "}
          <AppLink
            route="portfolio"
            slug={basedOn.id}
            className="underline underline-offset-4"
          >
            {basedOn.name}
          </AppLink>
        </h2>
        <p className="text-ink-400 text-sm leading-6">
          {changes
            ? `Changed from it: ${changes}. `
            : "The same strategy, tested again on today's prices. "}
          {basedOn.afterResults &&
            "This was changed after seeing the earlier results, so a better number here is partly hindsight: the stocks that lost are the ones taken out. It doesn't show the change will help."}
        </p>
      </div>
    </Card>
  );
}
