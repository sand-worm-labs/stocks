"use client";

import { useCallback, useRef, useState } from "react";

// The height of an element as it changes, and the ref to put on it. Undefined until it has been measured.
export function useElementHeight() {
  const [height, setHeight] = useState<number>();
  const observer = useRef<ResizeObserver>(null);

  const ref = useCallback((element: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!element) return;
    observer.current = new ResizeObserver(([entry]) =>
      setHeight(Math.ceil(entry?.borderBoxSize[0]?.blockSize ?? 0))
    );
    observer.current.observe(element);
  }, []);

  return [height, ref] as const;
}
