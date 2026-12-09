import Image from "next/image";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const IMAGE = {
  "not-found": { src: "/img/not-found.png", width: 1400, height: 515 },
  error: { src: "/img/error.png", width: 1400, height: 565 },
};

type ErrorScreenProps = {
  code: string;
  title: string;
  text: string;
  image: keyof typeof IMAGE;
  // Inside the app's frame it fills what is left of the page; outside it, the whole window
  isFullPage?: boolean;
  // The ways out: a button or a link each
  children: ReactNode;
};

// What a page that isn't there, or one that broke, says: its code, what happened, where to go, and the marble machine under it. It is a
// column that grows to the height of the window, so on a phone the machine drops below the words instead of lying across them.
export function ErrorScreen({
  code,
  title,
  text,
  image,
  isFullPage,
  children,
}: ErrorScreenProps) {
  const { src, width, height } = IMAGE[image];

  return (
    <main
      className={cn(
        "font-body relative flex w-full flex-col items-center overflow-hidden px-4 pt-[8dvh] text-center",
        isFullPage ? "min-h-dvh pt-[14dvh]" : "min-h-[calc(100dvh-9rem)]"
      )}
    >
      <p
        aria-hidden="true"
        className="font-tertiary text-[clamp(4.5rem,24vw,8rem)] leading-none"
      >
        {code}
      </p>
      <h1 className="mt-4 text-2xl font-medium text-balance md:text-[26px]">
        {title}
      </h1>
      <p className="text-ink-500 dark:text-ink-400 mt-2 max-w-md text-base text-balance">
        {text}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {children}
      </div>
      {/* Pushed to the bottom of the window, where the machine stands on the page's edge. The picture is mostly empty at its sides, so on a phone it is drawn wider than the screen and cropped by it, which fills it with the machine. */}
      <div className="mt-auto flex w-full justify-center pt-10">
        <Image
          src={src}
          width={width}
          height={height}
          alt=""
          sizes="(min-width: 768px) 768px, 100vw"
          className="pointer-events-none w-[170%] max-w-none shrink-0 select-none md:w-full md:max-w-3xl"
        />
      </div>
    </main>
  );
}
