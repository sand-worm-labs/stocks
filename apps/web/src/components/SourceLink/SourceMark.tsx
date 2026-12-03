import { cn } from "@/lib/utils";

type SourceMark = { letter: string; background: string };

const SOURCE_MARKS: Record<string, SourceMark> = {
  o1: { letter: "o1", background: "#111111" },
  "base.org": { letter: "", background: "#0052FF" },
  "verdict.co.uk": { letter: "V", background: "#E4002B" },
  "nasdaq.com": { letter: "N", background: "#0E1C36" },
  "sec.gov": { letter: "S", background: "#0B2A5B" },
  Sandworm: { letter: "§", background: "#A308F0" },
  "Yahoo Finance": { letter: "Y", background: "#6001D2" },
};

const NEUTRAL_SOURCE_MARK: SourceMark = { letter: "", background: "#6C757D" };

type SourceMarkProps = { name: string; className?: string };

export function SourceMark({ name, className }: SourceMarkProps) {
  const { letter, background } = SOURCE_MARKS[name] ?? {
    ...NEUTRAL_SOURCE_MARK,
    letter: name.charAt(0).toUpperCase(),
  };

  return (
    <span
      aria-hidden="true"
      style={{ background }}
      className={cn(
        "flex size-4 flex-none items-center justify-center rounded-full text-[8px] leading-none font-medium tracking-tight text-white",
        className
      )}
    >
      {letter}
    </span>
  );
}
