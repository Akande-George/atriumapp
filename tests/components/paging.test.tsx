import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PagedItems } from "@/components/molecules/PagedItems";
import { MovesList } from "@/components/organisms/MovesList";
import { PickupList } from "@/components/organisms/PickupList";
import { ReportTable } from "@/components/organisms/ReportTable";
import { WorkerList } from "@/components/organisms/WorkerList";

const numbers = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
const next = () => userEvent.click(screen.getByRole("button", { name: "Next" }));

describe("lists of more than 20", () => {
  const list = (count: number) => (
    <PagedItems>
      {numbers(count).map((number) => (
        <li key={number}>Record {number}</li>
      ))}
    </PagedItems>
  );

  it("show 20 at a time, and the rest on the next pages", async () => {
    const { rerender } = render(list(45));
    expect(screen.getAllByRole("listitem")).toHaveLength(20);
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
    await next();
    await next();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([41, 42, 43, 44, 45].map((number) => `Record ${number}`));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Next" }).disabled).toBe(true);
    // Records can go while someone is on the last page.
    rerender(list(25));
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  it("have no page buttons when everything fits", () => {
    render(list(20));
    expect(screen.getAllByRole("listitem")).toHaveLength(20);
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("search every page, and start the results at page 1", async () => {
    const items = numbers(30).map((number) => ({
      id: String(number),
      fullName: `Sample Worker ${String(number).padStart(2, "0")}`,
      initials: "SW",
      photoFileId: null,
      roleTitle: "Teacher",
      phone: "+2348000000000",
      status: "active" as const,
      percentage: null, hasAccount: false, hasFilledDetails: false,
    }));
    render(<WorkerList items={items} />);
    await next();
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Search workers"), "Worker 0");
    expect(screen.getAllByText("Sample Worker 01").length).toBeGreaterThan(0);
    expect(screen.getByText("9 workers")).toBeTruthy();
  });

  it("keep every report row for paper", () => {
    render(<ReportTable columns={[{ label: "Name" }]} rows={numbers(30).map((number) => ({ key: String(number), cells: [`Row ${number}`] }))} />);
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(30);
    expect(rows.filter((row) => !row.classList.contains("hidden"))).toHaveLength(20);
    expect(rows[25].classList.contains("print:table-row")).toBe(true);
  });

  it("say how many children Select all takes", async () => {
    const confirm = vi.fn(async () => ({ ok: true as const, data: 25 }));
    const moves = numbers(25).map((number) => ({ childId: String(number), name: `Child ${number}`, ageYears: 5, fromClass: "One", toClass: "Two" }));
    render(<MovesList moves={moves} verb="Move up" confirm={confirm} />);
    await userEvent.click(screen.getByRole("button", { name: "Select all 25" }));
    await userEvent.click(screen.getByRole("button", { name: "Move up 25" }));
    expect(confirm).toHaveBeenCalledWith({ childIds: moves.map((move) => move.childId) });
  });

  it("let a leader choose every child still waiting, on all pages, and follow the search", () => {
    const items = Array.from({ length: 25 }, (_, index) => ({
      checkInId: String(index),
      familyId: String(index),
      name: `Child ${index}`,
      initials: "C",
      photoFileId: null,
      className: "One",
      classGroup: "toddlers" as never,
      signedInAt: "09:00",
      requestedAt: null,
      needsCode: true,
      signedInBy: null,
      hasWarning: false,
      collectors: [],
    }));
    const props = { items, countryCode: "+234", viewWarning: vi.fn(), release: vi.fn() };
    const { rerender } = render(<PickupList {...props} />);
    // A worker waits for the family, so there is nothing to choose.
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    rerender(<PickupList {...props} signOutGoneHome={vi.fn()} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all 25" }));
    expect(screen.getByText("25 chosen")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all 25" }));
    expect(screen.queryByText("25 chosen")).toBeNull();
    fireEvent.change(screen.getByLabelText("Search children who are signed in"), { target: { value: "Child 2" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all 6" }));
    expect(screen.getByText("6 chosen")).toBeTruthy();
  });

  it("go back to page 1 of pickup when another family arrives", async () => {
    const child = (number: number, requestedAt: string | null = null) => ({
      checkInId: String(number),
      familyId: String(number),
      name: `Child ${number}`,
      initials: "C",
      photoFileId: null,
      className: "One",
      classGroup: "toddlers" as never,
      signedInAt: "09:00",
      requestedAt,
      needsCode: true,
      signedInBy: null,
      hasWarning: false,
      collectors: [],
    });
    const show = (items: ReturnType<typeof child>[]) => (
      <PickupList items={items} countryCode="+234" viewWarning={vi.fn()} release={vi.fn()} />
    );
    const { rerender } = render(show(numbers(25).map((number) => child(number))));
    await next();
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();
    rerender(show([child(25, "11:00"), ...numbers(24).map((number) => child(number))]));
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    expect(screen.getByText("Family is here, 11:00")).toBeTruthy();
  });
});
