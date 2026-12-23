import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AttendanceRegister, type RegisterData, type RegisterEntry } from "@/components/organisms/AttendanceRegister";
import type { ActionResult } from "@/lib/action-result";

const row = (childId: string, name: string): RegisterEntry => ({
  childId,
  name,
  initials: "TS",
  photoFileId: null,
  ageYears: 4,
  className: "Masterpiece 1",
  classGroup: "masterpiece",
  hasCareAlert: false,
  signIn: null,
  status: null,
  gender: "male",
  isFirstTimer: false,
  classId: "class-1",
  blockId: "block-1",
});
const register: RegisterData = {
  rows: [row("1", "Testname Sample"), row("2", "Otherone Sample")],
  others: [],
  waiting: 0,
  classes: [{ id: "class-1", name: "Masterpiece 1", group: "masterpiece", blockId: "block-1" }],
  blocks: [{ id: "block-1", name: "Only block" }],
};
const ok: ActionResult = { ok: true, data: undefined };
type Mark = () => Promise<ActionResult>;
const setup = (mark: Mark) =>
  render(
    <AttendanceRegister serviceId="s" isOpen register={register} mark={mark} load={async () => ({ ok: true, data: register })} />,
  );
const presentCard = () => screen.getByRole("group", { name: "Attendance totals" }).firstElementChild!;

describe("AttendanceRegister", () => {
  it("shows a tap straight away and counts it, then says it is saved", async () => {
    let finish: (result: ActionResult) => void = () => undefined;
    setup(vi.fn(() => new Promise<ActionResult>((resolve) => (finish = resolve))));
    await userEvent.click(screen.getByRole("button", { name: "Mark Testname Sample present" }));
    expect(screen.getByText("Saving")).toBeTruthy();
    expect(presentCard().textContent).toContain("Present1");
    await act(async () => finish(ok));
    expect(screen.getByText("Saved")).toBeTruthy();
  });

  it("keeps a failed tap on screen, and sends it again when the connection returns", async () => {
    const mark = vi.fn<Mark>().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(ok);
    setup(mark);
    await userEvent.click(screen.getByRole("button", { name: "Mark Testname Sample present" }));
    expect(await screen.findByText("1 mark is not saved")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Not saved. Try again for Testname Sample" })).toBeTruthy();
    act(() => void window.dispatchEvent(new Event("online")));
    await waitFor(() => expect(screen.queryByText("1 mark is not saved")).toBeNull());
    expect(mark).toHaveBeenCalledTimes(2);
    expect(mark).toHaveBeenLastCalledWith({ serviceId: "s", childId: "1", status: "present" });
  });

  it("hides block totals when there is only one block", () => {
    setup(vi.fn<Mark>());
    expect(screen.getByRole("heading", { name: "By class" })).toBeTruthy();
    expect(screen.queryByText("Only block")).toBeNull();
  });
});
