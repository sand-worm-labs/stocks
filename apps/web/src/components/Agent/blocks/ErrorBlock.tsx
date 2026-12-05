import { PiWarningCircle } from "react-icons/pi";

// Something that went wrong on the way. It isn't an answer, so it is not drawn as one and has none of an answer's buttons.
export function ErrorBlock({ text }: { text: string }) {
  return (
    <p
      data-block
      className="text-error flex gap-2 py-1 text-[13px] leading-5 [overflow-wrap:anywhere] max-lg:text-[15px]"
    >
      <PiWarningCircle aria-hidden="true" className="mt-1 flex-none" />
      {text}
    </p>
  );
}
