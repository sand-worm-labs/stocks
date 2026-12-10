"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PiPlus } from "react-icons/pi";

import { routeHref } from "@/config/routes";
import { PORTFOLIO_STATUS } from "@/constants/portfolio";
import { TONE_DOT_CLASSNAME } from "@/constants/tone";
import { WORKSPACE_ROW } from "@/constants/workspace";
import { cn } from "@/lib/utils";

import { RAIL_BUTTON } from "./RailContext";
import { useStrategyList } from "./StrategyListContext";

const NEW_LABEL = "New strategy";
const NEW_HREF = routeHref("newPortfolio")!;

// The way to a new one when the list is shut to a strip
export function NewStrategyIcon() {
  return (
    <Link
      href={NEW_HREF}
      aria-label={NEW_LABEL}
      title={NEW_LABEL}
      className={RAIL_BUTTON}
    >
      <PiPlus aria-hidden="true" size={20} />
    </Link>
  );
}

// Every strategy of the person's, newest first, as a chat app lists its conversations
export function StrategyList() {
  const strategies = useStrategyList();
  const pathname = usePathname();

  return (
    <nav aria-label="Your strategies" className="flex flex-col gap-0.5">
      <Link href={NEW_HREF} className={cn(WORKSPACE_ROW, "mb-2 font-medium")}>
        <PiPlus aria-hidden="true" size={16} />
        {NEW_LABEL}
      </Link>
      {strategies.map(({ id, name, status }) => {
        const href = routeHref("portfolio", undefined, id)!;
        const isOpen = pathname === href || pathname?.startsWith(`${href}/`);
        const { label, tone } = PORTFOLIO_STATUS[status];
        return (
          <Link
            key={id}
            href={href}
            aria-current={isOpen ? "page" : undefined}
            className={cn(
              WORKSPACE_ROW,
              isOpen &&
                "bg-primary-tint-75 hover:bg-primary-tint-75 dark:bg-primary/15 dark:hover:bg-primary/15 font-medium"
            )}
          >
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <span
              role="img"
              aria-label={label}
              title={label}
              className={cn(
                "size-1.5 flex-none rounded-full",
                TONE_DOT_CLASSNAME[tone]
              )}
            />
          </Link>
        );
      })}
    </nav>
  );
}
