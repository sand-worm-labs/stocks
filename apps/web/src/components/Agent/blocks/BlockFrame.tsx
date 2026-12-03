import type { ReactNode } from "react";

type BlockFrameProps = {
  title: ReactNode;
  aside?: string;
  children: ReactNode;
};

export function BlockFrame({ title, aside, children }: BlockFrameProps) {
  return (
    <div
      data-block
      className="bg-hover-bg overflow-hidden rounded-[10px] dark:bg-white/5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2">
        <span className="flex items-center gap-2 text-[13px] font-medium">
          {title}
        </span>
        {aside && <span className="text-ink-400 text-xs">{aside}</span>}
      </div>
      {children}
    </div>
  );
}
