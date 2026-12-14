import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AgentRobot } from "@/components/Brief/AgentRobot";

const draw = () => {
  const { container } = render(
    <>
      <AgentRobot />
      <textarea aria-label="Idea" />
    </>
  );
  return {
    robot: container.firstElementChild as HTMLElement,
    box: container.querySelector("textarea") as HTMLTextAreaElement,
  };
};

const movePointer = (clientX: number, clientY: number) =>
  window.dispatchEvent(new MouseEvent("pointermove", { clientX, clientY }));

const lookOf = (robot: HTMLElement) => [
  robot.style.getPropertyValue("--look-x"),
  robot.style.getPropertyValue("--look-y"),
];

describe("the robot", () => {
  afterEach(() => vi.useRealTimers());

  it("looks where the pointer is, and no further than all the way", () => {
    const { robot } = draw();

    movePointer(130, -5000);

    expect(lookOf(robot)).toEqual(["0.50", "-1.00"]);
  });

  it("looks down at the words as they are typed, then stops being busy", () => {
    vi.useFakeTimers();
    const { robot, box } = draw();

    fireEvent.input(box, { target: { value: "a".repeat(35) } });

    expect(lookOf(robot)).toEqual(["0.00", "1.00"]);
    expect(robot.dataset.typing).toBe("true");
    act(() => void vi.advanceTimersByTime(400));
    expect(robot.dataset.typing).toBeUndefined();
  });
});
