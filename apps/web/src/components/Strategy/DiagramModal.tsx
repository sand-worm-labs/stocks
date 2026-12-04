"use client";

import { PiArrowsOut, PiX } from "react-icons/pi";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { FlowCanvas, type FlowCanvasProps } from "./FlowCanvas";

const BUTTON =
  "text-ink-400 hover:text-ink-100 hover:bg-hover-bg flex size-7 flex-none items-center justify-center rounded-md transition-colors";

// The column the diagram sits in shrinks it until its words are hard to read, so it can be opened across the whole window
export function DiagramModal(canvas: FlowCanvasProps) {
  return (
    <Dialog>
      <DialogTrigger
        aria-label="Open the diagram larger"
        title="Open larger"
        className={`${BUTTON} bg-block-surface border-border-secondary dark:border-border-tertiary absolute top-2 right-2 z-10 border shadow-sm`}
      >
        <PiArrowsOut aria-hidden="true" size={14} />
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        // The diagram measures where its lines join as it appears, which a dialog still growing would put off
        className="!animate-none sm:max-w-[min(1400px,100%)]"
        // Escape in a number field puts the old number back; it should not also close the diagram
        onEscapeKeyDown={event => {
          if (event.target instanceof HTMLInputElement) event.preventDefault();
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-base">Diagram</DialogTitle>
          <DialogClose aria-label="Close" className={BUTTON}>
            <PiX aria-hidden="true" size={16} />
          </DialogClose>
        </div>
        {/* The dialog scrolls when the diagram is tall, so it is never shrunk to fit */}
        <div className="flex-none">
          <FlowCanvas {...canvas} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
