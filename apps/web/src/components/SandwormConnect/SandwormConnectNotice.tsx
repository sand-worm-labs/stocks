"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";

import {
  CONNECT_NOTICE,
  type ConnectOutcome,
  TRY_AGAIN_LABEL,
} from "@/constants/sandworm-connect";
import {
  connectSandworm,
  forgetConnectFailed,
  rememberConnectFailed,
} from "@/lib/sandworm/connect";

const OUTCOME_PARAM = "sandworm";
// Long enough to read the steps for another account
const FAILURE_TOAST_MS = 20_000;

const isOutcome = (value: string | null): value is ConnectOutcome =>
  value !== null && value in CONNECT_NOTICE;

function tell(outcome: ConnectOutcome) {
  const { title, description } = CONNECT_NOTICE[outcome];
  if (outcome === "connected") {
    forgetConnectFailed();
    return void toast.success(title, { description });
  }
  rememberConnectFailed();
  toast.error(title, {
    description,
    duration: FAILURE_TOAST_MS,
    action: { label: TRY_AGAIN_LABEL, onClick: connectSandworm },
  });
}

/// Says how connecting Sandworm ended, once, when the API brings the person back with `?sandworm=`, and takes it off the address so a
/// reload doesn't say it again
export function SandwormConnectNotice() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const outcome = searchParams.get(OUTCOME_PARAM);

  useEffect(() => {
    if (!isOutcome(outcome)) return;
    tell(outcome);
    const rest = new URLSearchParams(searchParams);
    rest.delete(OUTCOME_PARAM);
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }, [outcome, pathname, router, searchParams]);

  return null;
}
