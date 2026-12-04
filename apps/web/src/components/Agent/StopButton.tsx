import { PiStop } from "react-icons/pi";

import { RotatingGradientRing } from "./RotatingGradientRing";

// Sandworm's stop button: a square inside the turning ring, where the send button is
export function StopButton({ onStop }: { onStop: () => void }) {
  return (
    <div className="relative flex size-9 flex-shrink-0 items-center justify-center">
      <RotatingGradientRing size={36} />
      <button
        type="button"
        onClick={onStop}
        // The box keeps the cursor, as it does around the send button
        onPointerDown={event => event.preventDefault()}
        aria-label="Stop generation"
        className="absolute inset-0 flex items-center justify-center rounded-full"
      >
        <PiStop size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
