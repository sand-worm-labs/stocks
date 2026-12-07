"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { formatCount } from "@/lib/format";
import { getErrorMessage, restoreStrategy } from "@/lib/strategies/client";
import { deleteMany } from "@/lib/strategies/delete-many";
import { TRASH_DAYS } from "@/lib/strategies/manage";
import type { Portfolio } from "@/types/portfolios";

// Deletes strategies from the list, and says what happened, with a way back
export function useDeleteStrategies() {
  const router = useRouter();

  const undo = async (deleted: Portfolio[]) => {
    try {
      await Promise.all(deleted.map(({ id }) => restoreStrategy(id)));
    } catch (error) {
      toast.error("Couldn't put them all back", {
        description: getErrorMessage(error),
      });
    }
    router.refresh();
  };

  return async (portfolios: Portfolio[]) => {
    const { deleted, failed } = await deleteMany(portfolios);
    if (deleted.length) {
      toast.success(
        `${formatCount(deleted.length, "strategy")} moved to the trash`,
        {
          description: `Kept for ${TRASH_DAYS} days.`,
          action: { label: "Undo", onClick: () => void undo(deleted) },
        }
      );
    }
    for (const { portfolio, why } of failed)
      toast.error(`Couldn't delete ${portfolio.name}`, { description: why });
    router.refresh();
  };
}
