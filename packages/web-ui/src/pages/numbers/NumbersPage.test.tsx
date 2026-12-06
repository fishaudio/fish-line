import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  fetchMe,
  listNumbers,
  purchaseNumber,
  releaseNumber,
  searchAvailableNumbers,
} from "../../lib/api";
import { formatPhone } from "../../lib/format";
import { enterDemo, leaveDemo, renderWithProviders } from "../../test/render";
import { NumbersPage } from "./NumbersPage";

beforeEach(() => enterDemo("/numbers"));
afterEach(() => leaveDemo());

async function renderNumbers() {
  const me = await fetchMe();
  return renderWithProviders(<NumbersPage me={me} />);
}

function search(areaCode: string, contains = "") {
  fireEvent.change(screen.getByLabelText("Area code"), { target: { value: areaCode } });
  fireEvent.change(screen.getByLabelText(/Contains/), { target: { value: contains } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

async function openRelease(formatted: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: `Actions for ${formatted}` }), {
    key: "Enter",
  });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Release number" }));
  // The number sits in its own element inside the title, and jsdom reads a
  // space between that element and the question mark.
  const title = `Release ${formatted}`;
  return screen.findByRole("dialog", {
    name: (name) => name.startsWith(title) && name.slice(title.length).trim() === "?",
  });
}

describe("Numbers: your numbers", () => {
  it("lists both numbers with their labels", async () => {
    await renderNumbers();
    const list = await screen.findByRole("list", { name: "Your numbers" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);

    expect(rows[0]).toHaveTextContent("(415) 555-0101");
    expect(rows[0]).toHaveTextContent("Main line");
    expect(rows[0]).toHaveTextContent("Area 415");
    expect(rows[0]).toHaveTextContent("Default caller ID");
    expect(rows[1]).toHaveTextContent("(212) 555-0147");
    expect(rows[1]).toHaveTextContent("NYC clients");
    expect(rows[1]).not.toHaveTextContent("Default caller ID");
    expect(within(list).getAllByText("Active")).toHaveLength(2);
    expect(within(rows[0]).getByRole("button", { name: "Copy +14155550101" })).toBeInTheDocument();
  });

  it("shows what to do when there are no numbers", async () => {
    for (const number of await listNumbers()) await releaseNumber(number.id);
    await renderNumbers();
    expect(await screen.findByText("No numbers yet")).toBeInTheDocument();
    expect(
      screen.getByText("Search below to give your line a US phone number."),
    ).toBeInTheDocument();
  });

  it("keeps release locked until the last four digits are typed, then removes the number", async () => {
    await renderNumbers();
    await screen.findByRole("list", { name: "Your numbers" });
    const dialog = await openRelease("(415) 555-0101");

    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(dialog).toHaveTextContent("A released number cannot be recovered.");
    const confirm = within(dialog).getByRole("button", { name: "Release number" });
    const digits = within(dialog).getByLabelText("Type 0101 to confirm");
    expect(confirm).toBeDisabled();

    fireEvent.change(digits, { target: { value: "0147" } });
    expect(confirm).toBeDisabled();
    fireEvent.change(digits, { target: { value: "0101" } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect((await listNumbers()).map((number) => number.e164)).toEqual(["+12125550147"]);
    const list = screen.getByRole("list", { name: "Your numbers" });
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(1));
    expect(within(list).queryByText("(415) 555-0101")).not.toBeInTheDocument();
    expect(await screen.findByText("Released (415) 555-0101")).toBeInTheDocument();
    // The released row held focus; the row that followed it takes over.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Actions for (212) 555-0147" })).toHaveFocus(),
    );
  });

  it("moves focus on to the search when the released number was the last row", async () => {
    await renderNumbers();
    await screen.findByRole("list", { name: "Your numbers" });
    const dialog = await openRelease("(212) 555-0147");

    fireEvent.change(within(dialog).getByLabelText("Type 0147 to confirm"), {
      target: { value: "0147" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Release number" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByLabelText("Area code")).toHaveFocus());
    expect(screen.getByRole("button", { name: "Actions for (415) 555-0101" })).toBeInTheDocument();
  });

  it("keeps the number when the release is cancelled", async () => {
    await renderNumbers();
    await screen.findByRole("list", { name: "Your numbers" });
    const dialog = await openRelease("(212) 555-0147");

    fireEvent.change(within(dialog).getByLabelText("Type 0147 to confirm"), {
      target: { value: "0147" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await listNumbers()).toHaveLength(2);
    const list = screen.getByRole("list", { name: "Your numbers" });
    expect(within(list).getByText("(212) 555-0147")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Actions for (212) 555-0147" })).toHaveFocus(),
    );

    // Opening it again starts from an empty confirmation.
    const again = await openRelease("(212) 555-0147");
    expect(within(again).getByLabelText("Type 0147 to confirm")).toHaveValue("");
    expect(within(again).getByRole("button", { name: "Release number" })).toBeDisabled();
  });
});

describe("Numbers: get a number", () => {
  it("rejects an area code that is not three digits without searching", async () => {
    await renderNumbers();
    search("41");

    expect(await screen.findByText("Area codes have three digits.")).toBeInTheDocument();
    expect(screen.getByLabelText("Area code")).toBeInvalid();
    expect(screen.getByText(/Pick an area code/)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Available numbers" })).not.toBeInTheDocument();
  });

  it("lists available numbers with their place", async () => {
    const expected = await searchAvailableNumbers("415");
    await renderNumbers();
    search("415");

    const results = await screen.findByRole("list", { name: "Available numbers" });
    const rows = within(results).getAllByRole("listitem");
    expect(rows).toHaveLength(expected.length);
    expected.forEach((number, index) => {
      expect(rows[index]).toHaveTextContent(formatPhone(number.e164));
      expect(rows[index]).toHaveTextContent("San Francisco, CA");
    });
    expect(screen.getByText(/numbers available in/)).toHaveTextContent(
      `${expected.length} numbers available in 415`,
    );
  });

  it("searches straight from a quick pick", async () => {
    await renderNumbers();
    fireEvent.click(screen.getByRole("button", { name: "212 New York" }));

    const results = await screen.findByRole("list", { name: "Available numbers" });
    expect(screen.getByLabelText("Area code")).toHaveValue("212");
    for (const row of within(results).getAllByRole("listitem")) {
      expect(row).toHaveTextContent(/^\(212\) 555-01\d\d/);
      expect(row).toHaveTextContent("New York, NY");
    }
  });

  it("narrows the results with the Contains pattern", async () => {
    const [first] = await searchAvailableNumbers("415");
    const pattern = first.e164.slice(-4);
    await renderNumbers();
    search("415");
    const all = await screen.findByRole("list", { name: "Available numbers" });
    expect(within(all).getAllByRole("listitem").length).toBeGreaterThan(1);

    search("415", pattern);
    await waitFor(() =>
      expect(
        within(screen.getByRole("list", { name: "Available numbers" })).getAllByRole("listitem"),
      ).toHaveLength(1),
    );
    expect(screen.getByRole("list", { name: "Available numbers" })).toHaveTextContent(
      formatPhone(first.e164),
    );
    expect(screen.getByText(/available in/)).toHaveTextContent(
      `1 number available in 415 containing ${pattern}`,
    );
  });

  it("says so when nothing matches", async () => {
    await renderNumbers();
    search("415", "9999999");
    expect(await screen.findByText(/No numbers in/)).toHaveTextContent(
      "No numbers in 415 contain 9999999. Try a shorter pattern or a nearby area code.",
    );
  });

  it("adds a number with a label to your numbers and drops it from the results", async () => {
    const [first] = await searchAvailableNumbers("415");
    const formatted = formatPhone(first.e164);
    await renderNumbers();
    search("415");
    const results = await screen.findByRole("list", { name: "Available numbers" });
    const before = within(results).getAllByRole("listitem").length;

    fireEvent.click(within(results).getByRole("button", { name: `Get number ${formatted}` }));
    const dialog = await screen.findByRole("dialog", { name: `Add ${formatted} to your line` });
    fireEvent.change(within(dialog).getByLabelText(/Label/), { target: { value: "Side project" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Get number" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const owned = screen.getByRole("list", { name: "Your numbers" });
    expect(await within(owned).findByText("Side project")).toBeInTheDocument();
    expect(within(owned).getByText(formatted)).toBeInTheDocument();
    expect(within(owned).getAllByRole("listitem")).toHaveLength(3);

    const after = screen.getByRole("list", { name: "Available numbers" });
    expect(within(after).queryByText(formatted)).not.toBeInTheDocument();
    expect(within(after).getAllByRole("listitem")).toHaveLength(before - 1);

    const saved = (await listNumbers()).find((number) => number.e164 === first.e164);
    expect(saved?.label).toBe("Side project");
    expect(await screen.findByText(`Added ${formatted} to your line`)).toBeInTheDocument();
  });

  it("returns focus to the result on cancel, and to its neighbour once it is added", async () => {
    const [first, second] = await searchAvailableNumbers("415");
    await renderNumbers();
    search("415");
    const results = await screen.findByRole("list", { name: "Available numbers" });
    const opener = within(results).getByRole("button", {
      name: `Get number ${formatPhone(first.e164)}`,
    });

    fireEvent.click(opener);
    let dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(opener).toHaveFocus());

    fireEvent.click(opener);
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Get number" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: `Get number ${formatPhone(second.e164)}` }),
      ).toHaveFocus(),
    );
  });

  it("shows the reason inside the dialog when a number cannot be added", async () => {
    const [first] = await searchAvailableNumbers("415");
    const formatted = formatPhone(first.e164);
    await renderNumbers();
    search("415");
    const results = await screen.findByRole("list", { name: "Available numbers" });

    // Someone else takes the number between the search and the click.
    await purchaseNumber(first.e164);
    fireEvent.click(within(results).getByRole("button", { name: `Get number ${formatted}` }));
    const dialog = await screen.findByRole("dialog", { name: `Add ${formatted} to your line` });
    fireEvent.click(within(dialog).getByRole("button", { name: "Get number" }));

    expect(
      await within(dialog).findByText("That number is already on your account."),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Get number" })).toBeEnabled();
  });
});
