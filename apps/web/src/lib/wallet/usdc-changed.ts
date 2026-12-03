// Each place that shows a wallet's USDC reads it for itself, so whatever changes it says so and they all read again
const USDC_CHANGED = "sandworm:usdc-changed";

export function announceUsdcChanged() {
  window.dispatchEvent(new Event(USDC_CHANGED));
}

// Calls `readAgain` on every change, until the function it answers with is called
export function onUsdcChanged(readAgain: () => void) {
  window.addEventListener(USDC_CHANGED, readAgain);
  return () => window.removeEventListener(USDC_CHANGED, readAgain);
}
