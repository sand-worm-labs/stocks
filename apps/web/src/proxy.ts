import { type NextRequest, NextResponse } from "next/server";

import { ONBOARDING_COOKIES, ONBOARDING_PATH } from "@/constants/onboarding";
import {
  DEFAULT_AFTER_SIGN_IN,
  isAuthRequired,
  SESSION_COOKIE,
  SIGN_IN_PATH,
} from "@/lib/auth/config";
import { isOpenPage } from "@/lib/auth/open-pages";
import { readSession } from "@/lib/auth/token";
import { getOnboardedMarker } from "@/lib/onboarding/profile-marker";

const SHARE_PATH = "/share/";

const toSafeNextPath = (next: string | null) =>
  next?.startsWith("/") && !next.startsWith("//") ? next : undefined;

const goTo = (request: NextRequest, path: string) =>
  NextResponse.redirect(new URL(path, request.url));

// Not signed in: free to look around. A page that is someone's own asks them to sign in, and remembers where they were going.
function admitVisitor(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === SIGN_IN_PATH || isOpenPage(pathname))
    return NextResponse.next();

  const signIn = new URL(SIGN_IN_PATH, request.url);
  signIn.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(signIn);
}

// Signed in: a first visit goes through the stepper before anything else, and the sign-in page has nothing for them
function admitAccount(request: NextRequest, userId: string) {
  const { pathname, searchParams } = request.nextUrl;
  const onboarded =
    request.cookies.get(ONBOARDING_COOKIES.done)?.value ===
    getOnboardedMarker(userId);

  if (!onboarded) {
    if (pathname === ONBOARDING_PATH) return NextResponse.next();
    return goTo(request, ONBOARDING_PATH);
  }

  if (pathname !== SIGN_IN_PATH) return NextResponse.next();
  return goTo(
    request,
    toSafeNextPath(searchParams.get("next")) ?? DEFAULT_AFTER_SIGN_IN
  );
}

// The way into the app, for every page. Who signed in, and with which provider, makes no difference: it is our own session that is read.
export async function proxy(request: NextRequest) {
  // On by default. Only switched off to work on the app without a wallet.
  if (!isAuthRequired()) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith(SHARE_PATH))
    return NextResponse.next();

  const userId = await readSession(
    request.cookies.get(SESSION_COOKIE)?.value
  ).catch(() => undefined);

  return userId ? admitAccount(request, userId) : admitVisitor(request);
}

export const config = { matcher: ["/((?!api|_next|img|fonts|.*\\..*).*)"] };
