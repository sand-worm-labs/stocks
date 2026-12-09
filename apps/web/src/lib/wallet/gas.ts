import { call } from "@/lib/strategies/client";

/// Asks for the test ETH a wallet needs to pay for the transaction it is about to send. The API gives it only when the wallet holds too little,
/// and answers when it has arrived. Nothing here stops the send: a wallet that already has some, or an API with no ETH to give, is left to try.
// `token` is Dynamic's sign-in token as it is now, which names the wallet even when it was made after the person signed in.
export async function topUpGas(address: string, token?: string) {
  await call("/api/wallet/gas", "POST", { address, token }).catch(
    () => undefined
  );
}
