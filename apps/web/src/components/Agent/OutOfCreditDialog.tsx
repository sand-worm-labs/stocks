import { PiBatteryWarning } from "react-icons/pi";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

type OutOfCreditDialogProps = {
  open: boolean;
  onClose: () => void;
};

// Told loudly, as the chat stops answering until there is credit again. It closes, because selling and closing a
// strategy don't need the AI and must stay in reach.
export function OutOfCreditDialog({ open, onClose }: OutOfCreditDialogProps) {
  return (
    <Dialog open={open} onOpenChange={isOpen => !isOpen && onClose()}>
      <DialogContent className="items-center gap-5 py-10 text-center sm:py-12">
        <PiBatteryWarning aria-hidden="true" className="text-error size-16" />
        <DialogTitle className="text-3xl">You're out of AI credit</DialogTitle>
        <DialogDescription className="max-w-[420px] text-base">
          The chat can't answer until you have more. Buy credits in Sandworm
          under Settings &gt; Credits. Your strategies stay as they are, and the
          buttons on their pages still work.
        </DialogDescription>
        <DialogClose className="bg-ink-500 dark:bg-ink-100 dark:text-ink-500 mt-2 w-full max-w-[280px] rounded-full px-6 py-3 text-base font-medium text-white">
          Got it
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
