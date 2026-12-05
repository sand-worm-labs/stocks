import {
  lookup as systemLookup,
  promises as dns,
  type LookupAddress,
  type LookupOptions,
} from "node:dns";

import { Agent, setGlobalDispatcher } from "undici";

// Asked only when the machine's own resolver can't find a host. Some home routers fail on hosts the API needs (api.coinbase.com, the list of
// stocks on Base), and without it the market is empty.
const PUBLIC_RESOLVERS = ["1.1.1.1", "8.8.8.8"];
const NOT_FOUND = new Set(["ENOTFOUND", "EAI_AGAIN", "ENODATA"]);

// Sandworm has taken over 15 seconds to connect to, past the 10 that fetch allows unless told
export const CONNECT_TIMEOUT_MS = 30_000;

const resolver = new dns.Resolver();
resolver.setServers(PUBLIC_RESOLVERS);

type Callback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number
) => void;

const isNotFound = (error: NodeJS.ErrnoException | null) =>
  Boolean(error?.code && NOT_FOUND.has(error.code));

// A host's address the way the network layer asks for one: the machine's resolver, then the public ones for a host it couldn't find
function lookup(hostname: string, options: LookupOptions, callback: Callback) {
  systemLookup(hostname, { ...options, all: true }, (error, found) => {
    if (!isNotFound(error)) return answer(options, callback, error, found);
    resolver.resolve4(hostname).then(
      addresses =>
        answer(
          options,
          callback,
          null,
          addresses.map(address => ({ address, family: 4 }))
        ),
      () => answer(options, callback, error, [])
    );
  });
}

function answer(
  options: LookupOptions,
  callback: Callback,
  error: NodeJS.ErrnoException | null,
  found: LookupAddress[]
) {
  if (error) return callback(error, options.all ? [] : "");
  if (options.all) return callback(null, found);
  const [first] = found;
  return callback(null, first?.address ?? "", first?.family ?? 4);
}

/// Every outside call the API makes (fetch) looks hosts up this way from now on, and waits this long to connect
export function lookUpHostsWithFallback() {
  const connect = { lookup, timeout: CONNECT_TIMEOUT_MS };
  setGlobalDispatcher(new Agent({ connect }));
}
