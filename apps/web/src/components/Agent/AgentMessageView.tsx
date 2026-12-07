import { listAnswerPages } from "@/lib/notebook/sources";
import type { AgentMessage } from "@/types/agent";

import { AgentThinking } from "./AgentThinking";
import { BlockView } from "./blocks/registry";
import { ChatSources } from "./ChatSources";
import { MessageActions } from "./MessageActions";

type AgentMessageViewProps = {
  message: AgentMessage;
  thinking?: boolean;
  // Whether this answer is in the research already
  isKept?: boolean;
};

export function AgentMessageView({
  message,
  thinking,
  isKept,
}: AgentMessageViewProps) {
  const { id, from, blocks } = message;
  if (from === "user") {
    return (
      <div
        data-message
        data-id={id}
        data-from="user"
        className="flex justify-end pl-10"
      >
        {blocks.map((block, i) =>
          block.type === "text" ? (
            <p
              key={i}
              className="text-ink-500 dark:text-ink-100 w-fit max-w-full rounded-2xl rounded-br-sm bg-[#eaedef] px-4 py-2.5 text-[13px] leading-relaxed break-words whitespace-pre-wrap max-lg:text-[15px] dark:bg-white/10"
            >
              {block.text}
            </p>
          ) : null
        )}
      </div>
    );
  }

  const said = blocks
    .flatMap(block => (block.type === "text" ? [block.text] : []))
    .join("\n\n");

  return (
    <div
      data-message
      data-id={id}
      data-from="agent"
      className="flex flex-col gap-2"
    >
      {thinking && (
        <div data-thinking>
          <AgentThinking />
        </div>
      )}
      {blocks.map((block, i) => (
        <BlockView key={i} block={block} />
      ))}
      <ChatSources findings={listAnswerPages(message)} />
      {said && <MessageActions text={said} isKept={isKept} />}
    </div>
  );
}
