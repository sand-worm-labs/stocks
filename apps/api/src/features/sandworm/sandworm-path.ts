// The routes that pass a call to Sandworm's API on: `/sandworm/api/<what Sandworm's API calls it>`
export const SANDWORM_API_PREFIX = "/sandworm/api/";

// A segment of a path as a URL writes it, with nothing in it that moves somewhere else
const SEGMENT = /^[\w.~%!$&'()*+,;=:@-]+$/;

/// The path on Sandworm's API that a call made to this API stands for, with its query, or nothing when it is not one that can be passed on.
/// The host is never taken from the caller: only a path under Sandworm's own API is ever asked for, so a call can't be made to point
/// somewhere else with `..`, an encoded slash or a second `//`.
export function toSandwormPath(url: string) {
  const { pathname, search } = new URL(url, "http://stocks.local");
  if (!pathname.startsWith(SANDWORM_API_PREFIX)) return undefined;

  const segments = pathname.slice(SANDWORM_API_PREFIX.length).split("/");
  const isSafe = segments.every(
    segment =>
      SEGMENT.test(segment) && !isDots(segment) && !isHidingSlash(segment)
  );
  return isSafe ? `/${segments.join("/")}${search}` : undefined;
}

const isDots = (segment: string) => /^(%2e|\.){1,2}$/i.test(segment);
const isHidingSlash = (segment: string) => /%(2f|5c)/i.test(segment);
