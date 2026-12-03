import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PromptBox } from "@/components/PromptBox/PromptBox";

const pressEnter = () => {
  const onSubmit = vi.fn();
  render(
    <PromptBox
      id="message"
      label="Message"
      value="Hello"
      onChange={() => {}}
      onSubmit={onSubmit}
      prompts={["Ask"]}
      controls={null}
      isChat
    />
  );
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
  return onSubmit;
};

describe("Enter in the message box", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("sends from a keyboard with keys", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));

    expect(pressEnter()).toHaveBeenCalledOnce();
  });

  it("starts a new line on a touch keyboard", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));

    expect(pressEnter()).not.toHaveBeenCalled();
  });
});
