"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type SliderProps = ComponentProps<typeof SliderPrimitive.Root> & {
  // Colours for the filled part and the handle, when the value is not the brand's
  rangeClassName?: string;
  thumbClassName?: string;
  // A number shown on the handle, so it can be read where the finger is
  valueLabel?: string;
};

function Slider({
  className,
  rangeClassName,
  thumbClassName,
  valueLabel,
  ...props
}: SliderProps) {
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn(
        "relative flex h-5 w-full touch-none items-center select-none",
        className
      )}
      {...props}
    >
      <SliderPrimitive.Track className="bg-ink-300/25 relative h-1.5 grow overflow-hidden rounded-full dark:bg-white/15">
        <SliderPrimitive.Range
          className={cn("bg-primary absolute h-full", rangeClassName)}
        />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        className={cn(
          "border-primary bg-block-surface focus-visible:ring-primary/40 block size-4 rounded-full border-2 shadow transition-shadow outline-none focus-visible:ring-4",
          thumbClassName
        )}
      >
        {valueLabel && (
          <span
            aria-hidden="true"
            className="bg-ink-100 text-block-surface pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 rounded-md px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums shadow"
          >
            {valueLabel}
          </span>
        )}
      </SliderPrimitive.Thumb>
    </SliderPrimitive.Root>
  );
}

export { Slider };
