"use client";

import { type CSSProperties, useId, useRef } from "react";

import { useRobotGaze } from "@/hooks/use-robot-gaze";
import { useTypingSpin } from "@/hooks/use-typing-spin";
import { cn } from "@/lib/utils";

// The agent's face, drawn in code so it stays sharp at any size: our dark purple tile as a robot's head, inside a frame with the colours of
// the ring round our icons (FancyIcon). The colours hold still until someone types (see useTypingSpin) or a strategy is being started.
const RING: CSSProperties = {
  background:
    "conic-gradient(#6368ff, #cbecff, #7bff42, #2db2ff, #f00, #ded757, #ff00e1, #6368ff)",
};

// Leaves only the padding of the box painted, so the frame has nothing behind the robot, on a light page or a dark one
const FRAME: CSSProperties = {
  padding: "max(1.5px, 2.2%)",
  mask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
  WebkitMask:
    "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
  maskComposite: "exclude",
  WebkitMaskComposite: "xor",
};

const GLOW: CSSProperties = {
  background:
    "radial-gradient(circle, #a308f055, #6368ff22 45%, transparent 70%)",
};

// Moves a part as far as `--look-x` and `--look-y` say (see useRobotGaze): the eyes go furthest, the face less, the head only tips
const follow = (x: number, y: number): CSSProperties => ({
  transform: `translate(calc(var(--look-x, 0) * ${x}px), calc(var(--look-y, 0) * ${y}px))`,
  transition: "transform 140ms ease-out",
});
const TILT: CSSProperties = {
  transform: "rotate(calc(var(--look-x, 0) * 5deg))",
  transformOrigin: "50px 70px",
  transition: "transform 220ms ease-out",
};

// A hero on the idea page, smaller on a phone so the idea box still shows without scrolling
const HERO_SIZE = "size-16 md:size-[clamp(80px,13vh,130px)]";

export function AgentRobot({ className = HERO_SIZE }: { className?: string }) {
  // Every robot on a page needs gradients of its own name
  const id = useId().replace(/:/g, "");
  const robot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  useRobotGaze(robot);
  useTypingSpin(ring);
  const head = `${id}-head`;
  const visor = `${id}-visor`;

  return (
    <div
      ref={robot}
      aria-hidden="true"
      className={cn("group/robot animate-robot-in relative", className)}
    >
      <div
        className="animate-robot-glow absolute -inset-[30%] rounded-full"
        style={GLOW}
      />
      <div
        className="absolute inset-0 overflow-hidden rounded-[30%]"
        style={FRAME}
      >
        {/* Two boxes, so the steady turn of a start and the turn from typing don't undo each other */}
        <div className="absolute -inset-1/4 motion-safe:group-has-[[data-starting=true]]/start:animate-[spin_2s_linear_infinite]">
          <div ref={ring} className="size-full" style={RING} />
        </div>
      </div>
      <svg
        viewBox="0 0 100 100"
        fill="none"
        className="animate-robot-float relative size-full"
      >
        <g style={TILT}>
          <line
            x1="50"
            y1="28"
            x2="50"
            y2="19"
            stroke="#7d39d0"
            strokeWidth="3"
          />
          <circle
            className="group-data-[typing=true]/robot:fill-[#2db2ff] motion-safe:animate-pulse"
            cx="50"
            cy="16.5"
            r="4.5"
            fill="#a308f0"
          />
          <rect x="14" y="45" width="7" height="18" rx="3.5" fill="#7d39d0" />
          <rect x="79" y="45" width="7" height="18" rx="3.5" fill="#7d39d0" />
          <rect
            x="19"
            y="27"
            width="62"
            height="54"
            rx="19"
            fill={`url(#${head})`}
            stroke="#7d39d0"
            strokeWidth="1.5"
          />
          <g style={follow(2.5, 2)}>
            <rect
              x="27"
              y="39"
              width="46"
              height="25"
              rx="12.5"
              fill={`url(#${visor})`}
            />
            <g style={follow(3.5, 2.5)}>
              <g className="animate-robot-blink" fill="#fff">
                <rect x="37" y="45.5" width="8" height="12" rx="4" />
                <rect x="55" y="45.5" width="8" height="12" rx="4" />
              </g>
            </g>
            <path
              className="group-data-[typing=true]/robot:hidden"
              d="M43 71q7 4.5 14 0"
              stroke="#b8b3fa"
              strokeWidth="3"
              strokeLinecap="round"
            />
            {/* An open mouth while words are going in */}
            <ellipse
              className="hidden group-data-[typing=true]/robot:block"
              cx="50"
              cy="72.5"
              rx="4.5"
              ry="3.5"
              fill="#b8b3fa"
            />
          </g>
        </g>
        <defs>
          <linearGradient
            id={head}
            x1="50"
            y1="27"
            x2="50"
            y2="81"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0.04" stopColor="#6b4f9c" />
            <stop offset="0.5" stopColor="#1a071c" />
          </linearGradient>
          <linearGradient
            id={visor}
            x1="50"
            y1="39"
            x2="50"
            y2="64"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#0d0d1f" />
            <stop offset="1" stopColor="#2a1650" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
