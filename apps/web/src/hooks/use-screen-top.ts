import { type RefObject, useLayoutEffect, useState } from "react";

// How far down the page an element starts, so it can be given the rest of the screen. Measured again when it is shown and when the
// window changes size.
export function useScreenTop(
  ref: RefObject<HTMLElement | null>,
  isShown: boolean
) {
  const [top, setTop] = useState(0);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !isShown) return;
    const measure = () =>
      setTop(element.getBoundingClientRect().top + window.scrollY);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [ref, isShown]);

  return top;
}
