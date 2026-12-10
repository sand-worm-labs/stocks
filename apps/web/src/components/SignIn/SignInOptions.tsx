"use client";

import { type FormEvent, useState } from "react";
import { FcGoogle } from "react-icons/fc";
import { PiCircleNotch, PiEnvelopeSimple } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { useWallet } from "@/components/scaffold-eth/WalletContext";
import { getErrorMessage } from "@/lib/strategies/client";
import { cn } from "@/lib/utils";

// The same shape as the sign-in buttons on the main Sandworm app: squarer than the app's pills
const BUTTON = cn(
  buttonVariants({ intent: "outline", size: "md", className: "w-full gap-2" }),
  "rounded-2xl disabled:cursor-wait disabled:opacity-70"
);

const FIELD =
  "border-border bg-block-surface focus:border-primary h-12 w-full rounded-2xl border px-4 text-center outline-none";

type Step = "options" | "email" | "code";

// How to sign in, in the words of someone who has no wallet: Google, or an email and the code sent to it. Dynamic makes a wallet for them behind
// it, and a wallet of their own is the small link under, for those who have one.
export function SignInOptions() {
  const wallet = useWallet("now");
  const [step, setStep] = useState<Step>("options");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [isWorking, setIsWorking] = useState(false);
  const isBusy = wallet.connecting || isWorking;

  if (wallet.status === "off")
    return (
      <p className="text-ink-400 text-center text-xs">
        Sign-in isn&apos;t set up yet. Add NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID to
        switch it on.
      </p>
    );

  const run = async (work: () => Promise<void>, next?: Step) => {
    setError(undefined);
    setIsWorking(true);
    try {
      await work();
      if (next) setStep(next);
    } catch (failure) {
      setError(getErrorMessage(failure));
    } finally {
      setIsWorking(false);
    }
  };

  const sendCode = (event: FormEvent) => {
    event.preventDefault();
    void run(() => wallet.sendEmailCode(email.trim()), "code");
  };

  const checkCode = (event: FormEvent) => {
    event.preventDefault();
    void run(() => wallet.verifyEmailCode(code.trim()));
  };

  if (step === "email")
    return (
      <form onSubmit={sendCode} className="flex w-full flex-col gap-3">
        <label htmlFor="sign-in-email" className="sr-only">
          Your email
        </label>
        <input
          id="sign-in-email"
          type="email"
          autoComplete="email"
          autoFocus
          required
          placeholder="you@example.com"
          value={email}
          onChange={event => setEmail(event.target.value)}
          className={FIELD}
        />
        <Problem text={error} />
        <button type="submit" disabled={isBusy || !email} className={BUTTON}>
          <Spinner isShown={isWorking} />
          Send me a code
        </button>
        <Back onClick={() => setStep("options")} />
      </form>
    );

  if (step === "code")
    return (
      <form onSubmit={checkCode} className="flex w-full flex-col gap-3">
        <p className="text-ink-200 text-center text-sm">
          We sent a code to <span className="font-medium">{email}</span>.
        </p>
        <label htmlFor="sign-in-code" className="sr-only">
          The code from your email
        </label>
        <input
          id="sign-in-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          maxLength={8}
          placeholder="Code"
          value={code}
          onChange={event => setCode(event.target.value)}
          className={cn(FIELD, "tracking-[0.3em]")}
        />
        <Problem text={error} />
        <button type="submit" disabled={isBusy || !code} className={BUTTON}>
          <Spinner isShown={isWorking} />
          Continue
        </button>
        <Back onClick={() => setStep("email")} label="Use a different email" />
      </form>
    );

  return (
    <div className="flex w-full flex-col gap-3">
      <button
        type="button"
        disabled={isBusy}
        onClick={() => wallet.signInWithGoogle()}
        className={BUTTON}
      >
        <FcGoogle size={20} aria-hidden="true" />
        Continue with Google
      </button>
      <button
        type="button"
        disabled={isBusy}
        onClick={() => setStep("email")}
        className={BUTTON}
      >
        <PiEnvelopeSimple size={20} aria-hidden="true" />
        Continue with email
      </button>
      <button
        type="button"
        disabled={isBusy}
        onClick={() => wallet.openSignIn()}
        className="text-ink-400 hover:text-ink-100 mt-1 min-h-11 text-sm transition-colors disabled:cursor-wait"
      >
        {wallet.connecting ? "Connecting…" : "I have a crypto wallet"}
      </button>
    </div>
  );
}

function Spinner({ isShown }: { isShown: boolean }) {
  return isShown ? (
    <PiCircleNotch size={20} aria-hidden="true" className="animate-spin" />
  ) : null;
}

function Problem({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="text-error text-center text-sm">
      {text}
    </p>
  ) : null;
}

function Back({
  onClick,
  label = "Back",
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-ink-400 hover:text-ink-100 min-h-11 text-sm transition-colors"
    >
      {label}
    </button>
  );
}
