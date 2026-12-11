"use client";

import { useState } from "react";
import { PiPencilSimple } from "react-icons/pi";

import { Tooltip } from "@/components/Tooltip/Tooltip";

import { useAgent } from "./AgentContext";
import { EditMessage } from "./EditMessage";
import { UserBubble } from "./UserBubble";

type UserMessageProps = { id: string; text: string; isEditable?: boolean };

export function UserMessage({ id, text, isEditable }: UserMessageProps) {
  const { edit } = useAgent();
  const [isEditing, setIsEditing] = useState(false);

  // Stays open if an answer starts meanwhile, so what was typed is not lost; it just can't be sent until then
  if (isEditing)
    return (
      <EditMessage
        text={text}
        onCancel={() => setIsEditing(false)}
        onSend={
          edit &&
          (words => {
            setIsEditing(false);
            edit(id, words);
          })
        }
      />
    );

  return (
    <div className="group flex min-w-0 flex-col items-end gap-1">
      <UserBubble text={text} />
      {isEditable && edit && (
        <Tooltip title="Edit" side="top">
          <button
            type="button"
            aria-label="Edit message"
            onClick={() => setIsEditing(true)}
            className="text-ink-300 hover:text-ink-400 hover:bg-hover-bg flex size-[21px] items-center justify-center rounded-md opacity-0 transition-all duration-150 group-hover:opacity-100 focus-visible:opacity-100 max-lg:size-9 max-lg:opacity-100"
          >
            <PiPencilSimple size={13} aria-hidden="true" />
          </button>
        </Tooltip>
      )}
    </div>
  );
}
