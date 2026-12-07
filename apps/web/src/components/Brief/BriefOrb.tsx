import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

// The orb above the idea box, drawn in code, so it has no picture, no background to hide and stays sharp at any size. From the outside in:
// a glow that breathes and shifts colour, a glass sphere with colour swirling in it (a slow conic turn, and three blobs on their own loops),
// the light on its glass, and a shadow that shrinks as it floats up.
const BLUE = "#4f6bff";
const VIOLET = "#9b5cff";
const PINK = "#ff6fb1";
const ORANGE = "#ff9a5c";

const getBlobStyle = (colour: string): CSSProperties => ({
  background: `radial-gradient(circle at 50% 50%, ${colour}, transparent 68%)`,
});

const SWIRL: CSSProperties = {
  background: `conic-gradient(from 0deg, ${BLUE}, ${VIOLET}, ${PINK}, ${ORANGE}, ${PINK}, ${BLUE})`,
};
const GLOW: CSSProperties = {
  background: `radial-gradient(circle, ${VIOLET}55, ${PINK}22 45%, transparent 70%)`,
};
const GLASS: CSSProperties = {
  boxShadow:
    "inset 0 -14px 30px rgba(255,255,255,0.35), inset 0 10px 24px rgba(255,255,255,0.25), inset 0 0 0 1px rgba(255,255,255,0.45)",
};
const SHINE: CSSProperties = {
  background:
    "radial-gradient(ellipse at 50% 50%, rgba(255,255,255,0.95), rgba(255,255,255,0) 70%)",
};

// A hero on the idea page, smaller on a phone so the idea box still shows without scrolling. The agent at work uses it smaller still.
const HERO_SIZE = "size-16 md:size-[clamp(80px,13vh,130px)]";

export function BriefOrb({ className = HERO_SIZE }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-hero-orb-in relative transition-transform duration-500 ease-out hover:scale-110",
        className
      )}
    >
      <div
        className="animate-hero-orb-glow absolute -inset-[14%] rounded-full"
        style={GLOW}
      />
      <div
        className="animate-core-shadow absolute inset-x-[18%] -bottom-[14%] h-[9%] rounded-[50%] bg-black blur-md"
        style={{ opacity: 0.12 }}
      />
      <div className="animate-hero-orb-float relative size-full">
        <div className="relative size-full overflow-hidden rounded-full bg-white/40 dark:bg-white/10">
          <div
            className="animate-core-swirl absolute -inset-[20%] opacity-70 blur-xl"
            style={SWIRL}
          />
          <div
            className="animate-core-blob-a absolute top-[5%] left-[5%] size-3/5 blur-lg"
            style={getBlobStyle(BLUE)}
          />
          <div
            className="animate-core-blob-b absolute top-[25%] right-[0%] size-3/5 blur-lg"
            style={getBlobStyle(PINK)}
          />
          <div
            className="animate-core-blob-c absolute bottom-[0%] left-[20%] size-3/5 blur-lg"
            style={getBlobStyle(ORANGE)}
          />
          <div className="absolute inset-0 rounded-full" style={GLASS} />
          <div
            className="absolute top-[7%] left-[16%] h-[26%] w-[44%] -rotate-[28deg] rounded-[50%] blur-[2px]"
            style={SHINE}
          />
        </div>
      </div>
    </div>
  );
}
