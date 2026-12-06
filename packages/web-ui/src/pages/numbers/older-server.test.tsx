import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../lib/api";
import { fetchMe } from "../../lib/api";
import { enterDemo, leaveDemo, renderWithProviders } from "../../test/render";
import { NumbersPage } from "./NumbersPage";

beforeEach(() => enterDemo("/numbers"));
afterEach(() => {
  vi.restoreAllMocks();
  leaveDemo();
});

async function getNumber(formatted: string) {
  fireEvent.click(screen.getByRole("button", { name: `Get number ${formatted}` }));
  const dialog = await screen.findByRole("dialog", { name: `Add ${formatted} to your line` });
  fireEvent.click(within(dialog).getByRole("button", { name: "Get number" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

function search(areaCode: string, contains: string) {
  fireEvent.change(screen.getByLabelText("Area code"), { target: { value: areaCode } });
  fireEvent.change(screen.getByLabelText(/^Contains/), { target: { value: contains } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

describe("Number search on a server that ignores the pattern", () => {
  beforeEach(() => {
    // The whole area code comes back, whatever pattern was asked for.
    vi.spyOn(api, "searchAvailableNumbers").mockResolvedValue([
      { e164: "+14155550117", locality: "San Francisco", region: "CA" },
      { e164: "+14155550137", locality: "San Francisco", region: "CA" },
      { e164: "+14155550170", locality: "San Francisco", region: "CA" },
    ]);
  });

  it("still shows only the numbers that contain the pattern", async () => {
    renderWithProviders(<NumbersPage me={await fetchMe()} />);
    search("415", "17");

    const list = await screen.findByRole("list", { name: "Available numbers" });
    expect(list).toHaveTextContent("(415) 555-0117");
    expect(list).toHaveTextContent("(415) 555-0170");
    expect(list).not.toHaveTextContent("(415) 555-0137");
    expect(screen.getByText(/numbers available in/)).toHaveTextContent(
      "2 numbers available in 415 containing 17",
    );
  });

  it("claims no more than it checked when nothing on offer matches the pattern", async () => {
    renderWithProviders(<NumbersPage me={await fetchMe()} />);
    search("415", "9999");

    expect(await screen.findByText(/None of the numbers/)).toHaveTextContent(
      "None of the numbers on offer in 415 right now contain 9999. " +
        "Try a shorter pattern or a nearby area code.",
    );
    expect(screen.queryByText(/No numbers in/)).not.toBeInTheDocument();
  });

  it("takes an added number out of the filtered list and keeps the count right", async () => {
    renderWithProviders(<NumbersPage me={await fetchMe()} />);
    search("415", "17");
    await screen.findByRole("list", { name: "Available numbers" });

    await getNumber("(415) 555-0117");
    const list = screen.getByRole("list", { name: "Available numbers" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(list).toHaveTextContent("(415) 555-0170");
    expect(screen.getByText(/available in/)).toHaveTextContent(
      "1 number available in 415 containing 17",
    );
    // The row that held focus is gone; the one after it takes over.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Get number (415) 555-0170" })).toHaveFocus(),
    );

    await getNumber("(415) 555-0170");
    expect(screen.queryByRole("list", { name: "Available numbers" })).not.toBeInTheDocument();
    expect(screen.getByText(/None of the numbers/)).toHaveTextContent(
      "None of the numbers on offer in 415 right now contain 17.",
    );
    await waitFor(() => expect(screen.getByLabelText("Area code")).toHaveFocus());
  });
});
