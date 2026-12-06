import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../lib/api";
import { CALL_LIST_LIMIT } from "../../lib/queries";
import { hrefFor } from "../../lib/router";
import { enterDemo, leaveDemo, renderApp, renderWithProviders } from "../../test/render";
import { resetCallListView } from "./CallList";
import { CallsPage } from "./CallsPage";

const DELTA = /\(800\) 555-0142/;
const PHARMACY = /\(415\) 555-0173/;
const XFINITY = /\(800\) 555-0188/;
const COURIER = /\(650\) 555-0128/;
const DMV = /\(800\) 555-0133/;
const SPAM = /\(888\) 555-0142/;

beforeEach(() => {
  // Mid-afternoon, so the calls seeded "a few hours ago" still belong to today.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 4, 15, 0, 0));
  resetCallListView();
  enterDemo("/calls");
});

afterEach(() => {
  leaveDemo();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function findList(): Promise<HTMLElement> {
  const list = await screen.findByRole("navigation", { name: "Calls" });
  await within(list).findByRole("link", { name: DELTA });
  return list;
}

function rowCount(list: HTMLElement): number {
  return within(list).getAllByRole("link").length;
}

async function chooseStatus(label: string): Promise<void> {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Status" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: label }));
}

describe("Calls list", () => {
  it("puts live calls first, flags the one waiting for an answer, then groups by day", async () => {
    renderApp();
    const list = await findList();

    const live = within(list).getByRole("region", { name: "Live now" });
    const delta = within(live).getByRole("link", { name: DELTA });
    expect(await within(delta).findByText("Needs your answer")).toBeInTheDocument();
    expect(within(delta).getByText(/^Live/)).toBeInTheDocument();
    // The row says what is happening; the status word is the pill's alone.
    const pharmacy = within(live).getByRole("link", { name: PHARMACY });
    expect(within(pharmacy).getByText("Waiting for someone to pick up")).toBeInTheDocument();
    expect(within(pharmacy).getAllByText("Dialing")).toHaveLength(1);

    // The waiting call sits above the newer call that is still dialing.
    const liveRows = within(live).getAllByRole("link");
    expect(liveRows[0]).toBe(delta);

    const today = within(list).getByRole("region", { name: "Today" });
    expect(within(today).getByRole("link", { name: XFINITY })).toHaveTextContent(
      "Lowered your Bay Fiber internet bill",
    );
    expect(within(today).getByRole("link", { name: /Mom/ })).toHaveTextContent("Screened call");

    const yesterday = within(list).getByRole("region", { name: "Yesterday" });
    const dentist = within(yesterday).getByRole("link", { name: /Dr\. Patel's office/ });
    expect(dentist).toHaveTextContent("1m 50s");
    expect(dentist).toHaveTextContent("My voice");

    expect(within(list).getByRole("link", { name: DMV })).toHaveTextContent("Failed");
    expect(rowCount(list)).toBe(10);
  });

  it("narrows the list by direction", async () => {
    renderApp();
    const list = await findList();

    fireEvent.click(screen.getByRole("radio", { name: "Inbound" }));
    expect(rowCount(list)).toBe(3);
    expect(within(list).getByRole("link", { name: /Mom/ })).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: COURIER })).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: SPAM })).toBeInTheDocument();
    expect(within(list).queryByRole("region", { name: "Live now" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Outbound" }));
    expect(rowCount(list)).toBe(6);
    expect(within(list).queryByRole("link", { name: /Mom/ })).not.toBeInTheDocument();
    // Browser calls are neither inbound nor outbound: they only show under All.
    expect(within(list).queryByRole("link", { name: /Voice self-test/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "All" }));
    expect(within(list).getByRole("link", { name: /Voice self-test/ })).toBeInTheDocument();
  });

  it("narrows the list by status", async () => {
    renderApp();
    const list = await findList();

    await chooseStatus("Failed");
    await waitFor(() => expect(rowCount(list)).toBe(1));
    expect(within(list).getByRole("link", { name: DMV })).toBeInTheDocument();

    await chooseStatus("Live");
    await waitFor(() => expect(rowCount(list)).toBe(2));
    expect(within(list).getByRole("link", { name: DELTA })).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: PHARMACY })).toBeInTheDocument();

    await chooseStatus("Completed");
    await waitFor(() => expect(rowCount(list)).toBe(7));
    expect(within(list).queryByRole("link", { name: DELTA })).not.toBeInTheDocument();
  });

  it("searches summaries, names and numbers typed in any format", async () => {
    renderApp();
    const list = await findList();
    const search = screen.getByRole("searchbox", { name: "Search calls" });

    fireEvent.change(search, { target: { value: "warranty" } });
    expect(rowCount(list)).toBe(1);
    expect(within(list).getByRole("link", { name: SPAM })).toBeInTheDocument();

    fireEvent.change(search, { target: { value: "800-555 0188" } });
    expect(rowCount(list)).toBe(1);
    expect(within(list).getByRole("link", { name: XFINITY })).toBeInTheDocument();

    fireEvent.change(search, { target: { value: "patel" } });
    expect(rowCount(list)).toBe(1);
    expect(within(list).getByRole("link", { name: /Dr\. Patel's office/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(rowCount(list)).toBe(10);
  });

  it("says when nothing matches and clears the filters", async () => {
    renderApp();
    const list = await findList();
    const search = screen.getByRole("searchbox", { name: "Search calls" });

    fireEvent.click(screen.getByRole("radio", { name: "Inbound" }));
    fireEvent.change(search, { target: { value: "bay fiber" } });
    expect(within(list).getByText("No calls match your search.")).toBeInTheDocument();
    expect(within(list).queryAllByRole("link")).toHaveLength(0);

    fireEvent.click(within(list).getByRole("button", { name: "Clear filters" }));
    expect(rowCount(list)).toBe(10);
    expect(search).toHaveValue("");
    expect(screen.getByRole("radio", { name: "All" })).toBeChecked();
    // The button left with the empty result; focus lands on the search field, not the page.
    expect(search).toHaveFocus();
  });

  it("names the way out after what is set: a search alone is cleared, not filters", async () => {
    renderApp();
    const list = await findList();
    const search = screen.getByRole("searchbox", { name: "Search calls" });

    fireEvent.change(search, { target: { value: "no such call" } });
    expect(within(list).getByText("No calls match your search.")).toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();

    fireEvent.click(within(list).getByRole("button", { name: "Clear search" }));
    expect(rowCount(list)).toBe(10);
    expect(search).toHaveFocus();
  });

  it("says a full list is only the latest calls, and claims nothing about older ones", async () => {
    const template = (await api.listCalls(1))[0];
    const full = Array.from({ length: CALL_LIST_LIMIT }, (_, index) => ({
      ...template,
      id: `call_filler_${index}`,
      status: "completed" as const,
      summary: `Filler call ${index}`,
    }));
    vi.spyOn(api, "listCalls").mockResolvedValue(full);
    const me = await api.fetchMe();
    renderWithProviders(<CallsPage me={me} selection={{ kind: "auto" }} />);

    const list = await screen.findByRole("navigation", { name: "Calls" });
    expect(await within(list).findByText("Showing your latest 100 calls.")).toBeInTheDocument();
    expect(rowCount(list)).toBe(CALL_LIST_LIMIT);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search calls" }), {
      target: { value: "dentist from last spring" },
    });
    expect(within(list).getByText("No match in your latest 100 calls.")).toBeInTheDocument();
    expect(within(list).queryByText(/No calls match/)).not.toBeInTheDocument();
  });

  it("does not mention a limit while every call fits in the list", async () => {
    renderApp();
    const list = await findList();
    expect(within(list).queryByText(/Showing your latest/)).not.toBeInTheDocument();
  });

  it("opens a call from its row and marks the row as current", async () => {
    renderApp();
    const list = await findList();
    const row = within(list).getByRole("link", { name: XFINITY });
    expect(row).not.toHaveAttribute("aria-current");

    fireEvent.click(row);
    expect(window.location.hash).toBe(hrefFor("/calls/call_xfinity_bill"));

    const opened = await findList();
    expect(within(opened).getByRole("link", { name: XFINITY })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(opened).getByRole("link", { name: DELTA })).not.toHaveAttribute("aria-current");
  });

  it("keeps the filters when a call is opened", async () => {
    renderApp();
    await findList();
    fireEvent.click(screen.getByRole("radio", { name: "Inbound" }));
    fireEvent.click(screen.getByRole("link", { name: /Mom/ }));
    expect(window.location.hash).toBe(hrefFor("/calls/call_inbound_mom"));

    const list = await screen.findByRole("navigation", { name: "Calls" });
    await within(list).findByRole("link", { name: /Mom/ });
    expect(screen.getByRole("radio", { name: "Inbound" })).toBeChecked();
    expect(rowCount(list)).toBe(3);
  });

  it("opens the call that is waiting for an answer when the address names none", async () => {
    renderApp();
    const list = await findList();

    await waitFor(() =>
      expect(within(list).getByRole("link", { name: DELTA })).toHaveAttribute(
        "aria-current",
        "page",
      ),
    );
    expect(within(list).getAllByRole("link", { current: "page" })).toHaveLength(1);
    expect(window.location.hash).toBe(hrefFor("/calls"));
  });

  it("leads to the composer from the button beside the search field", async () => {
    renderApp();
    await findList();
    fireEvent.click(screen.getByRole("link", { name: "New call" }));
    expect(window.location.hash).toBe(hrefFor("/calls/new"));
    expect(await screen.findByRole("form", { name: "New call" })).toBeInTheDocument();
  });

  it("leaves the page name to the top bar: one h1, no title repeated in the sheet", async () => {
    renderApp();
    const list = await findList();

    const pageHeadings = screen.getAllByRole("heading", { level: 1 });
    expect(pageHeadings).toHaveLength(1);
    expect(pageHeadings[0]).toHaveTextContent("Calls");
    expect(list).not.toContainElement(pageHeadings[0]);
    expect(screen.queryByRole("heading", { level: 2, name: "Calls" })).not.toBeInTheDocument();

    // A call names itself in the pane, one level under the page heading.
    fireEvent.click(within(list).getByRole("link", { name: XFINITY }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "(800) 555-0188" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);

    // The composer has no heading of its own.
    fireEvent.click(screen.getByRole("link", { name: "New call" }));
    const composer = await screen.findByRole("form", { name: "New call" });
    expect(within(composer).queryByRole("heading")).not.toBeInTheDocument();
    expect(within(composer).getByText(/Tell your agent who to call/)).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("invites the first call when there are none", async () => {
    vi.spyOn(api, "listCalls").mockResolvedValue([]);
    const me = await api.fetchMe();
    renderWithProviders(<CallsPage me={me} selection={{ kind: "auto" }} />);

    const list = await screen.findByRole("navigation", { name: "Calls" });
    expect(await within(list).findByText("No calls yet")).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: "Place a call" })).toHaveAttribute(
      "href",
      hrefFor("/calls/new"),
    );
    // Nothing to search or filter yet.
    expect(screen.queryByRole("searchbox", { name: "Search calls" })).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Hand your first call to your agent" }),
    ).toBeInTheDocument();
  });

  it("offers a retry when the calls cannot be loaded", async () => {
    const listCalls = vi.spyOn(api, "listCalls").mockRejectedValue(new Error("offline"));
    const me = await api.fetchMe();
    renderWithProviders(<CallsPage me={me} selection={{ kind: "auto" }} />);

    const list = await screen.findByRole("navigation", { name: "Calls" });
    expect(
      await within(list).findByText(/Your calls could not be loaded/),
    ).toBeInTheDocument();

    listCalls.mockRestore();
    fireEvent.click(within(list).getByRole("button", { name: "Retry" }));
    expect(await within(list).findByRole("link", { name: DELTA })).toBeInTheDocument();
  });
});
