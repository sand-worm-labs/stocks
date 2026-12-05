"use client";

import { buttonVariants } from "@/components/Button/Button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type DeleteBasketProps = { name: string; onDelete: () => void };

export function DeleteBasket({ name, onDelete }: DeleteBasketProps) {
  return (
    <Dialog>
      <DialogTrigger className="text-ink-400 hover:text-ink-100 text-sm">
        Delete
      </DialogTrigger>
      <DialogContent className="max-w-[420px]">
        <DialogTitle>Delete {name}?</DialogTitle>
        <DialogDescription>
          This draft is removed for good. No money is in it.
        </DialogDescription>
        <div className="flex justify-end gap-3">
          <DialogClose
            className={buttonVariants({ intent: "outline", size: "compact" })}
          >
            Keep it
          </DialogClose>
          <DialogClose
            onClick={onDelete}
            className={buttonVariants({ intent: "danger", size: "compact" })}
          >
            Delete
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
