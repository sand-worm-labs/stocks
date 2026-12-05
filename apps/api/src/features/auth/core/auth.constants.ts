import { settings } from "@/config/settings";
export const SESSION_COOKIE = "sw_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

// Every page needs a signed-in account except the sign-in page itself, so there is no list of protected pages to keep up to date.
// Signing in is required unless AUTH_REQUIRED is set to "false", for working on the app without a wallet.
export const isAuthRequired = () => settings().auth.isRequired;

// The one person there is when sign-in is switched off. A real account id has this shape (a uuid), which is what the database keeps
// strategies under, so working locally goes through the same code as everyone else.
export const LOCAL_USER_ID = "00000000-0000-4000-8000-000000000000";

// The cookie the person's login on Sandworm used to be kept in. It is kept in the database now; the cookie is only cleared where it is found.
export const SANDWORM_COOKIE = "sw_sandworm";
