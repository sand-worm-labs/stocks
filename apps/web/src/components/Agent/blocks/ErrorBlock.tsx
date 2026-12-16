import { PiWarningCircle } from "react-icons/pi";

import { ReconnectSandwormButton } from "@/components/SandwormConnect/ReconnectSandwormButton";
import type { ErrorFix } from "@/types/agent";

type ErrorBlockProps = { text: string; fix?: ErrorFix };

// Something that went wrong on the way. It isn't an answer, so it is not drawn as one and has none of an answer's buttons; only the one
// that puts it right, when there is one.
export function ErrorBlock({ text, fix }: ErrorBlockProps) {
  return (
    <div data-block className="flex flex-col gap-2 py-1">
      <p className="text-error flex gap-2 text-[13px] leading-5 [overflow-wrap:anywhere] max-lg:text-[15px]">
        <PiWarningCircle aria-hidden="true" className="mt-1 flex-none" />
        {text}
      </p>
      {fix === "connect-sandworm" && (
        <ReconnectSandwormButton className="ml-6" />
      )}
    </div>
  );
}
