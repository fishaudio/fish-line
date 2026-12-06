import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { fetchMe, getInboundContext, localLogin, logout, putInboundContext } from "../../lib/api";
import { enterDemo, leaveDemo, renderWithProviders } from "../../test/render";
import { PHONE_FORMAT_HINT } from "./phone";
import { ScreeningPage } from "./ScreeningPage";

beforeEach(() => enterDemo("/screening"));
afterEach(() => leaveDemo());

async function renderScreening() {
  const me = await fetchMe();
  return renderWithProviders(<ScreeningPage me={me} />);
}

function type(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } });
}

async function vipNames(): Promise<string[]> {
  return (await getInboundContext()).vip_contacts.map((contact) => contact.name);
}

async function removeContact(name: string) {
  fireEvent.click(await screen.findByRole("button", { name: `Remove ${name}` }));
  const dialog = await screen.findByRole("dialog", { name: `Remove ${name} from VIP contacts?` });
  fireEvent.click(within(dialog).getByRole("button", { name: "Remove contact" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

describe("Screening: Do Not Disturb", () => {
  it("turns on, stays on, and explains what changes", async () => {
    await renderScreening();
    const dnd = await screen.findByRole("switch", { name: "Hold my calls" });
    expect(dnd).not.toBeChecked();
    expect(screen.getByText(/screens unknown callers/)).toBeInTheDocument();

    fireEvent.click(dnd);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Do Not Disturb is on. Your agent takes a message for everyone except contacts set to ring through.",
    );
    await waitFor(() => expect(dnd).toBeChecked());
    await waitFor(async () => expect((await getInboundContext()).dnd_enabled).toBe(true));
    expect(screen.queryByText(/screens unknown callers/)).not.toBeInTheDocument();

    fireEvent.click(dnd);
    await waitFor(async () => expect((await getInboundContext()).dnd_enabled).toBe(false));
    expect(await screen.findByText(/screens unknown callers/)).toBeInTheDocument();
  });

  it("takes the change back and says why when it cannot be saved", async () => {
    await renderScreening();
    const dnd = await screen.findByRole("switch", { name: "Hold my calls" });
    // The session ends in another tab; the next save is refused.
    await logout();

    fireEvent.click(dnd);

    expect(await screen.findByText("Sign in to continue.")).toBeInTheDocument();
    await waitFor(() => expect(dnd).not.toBeChecked());
    expect(screen.getByText(/screens unknown callers/)).toBeInTheDocument();
  });
});

describe("Screening: transfer number", () => {
  it("validates the number and saves it", async () => {
    await renderScreening();
    const field = await screen.findByLabelText("Your mobile");
    const save = screen.getByRole("button", { name: "Save" });
    expect(field).toHaveValue("+1 (415) 555-0199");
    expect(save).toBeDisabled();

    type(field, "555-01");
    fireEvent.blur(field);
    expect(await screen.findByText(PHONE_FORMAT_HINT)).toBeInTheDocument();
    expect(field).toBeInvalid();
    expect(save).toBeDisabled();

    type(field, "(415) 555-0142");
    expect(screen.queryByText(PHONE_FORMAT_HINT)).not.toBeInTheDocument();
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(async () =>
      expect((await fetchMe()).user.personal_phone_e164).toBe("+14155550142"),
    );
    await waitFor(() => expect(field).toHaveValue("+1 (415) 555-0142"));
    expect(save).toBeDisabled();
    expect(await screen.findByText("Transfer number saved")).toBeInTheDocument();
  });

  it("refuses a number with a digit missing and leaves it as typed", async () => {
    await renderScreening();
    const field = await screen.findByLabelText("Your mobile");

    type(field, "415 555 019");
    fireEvent.blur(field);

    expect(await screen.findByText(PHONE_FORMAT_HINT)).toBeInTheDocument();
    expect(field).toBeInvalid();
    expect(field).toHaveValue("415 555 019");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.submit(field);
    expect(field).toHaveValue("415 555 019");
    expect((await fetchMe()).user.personal_phone_e164).toBe("+14155550199");
  });

  it("can be cleared, with a warning that transfers stop", async () => {
    await renderScreening();
    const field = await screen.findByLabelText("Your mobile");

    type(field, "");
    expect(screen.getByText(/Transfers are off without a mobile number/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(async () => expect((await fetchMe()).user.personal_phone_e164).toBeNull());
    expect(await screen.findByText("Transfer number removed")).toBeInTheDocument();
    expect(field).toHaveValue("");
  });
});

describe("Screening: greeting note", () => {
  it("saves the note and keeps the counter current", async () => {
    await renderScreening();
    const note = await screen.findByRole("textbox", { name: "Greeting note" });
    const save = screen.getByRole("button", { name: "Save note" });
    expect(note).toHaveValue("In meetings most afternoons. Take a message and text me a summary.");
    expect(screen.getByText("66 / 500")).toBeInTheDocument();
    expect(save).toBeDisabled();

    type(note, "On a flight until 6 PM.");
    expect(screen.getByText("23 / 500")).toBeInTheDocument();
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(async () =>
      expect((await getInboundContext()).custom_greeting_note).toBe("On a flight until 6 PM."),
    );
    await waitFor(() => expect(save).toBeDisabled());
    expect(note).toHaveValue("On a flight until 6 PM.");
    expect(await screen.findByText("Greeting note saved")).toBeInTheDocument();
    // Saving the note leaves the rest of the screening settings alone.
    expect(await vipNames()).toHaveLength(4);
  });
});

describe("Screening: VIP contacts", () => {
  it("lists every contact with its number, note and ring-through setting", async () => {
    await renderScreening();
    const list = await screen.findByRole("list", { name: "VIP contacts" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent("Mom");
    expect(rows[0]).toHaveTextContent("(415) 555-0111");
    expect(rows[0]).toHaveTextContent("Always put her through.");
    expect(screen.getByRole("switch", { name: "Ring through for Mom" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "Ring through for Dr. Patel's office" })).not.toBeChecked();
  });

  it("saves a ring-through change straight away", async () => {
    await renderScreening();
    const ring = await screen.findByRole("switch", { name: "Ring through for Dr. Patel's office" });

    fireEvent.click(ring);

    await waitFor(() => expect(ring).toBeChecked());
    await waitFor(async () => {
      const contacts = (await getInboundContext()).vip_contacts;
      expect(contacts.find((contact) => contact.name === "Dr. Patel's office")?.ring_through).toBe(
        true,
      );
      expect(contacts).toHaveLength(4);
    });
  });

  it("checks the name, the number and duplicates before adding a contact", async () => {
    await renderScreening();
    fireEvent.click(await screen.findByRole("button", { name: "Add contact" }));
    const dialog = await screen.findByRole("dialog", { name: "Add VIP contact" });
    const name = within(dialog).getByLabelText("Name");
    const phone = within(dialog).getByLabelText("Phone number");
    const submit = within(dialog).getByRole("button", { name: "Add contact" });
    expect(within(dialog).getByRole("switch", { name: "Ring through" })).toBeChecked();

    fireEvent.click(submit);
    expect(await within(dialog).findByText("Enter a name.")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter a phone number.")).toBeInTheDocument();

    type(name, "Sam Rivera");
    type(phone, "555-01");
    fireEvent.click(submit);
    expect(await within(dialog).findByText(PHONE_FORMAT_HINT)).toBeInTheDocument();
    expect(within(dialog).queryByText("Enter a name.")).not.toBeInTheDocument();

    type(phone, "415-555-0111");
    fireEvent.click(submit);
    expect(
      await within(dialog).findByText("This number is already a VIP contact."),
    ).toBeInTheDocument();
    expect(await vipNames()).toHaveLength(4);

    type(phone, "415 555 0188");
    type(within(dialog).getByLabelText(/Note/), "Accountant. Tax questions only.");
    fireEvent.click(submit);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const list = screen.getByRole("list", { name: "VIP contacts" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(5);
    expect(rows[4]).toHaveTextContent("Sam Rivera");
    expect(rows[4]).toHaveTextContent("(415) 555-0188");
    expect(rows[4]).toHaveTextContent("Accountant. Tax questions only.");
    expect(screen.getByRole("switch", { name: "Ring through for Sam Rivera" })).toBeChecked();
    expect((await getInboundContext()).vip_contacts[4]).toEqual({
      name: "Sam Rivera",
      phone_e164: "+14155550188",
      notes: "Accountant. Tax questions only.",
      ring_through: true,
    });
    expect(await screen.findByText("Added Sam Rivera to VIP contacts")).toBeInTheDocument();
  });

  it("refuses a contact number with a digit missing and leaves it as typed", async () => {
    await renderScreening();
    fireEvent.click(await screen.findByRole("button", { name: "Add contact" }));
    const dialog = await screen.findByRole("dialog", { name: "Add VIP contact" });
    const phone = within(dialog).getByLabelText("Phone number");

    type(within(dialog).getByLabelText("Name"), "Sam Rivera");
    type(phone, "415 555 019");
    fireEvent.click(within(dialog).getByRole("button", { name: "Add contact" }));

    expect(await within(dialog).findByText(PHONE_FORMAT_HINT)).toBeInTheDocument();
    expect(phone).toBeInvalid();
    expect(phone).toHaveValue("415 555 019");
    expect(await vipNames()).toHaveLength(4);
  });

  it("edits a contact's note", async () => {
    await renderScreening();
    fireEvent.click(await screen.findByRole("button", { name: "Edit Mom" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit VIP contact" });
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Mom");
    expect(within(dialog).getByLabelText("Phone number")).toHaveValue("(415) 555-0111");
    const note = within(dialog).getByLabelText(/Note/);
    expect(note).toHaveValue("Always put her through.");

    type(note, "Put her through unless I am asleep.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const list = screen.getByRole("list", { name: "VIP contacts" });
    expect(within(list).getByText("Put her through unless I am asleep.")).toBeInTheDocument();
    const contacts = (await getInboundContext()).vip_contacts;
    expect(contacts).toHaveLength(4);
    expect(contacts[0]).toEqual({
      name: "Mom",
      phone_e164: "+14155550111",
      notes: "Put her through unless I am asleep.",
      ring_through: true,
    });
  });

  it("asks before removing a contact", async () => {
    await renderScreening();
    fireEvent.click(await screen.findByRole("button", { name: "Remove Mom" }));
    let dialog = await screen.findByRole("dialog", { name: "Remove Mom from VIP contacts?" });
    expect(dialog).toHaveTextContent("(415) 555-0111");

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await vipNames()).toContain("Mom");

    fireEvent.click(screen.getByRole("button", { name: "Remove Mom" }));
    dialog = await screen.findByRole("dialog", { name: "Remove Mom from VIP contacts?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove contact" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await vipNames()).toEqual(["Dr. Patel's office", "Jordan (landlord)", "Maya Chen"]);
    const list = screen.getByRole("list", { name: "VIP contacts" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(within(list).queryByText("Mom")).not.toBeInTheDocument();
  });

  it("offers to add the first contact when there are none", async () => {
    await putInboundContext({ ...(await getInboundContext()), vip_contacts: [] });
    await renderScreening();
    expect(await screen.findByText("No VIP contacts yet")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByRole("dialog", { name: "Add VIP contact" })).toBeInTheDocument();
  });
});

describe("Screening: keyboard focus", () => {
  it("returns to the button that opened a dialog when it is closed", async () => {
    await renderScreening();
    const edit = await screen.findByRole("button", { name: "Edit Mom" });
    fireEvent.click(edit);
    let dialog = await screen.findByRole("dialog", { name: "Edit VIP contact" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(edit).toHaveFocus());

    const add = screen.getByRole("button", { name: "Add contact" });
    fireEvent.click(add);
    dialog = await screen.findByRole("dialog", { name: "Add VIP contact" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(add).toHaveFocus());

    const remove = screen.getByRole("button", { name: "Remove Mom" });
    fireEvent.click(remove);
    dialog = await screen.findByRole("dialog", { name: "Remove Mom from VIP contacts?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(remove).toHaveFocus());
    // Focus handed back by a dialog does not leave the button's tooltip hanging over the row.
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    // Tabbing to the button still shows what it does.
    fireEvent.blur(remove);
    fireEvent.focus(remove);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Remove");
  });

  it("stays on the edited contact after a save", async () => {
    await renderScreening();
    const edit = await screen.findByRole("button", { name: "Edit Mom" });
    fireEvent.click(edit);
    const dialog = await screen.findByRole("dialog", { name: "Edit VIP contact" });
    type(within(dialog).getByLabelText(/Note/), "Put her through unless I am asleep.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Edit Mom" })).toHaveFocus());
  });

  it("moves to the next contact, the previous one or Add contact after a removal", async () => {
    await renderScreening();
    await screen.findByRole("list", { name: "VIP contacts" });

    await removeContact("Dr. Patel's office");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Remove Jordan (landlord)" })).toHaveFocus(),
    );
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await removeContact("Maya Chen");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Remove Jordan (landlord)" })).toHaveFocus(),
    );

    await removeContact("Jordan (landlord)");
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove Mom" })).toHaveFocus());

    await removeContact("Mom");
    expect(await screen.findByText("No VIP contacts yet")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Add contact" })).toHaveFocus());
  });

  it("stays on Add contact when the first contact replaces the empty state", async () => {
    await putInboundContext({ ...(await getInboundContext()), vip_contacts: [] });
    await renderScreening();
    fireEvent.click(await screen.findByRole("button", { name: "Add contact" }));
    const dialog = await screen.findByRole("dialog", { name: "Add VIP contact" });
    type(within(dialog).getByLabelText("Name"), "Sam Rivera");
    type(within(dialog).getByLabelText("Phone number"), "415 555 0188");
    fireEvent.click(within(dialog).getByRole("button", { name: "Add contact" }));

    await screen.findByRole("list", { name: "VIP contacts" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Add contact" })).toHaveFocus());
  });
});

describe("Screening: loading", () => {
  it("offers a retry when the settings cannot be loaded", async () => {
    const me = await fetchMe();
    await logout();
    renderWithProviders(<ScreeningPage me={me} />);

    expect(
      await screen.findByText("Your screening settings could not be loaded"),
    ).toBeInTheDocument();
    // The alert's title is text, not a heading that skips from the page title to level 5.
    expect(screen.queryByRole("heading", { level: 5 })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Hold my calls" })).not.toBeInTheDocument();
    // The transfer number does not depend on the failed request.
    expect(screen.getByLabelText("Your mobile")).toHaveValue("+1 (415) 555-0199");

    await localLogin("demo");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByRole("switch", { name: "Hold my calls" })).toBeInTheDocument();
    expect(await screen.findByRole("list", { name: "VIP contacts" })).toBeInTheDocument();
    expect(
      screen.queryByText("Your screening settings could not be loaded"),
    ).not.toBeInTheDocument();
  });
});
