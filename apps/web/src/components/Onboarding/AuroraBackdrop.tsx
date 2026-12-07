"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { buildAuroraFrame } from "@/lib/onboarding/aurora";

const ROWS = 72;

export function AuroraBackdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const dark = useTheme().resolvedTheme === "dark";

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;

    let frame = 0;
    let image: ImageData | undefined;
    const point = [0, 0, 0, 0];

    const draw = (seconds: number) => {
      const { clientWidth, clientHeight } = element;
      if (!clientWidth || !clientHeight) return;
      const columns = Math.round((ROWS * clientWidth) / clientHeight);
      if (!image || image.width !== columns) {
        element.width = columns;
        element.height = ROWS;
        image = context.createImageData(columns, ROWS);
      }

      const colour = buildAuroraFrame(seconds, dark);
      const { data } = image;
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < columns; x++) {
          colour((x + 0.5) / columns, (y + 0.5) / ROWS, point);
          const at = (y * columns + x) * 4;
          data[at] = point[0] ?? 0;
          data[at + 1] = point[1] ?? 0;
          data[at + 2] = point[2] ?? 0;
          data[at + 3] = (point[3] ?? 0) * 255;
        }
      }
      context.putImageData(image, 0, 0);
    };

    const run = (now: number) => {
      frame = requestAnimationFrame(run);
      draw(now / 1000);
    };

    const resize = new ResizeObserver(() => draw(2));
    if (reduced) resize.observe(element);
    else frame = requestAnimationFrame(run);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [reduced, dark]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <canvas ref={canvas} className="size-full opacity-60 dark:opacity-50" />
    </div>
  );
}
