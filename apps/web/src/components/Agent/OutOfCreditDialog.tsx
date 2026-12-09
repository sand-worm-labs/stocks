import { PiBatteryWarning } from "react-icons/pi";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { SANDWORM_DISCORD_URL } from "@/constants/flow";

type OutOfCreditDialogProps = {
  open: boolean;
  onClose: () => void;
};

// Told loudly, as the chat stops answering until there is credit again. It closes, because selling and closing a
// strategy don't need the AI and must stay in reach.
export function OutOfCreditDialog({ open, onClose }: OutOfCreditDialogProps) {
  return (
    <Dialog open={open} onOpenChange={isOpen => !isOpen && onClose()}>
      <DialogContent
        className="items-center gap-5 py-10 text-center sm:py-12"
        onOpenAutoFocus={event => event.preventDefault()}
      >
        <PiBatteryWarning aria-hidden="true" className="text-error size-16" />
        <DialogTitle className="text-3xl">You're out of AI credit</DialogTitle>
        <DialogDescription className="max-w-[420px] text-base">
          The chat can't answer until you have more. Join our Discord to claim
          more credit. Your strategies stay as they are, and the buttons on
          their pages still work.
        </DialogDescription>
        <a
          href={SANDWORM_DISCORD_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-ink-500 dark:bg-ink-100 dark:text-ink-500 mt-2 w-full max-w-[280px] rounded-full px-6 py-3 text-base font-medium text-white"
        >
          Join Discord to claim credit
        </a>
        <DialogClose className="text-ink-300 w-full max-w-[280px] rounded-full px-6 py-2 text-base font-medium">
          Got it
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
