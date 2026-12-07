import { InlineLogo } from "@/components/SourceLink/InlineLogo";
import { proseFont, reportFont } from "@/config/fonts";
import { cn } from "@/lib/utils";
import type { Finding } from "@/types/design";

const getSite = (url: string) => new URL(url).hostname.replace(/^www\./, "");

// What the web said about the idea, each with its source, drawn as the notebook's own text is. Read before the rules, so it is above them.
export function ResearchFindings({ findings }: { findings: Finding[] }) {
  if (!findings.length) return null;

  return (
    <section aria-label="Research" className="flex flex-col gap-2">
      <h3 className={cn(reportFont.className, "text-lg font-semibold")}>
        What the web says
      </h3>
      <ul
        className={cn(
          proseFont.className,
          "ml-4 flex list-disc flex-col gap-1 text-[15px] leading-7 [overflow-wrap:anywhere]"
        )}
      >
        {findings.map(({ text, url }) => (
          <li key={`${url} ${text}`} className="animate-fade-up">
            {text}{" "}
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-link underline underline-offset-2"
            >
              <InlineLogo url={url} />
              {getSite(url)}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
