import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignInOptions } from "@/components/SignIn/SignInOptions";

const wallet = {
  status: "ready",
  connecting: false,
  signInWithGoogle: vi.fn(),
  openSignIn: vi.fn(),
  sendEmailCode: vi.fn(),
  verifyEmailCode: vi.fn(),
};
vi.mock("@/components/scaffold-eth/WalletContext", () => ({
  useWallet: () => wallet,
}));

describe("SignInOptions", () => {
  beforeEach(() => {
    wallet.status = "ready";
    wallet.signInWithGoogle.mockReset();
    wallet.openSignIn.mockReset();
    wallet.sendEmailCode.mockReset().mockResolvedValue(undefined);
    wallet.verifyEmailCode.mockReset().mockResolvedValue(undefined);
  });

  it("leads with Google and email, and leaves the wallet to a small link for those who have one", () => {
    render(<SignInOptions />);

    expect(
      screen.getByRole("button", { name: "Continue with Google" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Continue with email" })
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "I have a crypto wallet" })
    );
    expect(wallet.openSignIn).toHaveBeenCalledOnce();
    expect(screen.queryByText("Connect a wallet")).toBeNull();
  });

  it("signs in with Google", () => {
    render(<SignInOptions />);
    fireEvent.click(
      screen.getByRole("button", { name: "Continue with Google" })
    );
    expect(wallet.signInWithGoogle).toHaveBeenCalledOnce();
  });

  it("asks for the email, then for the code that was sent to it", async () => {
    render(<SignInOptions />);
    fireEvent.click(
      screen.getByRole("button", { name: "Continue with email" })
    );

    fireEvent.change(screen.getByLabelText("Your email"), {
      target: { value: " ada@example.com " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));
    await waitFor(() => screen.getByLabelText("The code from your email"));
    expect(wallet.sendEmailCode).toHaveBeenCalledWith("ada@example.com");

    fireEvent.change(screen.getByLabelText("The code from your email"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(wallet.verifyEmailCode).toHaveBeenCalledWith("123456")
    );
  });

  it("says what went wrong, and stays on the code so it can be tried again", async () => {
    wallet.verifyEmailCode.mockRejectedValue(
      new Error("That code isn't right")
    );
    render(<SignInOptions />);
    fireEvent.click(
      screen.getByRole("button", { name: "Continue with email" })
    );
    fireEvent.change(screen.getByLabelText("Your email"), {
      target: { value: "ada@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));
    await waitFor(() => screen.getByLabelText("The code from your email"));
    fireEvent.change(screen.getByLabelText("The code from your email"), {
      target: { value: "000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(
      /isn't right/
    );
    expect(screen.getByLabelText("The code from your email")).toBeTruthy();
  });

  it("says so when sign-in isn't set up", () => {
    wallet.status = "off";
    render(<SignInOptions />);
    expect(screen.getByText(/isn't set up yet/)).toBeTruthy();
  });
});
