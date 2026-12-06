import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../lib/api";
import { fetchMe, type InboundContext } from "../../lib/api";
import { enterDemo, leaveDemo, renderWithProviders } from "../../test/render";
import { ScreeningPage } from "./ScreeningPage";

/**
 * A server that predates "ring through": it keeps only the contact fields it
 * knows and returns contacts without the flag.
 */
function olderServer(initial: InboundContext) {
  let stored = initial;
  const put = vi.spyOn(api, "putInboundContext").mockImplementation(async (next) => {
    stored = {
      ...next,
      vip_contacts: next.vip_contacts.map(({ name, phone_e164, notes }) => ({
        name,
        phone_e164,
        notes: notes ?? null,
      })),
    };
    return structuredClone(stored);
  });
  vi.spyOn(api, "getInboundContext").mockImplementation(async () => structuredClone(stored));
  return { put };
}

beforeEach(() => enterDemo("/screening"));
afterEach(() => {
  vi.restoreAllMocks();
  leaveDemo();
});

describe("Screening on a server without ring through", () => {
  it("does not offer a control the server would silently drop", async () => {
    const { put } = olderServer({
      dnd_enabled: true,
      custom_greeting_note: null,
      vip_contacts: [{ name: "Mom", phone_e164: "+14155550111", notes: "Always put her through." }],
    });
    renderWithProviders(<ScreeningPage me={await fetchMe()} />);

    const list = await screen.findByRole("list", { name: "VIP contacts" });
    expect(within(list).getByText("Mom")).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: /Ring through/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Ring through/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Do Not Disturb is on. Your agent takes a message for everyone who calls.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Add contact" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText(/Ring through/)).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Sam" } });
    fireEvent.change(within(dialog).getByLabelText("Phone number"), {
      target: { value: "4155550123" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add contact" }));

    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    const sent = put.mock.calls[0][0].vip_contacts;
    expect(sent.map((contact) => contact.name)).toEqual(["Mom", "Sam"]);
    expect(sent.every((contact) => !("ring_through" in contact))).toBe(true);
    expect(await within(list).findByText("Sam")).toBeInTheDocument();
  });

  it("keeps the flag out of every later save", async () => {
    const { put } = olderServer({
      dnd_enabled: false,
      custom_greeting_note: null,
      vip_contacts: [
        { name: "Mom", phone_e164: "+14155550111", notes: "Always put her through." },
        { name: "Sam", phone_e164: "+14155550123", notes: null },
      ],
    });
    renderWithProviders(<ScreeningPage me={await fetchMe()} />);

    fireEvent.click(await screen.findByRole("button", { name: "Edit Mom" }));
    let dialog = await screen.findByRole("dialog", { name: "Edit VIP contact" });
    expect(within(dialog).queryByText(/Ring through/)).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Note/), { target: { value: "Call first." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put.mock.calls[0][0].vip_contacts).toEqual([
      { name: "Mom", phone_e164: "+14155550111", notes: "Call first." },
      { name: "Sam", phone_e164: "+14155550123", notes: null },
    ]);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Remove Sam" }));
    dialog = await screen.findByRole("dialog", { name: "Remove Sam from VIP contacts?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove contact" }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(put.mock.calls[1][0].vip_contacts).toEqual([
      { name: "Mom", phone_e164: "+14155550111", notes: "Call first." },
    ]);

    fireEvent.click(screen.getByRole("switch", { name: "Hold my calls" }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(3));
    expect(put.mock.calls[2][0].vip_contacts).toEqual([
      { name: "Mom", phone_e164: "+14155550111", notes: "Call first." },
    ]);
  });

  it("makes no promise of ring through before there are contacts", async () => {
    olderServer({ dnd_enabled: false, custom_greeting_note: null, vip_contacts: [] });
    renderWithProviders(<ScreeningPage me={await fetchMe()} />);

    expect(await screen.findByText("No VIP contacts yet")).toBeInTheDocument();
    expect(screen.queryByText(/ring through/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch", { name: "Hold my calls" }));
    expect(
      await screen.findByText(
        "Do Not Disturb is on. Your agent takes a message for everyone who calls.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add contact" }));
    const dialog = await screen.findByRole("dialog", { name: "Add VIP contact" });
    expect(within(dialog).queryByText(/ring through/i)).not.toBeInTheDocument();
  });
});
