"use client";

import { useState } from "react";
import { PiCaretDown } from "react-icons/pi";

import { InlineLogo } from "@/components/SourceLink/InlineLogo";
import { SourceLogo } from "@/components/SourceLink/SourceLogo";
import { cn } from "@/lib/utils";
import type { Finding } from "@/types/design";

const NAMED = 3;
const LOGOS = 3;

const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

// "a.com, b.com, c.com, +4"
function namesOf(sites: string[]) {
  const named = sites.slice(0, NAMED).join(", ");
  const more = sites.length - NAMED;
  return more > 0 ? `${named}, +${more}` : named;
}

// Every outside page the conversation rests on, gathered into one card that opens to the links
export function ChatSources({ findings }: { findings: Finding[] }) {
  const [isOpen, setOpen] = useState(false);
  const urls = [...new Set(findings.map(({ url }) => url))];
  if (!urls.length) return null;

  const sites = [...new Set(urls.map(siteOf))];

  return (
    <section
      aria-label="Outside sources"
      className="bg-hover-bg flex-none rounded-2xl p-2 dark:bg-white/5"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpen(open => !open)}
        className="flex w-full flex-col gap-2 rounded-xl px-2 py-1.5 text-left"
      >
        <span className="flex w-full items-center justify-between gap-2 text-sm font-medium">
          Outside sources ({urls.length})
          <PiCaretDown
            aria-hidden="true"
            className={cn("transition-transform", isOpen && "rotate-180")}
          />
        </span>
        <span className="bg-block-surface flex w-full items-center gap-2.5 rounded-full py-1.5 pr-3 pl-2">
          <span aria-hidden="true" className="flex flex-none -space-x-1.5">
            {urls.slice(0, LOGOS).map(url => (
              <SourceLogo key={url} name={siteOf(url)} url={url} />
            ))}
          </span>
          <span className="text-ink-400 min-w-0 truncate text-[13px]">
            {namesOf(sites)}
          </span>
        </span>
      </button>
      {isOpen && (
        <ol className="flex flex-col gap-1 px-2 pt-1 pb-1.5">
          {findings.map(({ text, url }) => (
            <li
              key={`${url} ${text}`}
              className="text-[13px] leading-5 [overflow-wrap:anywhere]"
            >
              {text}{" "}
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-link underline underline-offset-2"
              >
                <InlineLogo url={url} />
                {siteOf(url)}
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
