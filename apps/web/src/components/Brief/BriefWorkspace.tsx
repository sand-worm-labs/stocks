"use client";

import { type ReactNode, useCallback, useMemo, useState } from "react";

import { analyzeBrief } from "@/lib/brief/analyze";
import { parseBrief } from "@/lib/brief/parse";
import { applyChange } from "@/lib/brief/patch";
import type { BriefChange } from "@/types/brief";

import { BriefControls } from "./BriefControls";
import { BriefFeedback } from "./BriefFeedback";
import { BriefInput } from "./BriefInput";

// `shortcuts` is another way in, so it is shown only until there is something written to carry on with
type BriefWorkspaceProps = {
  initialText: string;
  examples: string[];
  shortcuts: ReactNode;
  isSignedIn: boolean;
};

// The brief, and what the agent makes of it. The words are the one source of truth: everything else is read from them,
// and a change to a control is written back into them, so what you typed and what the controls say can't disagree.
export function BriefWorkspace({
  initialText,
  examples,
  shortcuts,
  isSignedIn,
}: BriefWorkspaceProps) {
  const [text, setText] = useState(initialText);
  const analysis = useMemo(() => analyzeBrief(text), [text]);

  // Read from the latest words, not the ones this was made with, so changes that come close together can't undo each other
  const change = useCallback(
    (edit: BriefChange) =>
      setText(current => applyChange(current, parseBrief(current), edit)),
    []
  );

  // Anything written can be sent: what the words leave out is asked in the strategy's chat. Only a goal no strategy can plan for is held back,
  // and the page says why under the box.
  const { status } = analysis;
  const canContinue = status !== "empty" && status !== "unrealistic";

  return (
    <>
      <div className="flex flex-col gap-2.5">
        <BriefInput
          value={text}
          onChange={setText}
          canContinue={canContinue}
          actionLabel="Continue"
          isSignedIn={isSignedIn}
        />
        {/* What was read and what is wrong with it, close under the box and in from its rounded corners */}
        <div className="flex flex-col gap-2 px-2">
          {status !== "empty" && (
            <BriefControls fields={analysis.fields} onChange={change} />
          )}
          <BriefFeedback
            analysis={analysis}
            text={text}
            examples={examples}
            onReplace={setText}
          />
        </div>
      </div>
      {status === "empty" && shortcuts}
    </>
  );
}
