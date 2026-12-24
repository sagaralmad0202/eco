import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DepartmentMenu from "./DepartmentMenu";

const dept = (slug, name, group) => ({
  slug,
  name,
  children: [
    { slug: `${slug}-a`, name: group, children: [{ slug: `${slug}-a1`, name: `${group} one` }] },
    { slug: `${slug}-b`, name: `${name} more`, children: [{ slug: `${slug}-b1`, name: `${name} two` }] },
  ],
});
const show = () =>
  render(
    <MemoryRouter>
      <ul>
        <DepartmentMenu
          departments={[
            dept("women", "Women", "Indian Wear"),
            dept("men", "Men", "Tailoring"),
            { slug: "gifts", name: "Gifts", children: [] },
          ]}
        />
      </ul>
    </MemoryRouter>,
  );
const item = (name) => screen.getByRole("link", { name }).closest("li");
const later = (ms) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("waits for a mouse that stays, then follows it", () => {
  show();
  fireEvent.mouseEnter(item("Women"));
  later(50);
  fireEvent.mouseLeave(item("Women"));
  later(500);
  expect(screen.queryByText("Indian Wear")).toBeNull();

  fireEvent.mouseEnter(item("Women"));
  later(100);
  screen.getByText("Indian Wear");
  fireEvent.mouseLeave(item("Women"));
  fireEvent.mouseEnter(item("Men"));
  later(100);
  screen.getByText("Tailoring");
  expect(screen.queryByText("Indian Wear")).toBeNull();
});

it("closes on Escape and gives the focus back to the name", () => {
  show();
  act(() => screen.getByRole("link", { name: "Women" }).focus());
  act(() => screen.getByRole("link", { name: "Indian Wear" }).focus());
  fireEvent.keyDown(document.activeElement, { key: "Escape" });
  expect(screen.queryByText("Indian Wear")).toBeNull();
  expect(document.activeElement.textContent).toBe("Women");
});

it("is a plain link when there is nothing below it", () => {
  show();
  act(() => screen.getByRole("link", { name: "Gifts" }).focus());
  expect(screen.getByRole("link", { name: "Gifts" }).getAttribute("aria-expanded")).toBeNull();
  expect(document.querySelector("[data-menu-panel]")).toBeNull();
});

it("shows what is in the category that is pointed at", () => {
  show();
  act(() => screen.getByRole("link", { name: "Women" }).focus());
  screen.getByRole("link", { name: "Indian Wear one" });
  fireEvent.mouseMove(screen.getByRole("link", { name: "Women more" }));
  screen.getByRole("link", { name: "Women two" });
  expect(screen.queryByRole("link", { name: "Indian Wear one" })).toBeNull();
});
