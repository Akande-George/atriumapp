import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { AgeBadge } from "@/components/atoms/AgeBadge";
import { AttendanceToggle } from "@/components/molecules/AttendanceToggle";
import { ChildRow } from "@/components/molecules/ChildRow";
import { PinInput } from "@/components/molecules/PinInput";

function PinHarness() {
  const [value, setValue] = useState("");
  return <PinInput label="Family PIN" value={value} onValueChange={setValue} />;
}

const toggleProps = {
  personName: "Testname Sample",
  onMarkPresent: vi.fn(),
  onUndo: vi.fn(),
  onRetry: vi.fn(),
};

describe("PinInput", () => {
  it("keeps digits only, stops at four and hides them", async () => {
    render(<PinHarness />);
    const input = screen.getByLabelText<HTMLInputElement>("Family PIN");
    await userEvent.type(input, "1a2b345");
    expect(input.value).toBe("1234");
    expect(input.type).toBe("password");
  });
});

describe("AttendanceToggle", () => {
  it("marks present with one tap", async () => {
    render(<AttendanceToggle {...toggleProps} present={false} saveState="idle" />);
    await userEvent.click(screen.getByRole("button", { name: "Mark Testname Sample present" }));
    expect(toggleProps.onMarkPresent).toHaveBeenCalledTimes(1);
  });

  it("offers undo once present", async () => {
    render(<AttendanceToggle {...toggleProps} present saveState="saved" />);
    await userEvent.click(screen.getByRole("button", { name: /Undo/ }));
    expect(toggleProps.onUndo).toHaveBeenCalledTimes(1);
  });

  it("shows a failed save and retries it", async () => {
    render(<AttendanceToggle {...toggleProps} present saveState="failed" />);
    await userEvent.click(screen.getByRole("button", { name: /Not saved/ }));
    expect(toggleProps.onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("ChildRow", () => {
  it("shows the class name and announces a care alert", () => {
    render(
      <ChildRow name="Testname Sample" initials="TS" ageYears={2} className="Sparkling Stars 2" classGroup="sparkling-stars" hasCareAlert />,
    );
    expect(screen.getByText("Sparkling Stars 2")).toBeTruthy();
    expect(screen.getByText("Has allergies or care notes")).toBeTruthy();
  });
});

describe("AgeBadge", () => {
  it.each([
    [0, "Under 1"],
    [1, "1 yr"],
    [7, "7 yrs"],
  ])("shows %i as %s", (years, label) => {
    render(<AgeBadge years={years} />);
    expect(screen.getByText(label)).toBeTruthy();
  });
});
