import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../lib/api";
import { fetchProfile, type UserProfile } from "../../lib/api";
import { enterDemo, leaveDemo, renderWithProviders } from "../../test/render";
import { ProfilePage } from "./ProfilePage";

let seeded: UserProfile;

beforeEach(async () => {
  enterDemo("/profile");
  seeded = await fetchProfile();
});

afterEach(() => {
  vi.restoreAllMocks();
  leaveDemo();
});

async function openVault() {
  renderWithProviders(<ProfilePage />);
  await screen.findByLabelText("Full legal name");
}

function field(label: string): HTMLInputElement {
  return screen.getByLabelText(label);
}

function type(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

function saveBar() {
  return screen.queryByRole("region", { name: "Unsaved changes" });
}

function pressSave() {
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
}

async function saveAndWait() {
  pressSave();
  await waitFor(() => expect(saveBar()).not.toBeInTheDocument());
}

function accountNames(): string[] {
  return screen.getAllByLabelText("Account name").map((input) => (input as HTMLInputElement).value);
}

function accountRow(name: string) {
  return within(screen.getByRole("group", { name: `Account ${name}` }));
}

interface InvalidCase {
  name: string;
  arrange: () => void;
  message: string;
  focused: () => HTMLElement;
}

describe("Profile vault", () => {
  it("loads the saved details into the form", async () => {
    await openVault();

    expect(screen.getByRole("heading", { level: 1, name: "Profile vault" })).toBeInTheDocument();
    // The note's title is text, not a heading that skips from the page title to level 5.
    expect(screen.getByText("Shared only when needed")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 5 })).not.toBeInTheDocument();
    expect(field("Full legal name")).toHaveValue("Alex Chen");
    expect(field("Preferred name")).toHaveValue("Alex");
    expect(field("Date of birth")).toHaveValue("1994-05-12");
    expect(field("Email")).toHaveValue("alex@example.com");
    expect(field("Callback phone")).toHaveValue("+1 (415) 555-0199");
    expect(field("Street address")).toHaveValue("548 Market St");
    expect(field("City")).toHaveValue("San Francisco");
    expect(screen.getByRole("combobox", { name: "State" })).toHaveTextContent("CA");
    expect(field("ZIP code")).toHaveValue("94104");
    expect(accountNames()).toEqual(["delta_skymiles", "insurance_member_id", "xfinity_account"]);
    expect(accountRow("delta_skymiles").getByLabelText(/^Number or ID/)).toHaveValue("9912345678");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(field("Notes")).toHaveValue(seeded.notes);
    expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
    expect(saveBar()).not.toBeInTheDocument();
  });

  it("keeps the SSN masked until it is revealed", async () => {
    await openVault();

    const ssn = field("Last 4 of SSN");
    expect(ssn).toHaveAttribute("type", "password");
    expect(ssn).toHaveValue("4829");
    expect(ssn).toHaveAttribute("inputmode", "numeric");

    fireEvent.click(screen.getByRole("button", { name: "Show last 4 of SSN" }));
    expect(field("Last 4 of SSN")).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByRole("button", { name: "Hide last 4 of SSN" }));
    expect(field("Last 4 of SSN")).toHaveAttribute("type", "password");
    expect(saveBar()).not.toBeInTheDocument();
  });

  it("shows the save bar for an edit and restores the field on Discard", async () => {
    await openVault();

    type("City", "Oakland");
    expect(saveBar()).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(field("City")).toHaveValue("San Francisco");
    expect(saveBar()).not.toBeInTheDocument();
    expect((await fetchProfile()).city).toBe("San Francisco");
  });

  it("hides the save bar again when an edit is typed back", async () => {
    await openVault();

    type("City", "Oakland");
    expect(saveBar()).toBeInTheDocument();
    type("City", "San Francisco");
    expect(saveBar()).not.toBeInTheDocument();
  });

  it("saves one changed field and leaves the others untouched", async () => {
    const patch = vi.spyOn(api, "patchProfile");
    await openVault();

    type("Preferred name", "Lex");
    await saveAndWait();

    expect(patch).toHaveBeenCalledTimes(1);
    expect(patch).toHaveBeenCalledWith({ preferred_name: "Lex" });
    expect(await fetchProfile()).toEqual({ ...seeded, preferred_name: "Lex" });
    expect(field("Preferred name")).toHaveValue("Lex");
    expect(await screen.findByText("Profile saved")).toBeInTheDocument();
  });

  it("stores null for a cleared field", async () => {
    const patch = vi.spyOn(api, "patchProfile");
    await openVault();

    type("Last 4 of SSN", "");
    type("Date of birth", "");
    await saveAndWait();

    expect(patch).toHaveBeenCalledWith({ ssn_last4: null, dob: null });
    expect(await fetchProfile()).toEqual({ ...seeded, ssn_last4: null, dob: null });
  });

  it("stores exactly the renamed, added and removed accounts", async () => {
    const patch = vi.spyOn(api, "patchProfile");
    await openVault();

    fireEvent.change(accountRow("insurance_member_id").getByLabelText("Account name"), {
      target: { value: "Health Plan" },
    });
    expect(accountNames()).toContain("health_plan");

    fireEvent.click(screen.getByRole("button", { name: "Remove xfinity_account" }));
    expect(accountNames()).toEqual(["delta_skymiles", "health_plan"]);

    fireEvent.click(screen.getByRole("button", { name: "Add account" }));
    const added = screen.getAllByLabelText("Account name")[2];
    await waitFor(() => expect(added).toHaveFocus());
    fireEvent.change(added, { target: { value: "costco" } });
    fireEvent.change(screen.getByLabelText("Number or ID for costco"), {
      target: { value: "111 222" },
    });
    await saveAndWait();

    expect(patch).toHaveBeenCalledWith({
      accounts: {
        insurance_member_id: null,
        xfinity_account: null,
        health_plan: "UHC-88210",
        costco: "111 222",
      },
    });
    expect(await fetchProfile()).toEqual({
      ...seeded,
      accounts: { delta_skymiles: "9912345678", health_plan: "UHC-88210", costco: "111 222" },
    });
    expect(accountNames()).toEqual(["costco", "delta_skymiles", "health_plan"]);
  });

  it("shows one quiet line when the last account is removed", async () => {
    await openVault();

    for (const name of ["delta_skymiles", "insurance_member_id", "xfinity_account"]) {
      fireEvent.click(screen.getByRole("button", { name: `Remove ${name}` }));
    }
    expect(screen.getByText("No accounts saved yet.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Add account" })).toHaveFocus());
    await saveAndWait();

    expect((await fetchProfile()).accounts).toEqual({});
  });

  describe("validation", () => {
    const cases: InvalidCase[] = [
      {
        name: "a 3-digit SSN",
        arrange: () => type("Last 4 of SSN", "482"),
        message: "Enter all 4 digits, or leave this empty.",
        focused: () => field("Last 4 of SSN"),
      },
      {
        name: "a bad email",
        arrange: () => type("Email", "alex@"),
        message: "Enter an email address like name@example.com.",
        focused: () => field("Email"),
      },
      {
        name: "a bad ZIP code",
        arrange: () => type("ZIP code", "9410"),
        message: "Enter 5 digits, or ZIP+4 like 94104-1234.",
        focused: () => field("ZIP code"),
      },
      {
        name: "a duplicate account name",
        arrange: () =>
          fireEvent.change(accountRow("xfinity_account").getByLabelText("Account name"), {
            target: { value: "delta_skymiles" },
          }),
        message: "This name is already in the list. Use another.",
        focused: () => screen.getAllByLabelText("Account name")[2],
      },
      {
        name: "an account value without a name",
        arrange: () => {
          fireEvent.click(screen.getByRole("button", { name: "Add account" }));
          fireEvent.change(screen.getByLabelText("Number or ID"), { target: { value: "A-1" } });
        },
        message: "Add a name for this value.",
        focused: () => screen.getAllByLabelText("Account name")[3],
      },
    ];

    it.each(cases)("blocks saving $name", async ({ arrange, message, focused }) => {
      const patch = vi.spyOn(api, "patchProfile");
      await openVault();

      arrange();
      expect(screen.queryByText(message)).not.toBeInTheDocument();
      pressSave();

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(focused()).toHaveFocus();
      expect(focused()).toHaveAttribute("aria-invalid", "true");
      expect(saveBar()).toBeInTheDocument();
      expect(patch).not.toHaveBeenCalled();
      expect(await fetchProfile()).toEqual(seeded);
    });

    it("saves once the problem is fixed", async () => {
      await openVault();

      type("Last 4 of SSN", "482");
      pressSave();
      expect(await screen.findByText("Enter all 4 digits, or leave this empty.")).toBeInTheDocument();

      type("Last 4 of SSN", "4821");
      expect(screen.queryByText("Enter all 4 digits, or leave this empty.")).not.toBeInTheDocument();
      await saveAndWait();

      expect((await fetchProfile()).ssn_last4).toBe("4821");
      expect(field("Last 4 of SSN")).toHaveAttribute("type", "password");
    });
  });

  it("accepts only digits in the SSN and adds the ZIP+4 hyphen", async () => {
    await openVault();

    type("Last 4 of SSN", "12a-345");
    expect(field("Last 4 of SSN")).toHaveValue("1234");

    type("ZIP code", "941041234");
    expect(field("ZIP code")).toHaveValue("94104-1234");
  });

  it("shows the callback phone in a readable form and stores it in E.164", async () => {
    const patch = vi.spyOn(api, "patchProfile");
    await openVault();

    type("Callback phone", "4155550142");
    fireEvent.blur(field("Callback phone"));
    expect(field("Callback phone")).toHaveValue("+1 (415) 555-0142");
    await saveAndWait();

    expect(patch).toHaveBeenCalledWith({ callback_phone: "+14155550142" });
    expect((await fetchProfile()).callback_phone).toBe("+14155550142");
    expect(field("Callback phone")).toHaveValue("+1 (415) 555-0142");
  });

  it("refuses a callback phone with a digit missing and leaves it as typed", async () => {
    const patch = vi.spyOn(api, "patchProfile");
    await openVault();

    type("Callback phone", "415 555 019");
    fireEvent.blur(field("Callback phone"));
    expect(field("Callback phone")).toHaveValue("415 555 019");
    expect(screen.getByText("Enter a full phone number, like (415) 555-0199.")).toBeInTheDocument();
    expect(field("Callback phone")).toBeInvalid();

    pressSave();
    expect(field("Callback phone")).toHaveFocus();
    expect(field("Callback phone")).toHaveValue("415 555 019");
    expect(patch).not.toHaveBeenCalled();
    expect((await fetchProfile()).callback_phone).toBe("+14155550199");
  });

  it("does not count leaving the callback phone untouched as a change", async () => {
    await openVault();

    fireEvent.blur(field("Callback phone"));
    expect(field("Callback phone")).toHaveValue("+1 (415) 555-0199");
    expect(saveBar()).not.toBeInTheDocument();
  });

  it("updates the notes counter while typing", async () => {
    await openVault();

    const count = seeded.notes?.length ?? 0;
    expect(screen.getByText(`${count} / 2,000`)).toBeInTheDocument();

    type("Notes", "Hello");
    expect(screen.getByText("5 / 2,000")).toBeInTheDocument();
    expect(field("Notes")).toHaveAttribute("maxlength", "2000");
    expect(field("Notes")).toHaveAccessibleDescription("5 / 2,000 characters");
  });

  it("saves when Enter submits the form from a field", async () => {
    const patch = vi.spyOn(api, "patchProfile");
    await openVault();
    const form = field("City").form;
    expect(form).not.toBeNull();

    // Nothing has changed yet, so there is nothing to send.
    fireEvent.submit(field("City"));
    expect(patch).not.toHaveBeenCalled();

    type("City", "Oakland");
    field("City").focus();
    fireEvent.submit(field("City"));

    await waitFor(() => expect(saveBar()).not.toBeInTheDocument());
    expect(patch).toHaveBeenCalledWith({ city: "Oakland" });
    // Focus was never lost, so it stays in the field.
    expect(field("City")).toHaveFocus();
  });

  describe("focus once the save bar is gone", () => {
    function openVaultInShell() {
      // The app shell renders every screen inside this region.
      renderWithProviders(
        <main id="main" tabIndex={-1}>
          <ProfilePage />
        </main>,
      );
      return screen.findByLabelText("Full legal name");
    }

    it("moves to the page after Save changes", async () => {
      await openVaultInShell();

      type("City", "Oakland");
      const save = screen.getByRole("button", { name: "Save changes" });
      save.focus();
      fireEvent.click(save);

      await waitFor(() => expect(saveBar()).not.toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole("main")).toHaveFocus());
    });

    it("moves to the page after Discard", async () => {
      await openVaultInShell();

      type("City", "Oakland");
      const discard = screen.getByRole("button", { name: "Discard" });
      discard.focus();
      fireEvent.click(discard);

      expect(saveBar()).not.toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole("main")).toHaveFocus());
    });

    it("falls back to the first field when there is no shell around the screen", async () => {
      await openVault();

      type("City", "Oakland");
      const discard = screen.getByRole("button", { name: "Discard" });
      discard.focus();
      fireEvent.click(discard);

      await waitFor(() => expect(field("Full legal name")).toHaveFocus());
    });

    it("leaves focus alone when an edit is typed back", async () => {
      await openVaultInShell();

      field("City").focus();
      type("City", "Oakland");
      type("City", "San Francisco");

      expect(saveBar()).not.toBeInTheDocument();
      expect(field("City")).toHaveFocus();
    });
  });

  it("saves the preferred language", async () => {
    const patch = vi.spyOn(api, "patchProfile");
    await openVault();

    fireEvent.click(screen.getByRole("radio", { name: "Spanish" }));
    expect(saveBar()).toBeInTheDocument();
    await saveAndWait();

    expect(patch).toHaveBeenCalledWith({ preferred_language: "es" });
    expect(await fetchProfile()).toEqual({ ...seeded, preferred_language: "es" });
    expect(screen.getByRole("radio", { name: "Spanish" })).toBeChecked();
  });

  it("stores the 2-letter code of the chosen state", async () => {
    await openVault();

    fireEvent.click(screen.getByRole("combobox", { name: "State" }));
    fireEvent.click(await screen.findByRole("option", { name: "Texas" }));
    expect(screen.getByRole("combobox", { name: "State" })).toHaveTextContent("TX");
    await saveAndWait();

    expect((await fetchProfile()).state).toBe("TX");
  });

  it("keeps the edits and explains when saving fails", async () => {
    vi.spyOn(api, "patchProfile").mockRejectedValueOnce(
      new api.ApiError(503, "unavailable", "The server is restarting. Try again in a minute."),
    );
    await openVault();

    type("City", "Oakland");
    pressSave();

    expect(
      await screen.findByText("The server is restarting. Try again in a minute."),
    ).toBeInTheDocument();
    expect(field("City")).toHaveValue("Oakland");
    expect(saveBar()).toBeInTheDocument();
    expect((await fetchProfile()).city).toBe("San Francisco");

    await saveAndWait();
    expect((await fetchProfile()).city).toBe("Oakland");
  });

  it("warns before the tab is closed with unsaved changes", async () => {
    await openVault();

    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);

    type("City", "Oakland");
    expect(leave()).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(leave()).toBe(false);
  });

  it("offers Retry when the profile does not load", async () => {
    vi.spyOn(api, "fetchProfile").mockRejectedValueOnce(
      new api.ApiError(500, "internal", "The vault could not be opened."),
    );
    renderWithProviders(<ProfilePage />);

    expect(await screen.findByText("Your profile did not load")).toBeInTheDocument();
    expect(screen.getByText(/The vault could not be opened\./)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 5 })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Full legal name")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByLabelText("Full legal name")).toHaveValue("Alex Chen");
  });

  it("shows the outline of the form while the profile loads", () => {
    vi.spyOn(api, "fetchProfile").mockReturnValue(new Promise(() => {}));
    renderWithProviders(<ProfilePage />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading your profile");
    expect(screen.getByRole("heading", { level: 2, name: "Identity" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Last 4 of SSN")).not.toBeInTheDocument();
    // Notes exist only on servers that store them, so the outline does not promise the section.
    expect(screen.queryByRole("heading", { name: "Notes" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Call defaults" })).toBeInTheDocument();
  });
});
