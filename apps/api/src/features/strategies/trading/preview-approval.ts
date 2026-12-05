import { createHash } from "node:crypto";

import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";
import { readPreview, signPreview } from "@/features/auth/core/token";

// A digest of what was asked, the same however the keys happen to be ordered
function toCanonicalText(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(toCanonicalText).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, inner]) => inner !== undefined)
      .sort(([firstKey], [secondKey]) => firstKey.localeCompare(secondKey));
    const fields = entries.map(([key, inner]) => {
      const name = JSON.stringify(key);
      return `${name}:${toCanonicalText(inner)}`;
    });
    return `{${fields.join(",")}}`;
  }
  return JSON.stringify(value);
}

export const computeDigest = (args: unknown) =>
  createHash("sha256").update(toCanonicalText(args)).digest("hex");

type Scope = {
  ownerId: string;
  strategyId: string;
  action: string;
  revision: number;
  args: unknown;
};

// What is given with a preview. It stops working after a few minutes, or the moment the strategy is saved by anything else.
export const signApproval = ({ args, ...scope }: Scope) =>
  signPreview({ ...scope, digest: computeDigest(args) });

const STALE =
  "The strategy has changed since it was previewed. Preview it again to see what it would do now";

// Refuses unless the token is for exactly this person, strategy, action and request, and the strategy is still as it was when it was shown.
// Each refusal says what to do, as the person (or their agent) is the one who has to.
export async function checkApproval(token: string | undefined, scope: Scope) {
  if (!token)
    throw new StrategyError(
      "Preview this first: it needs the approval the preview gives, so what is done is what was shown",
      400
    );
  const claims = await readPreview(token);
  if (!claims)
    throw new StrategyError(
      "That approval has run out or isn't valid. Preview it again",
      400
    );
  const isSame =
    claims.ownerId === scope.ownerId &&
    claims.strategyId === scope.strategyId &&
    claims.action === scope.action &&
    claims.digest === computeDigest(scope.args);
  if (!isSame)
    throw new StrategyError(
      "That approval is for something else. Preview exactly what you want to do, then apply it",
      400
    );
  if (claims.revision !== scope.revision) throw new StrategyError(STALE, 409);
}
