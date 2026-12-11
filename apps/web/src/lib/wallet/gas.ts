import { call } from "@/lib/strategies/client";

/// Asks for the test ETH a wallet needs to pay for its transactions. The API gives it only when the wallet holds too little, and answers when it
/// has arrived. It never throws: it answers with the API's status, or why the API couldn't be asked.
// `token` is Dynamic's sign-in token as it is now, which names the wallet even when it was made after the person signed in.
export async function topUpGas(address: string, token?: string) {
  return call<{ status: string }>("/api/wallet/gas", "POST", {
    address,
    token,
  }).then(
    ({ status }) => status,
    (error: unknown) => (error instanceof Error ? error.message : "unreachable")
  );
}
