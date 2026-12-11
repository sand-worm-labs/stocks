// What the person said, on their side of the chat
export function UserBubble({ text }: { text: string }) {
  return (
    <p className="text-ink-500 dark:text-ink-100 w-fit max-w-full rounded-2xl rounded-br-sm bg-[#eaedef] px-4 py-2.5 text-[13px] leading-relaxed break-words whitespace-pre-wrap max-lg:text-[15px] dark:bg-white/10">
      {text}
    </p>
  );
}
