"use client";

import { useEffect, useState } from "react";

// The window's size. A desktop's until the browser has been asked, so the server and the first paint agree.
export function useViewport() {
  const [size, setSize] = useState({ width: 1024, height: 768 });

  useEffect(() => {
    const read = () =>
      setSize({ width: window.innerWidth, height: window.innerHeight });
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);

  return size;
}
