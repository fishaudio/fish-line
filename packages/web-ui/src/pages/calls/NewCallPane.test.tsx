import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../lib/api";
import { hrefFor } from "../../lib/router";
import { enterDemo, leaveDemo, renderApp, renderWithProviders } from "../../test/render";
import { BRIEF_TEMPLATES, countWords, findPlaceholder } from "./brief-templates";
import { resetCallListView } from "./CallList";
import { NewCallPane } from "./NewCallPane";

beforeEach(() => {
  resetCallListView();
  enterDemo("/calls/new");
});

afterEach(() => {
  leaveDemo();
  vi.restoreAllMocks();
});

async function renderComposer(change?: (me: api.MeResponse) => api.MeResponse) {
  const me = await api.fetchMe();
  renderWithProviders(<NewCallPane me={change ? change(me) : me} />);
  return screen.getByRole("form", { name: "New call" });
}

function numberField(): HTMLElement {
  return screen.getByRole("textbox", { name: "Number to call" });
}

function briefField(): HTMLElement {
  return screen.getByRole("textbox", { name: "Call brief" });
}

function placeCall(): void {
  fireEvent.click(screen.getByRole("button", { name: "Place call" }));
}

describe("New call composer", () => {
  it("asks for a number and a brief before placing the call", async () => {
    const createCall = vi.spyOn(api, "createCall");
    await renderComposer();

    placeCall();
    expect(screen.getByText("Enter the number to call.")).toBeInTheDocument();
    expect(screen.getByText("Write a brief so your agent knows what to do.")).toBeInTheDocument();
    expect(numberField()).toHaveFocus();
    expect(numberField()).toBeInvalid();
    expect(briefField()).toBeInvalid();

    // A partial number is caught when the field is left.
    fireEvent.change(numberField(), { target: { value: "415 555" } });
    fireEvent.blur(numberField());
    expect(
      screen.getByText("Enter a full phone number, for example (415) 555-0123."),
    ).toBeInTheDocument();

    // Nine digits must not quietly turn into a number in another country.
    fireEvent.change(numberField(), { target: { value: "415555012" } });
    placeCall();
    expect(numberField()).toBeInvalid();

    fireEvent.change(numberField(), { target: { value: "415.555.0123" } });
    fireEvent.blur(numberField());
    expect(numberField()).toBeValid();
    expect(numberField()).toHaveValue("(415) 555-0123");
    expect(screen.getByText("+1 (415) 555-0123")).toBeInTheDocument();

    // The number is fine now, so the empty brief is the first problem.
    placeCall();
    expect(briefField()).toHaveFocus();
    expect(createCall).not.toHaveBeenCalled();
  });

  it("places the call, shows it dialing in the list and opens it", async () => {
    renderApp();
    await screen.findByRole("form", { name: "New call" });

    fireEvent.change(numberField(), { target: { value: "(415) 555-0123" } });
    fireEvent.change(briefField(), {
      target: { value: "Ask whether they are open on Sunday and until what time." },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Opening line/ }), {
      target: { value: "Hi, I have a quick question about your opening hours." },
    });
    placeCall();

    // The address moves from the composer to the new call.
    const callsAt = hrefFor("/calls/");
    await waitFor(() => expect(window.location.hash).not.toBe(hrefFor("/calls/new")));
    expect(window.location.hash.startsWith(callsAt)).toBe(true);
    const id = window.location.hash.slice(callsAt.length);
    expect(id).toMatch(/^[\w-]+$/);

    const list = await screen.findByRole("navigation", { name: "Calls" });
    const row = await within(list).findByRole("link", { name: /\(415\) 555-0123/ });
    expect(row).toHaveAttribute("href", hrefFor(`/calls/${id}`));
    expect(row).toHaveAttribute("aria-current", "page");
    expect(within(row).getAllByText("Dialing").length).toBeGreaterThan(0);
    expect(within(list).getByRole("region", { name: "Live now" })).toContainElement(row);
    expect(await screen.findByText("Calling (415) 555-0123")).toBeInTheDocument();
  });

  it("sends what was chosen in the options", async () => {
    const createCall = vi.spyOn(api, "createCall");
    await renderComposer();

    fireEvent.click(await screen.findByRole("button", { name: "Mom" }));
    expect(numberField()).toHaveValue("(415) 555-0111");
    fireEvent.change(briefField(), { target: { value: "  Tell her I will be late.  " } });
    fireEvent.click(screen.getByRole("radio", { name: "Assistant voice" }));
    fireEvent.click(screen.getByRole("radio", { name: "Spanish" }));
    fireEvent.click(screen.getByRole("switch", { name: "Share my profile" }));
    placeCall();

    await waitFor(() => expect(createCall).toHaveBeenCalledTimes(1));
    expect(createCall).toHaveBeenCalledWith({
      to_e164: "+14155550111",
      from_number_id: "num_demo_main",
      brief_markdown: "Tell her I will be late.",
      first_message: null,
      language: "es",
      voice_mode: "assistant",
      include_profile: false,
    });
  });

  it("starts the brief from a template and insists the placeholders are replaced", async () => {
    await renderComposer();
    expect(briefField()).toHaveValue("");

    fireEvent.click(screen.getByRole("button", { name: "Negotiate a bill" }));
    const template = BRIEF_TEMPLATES.find((item) => item.label === "Negotiate a bill");
    expect(briefField()).toHaveValue(template?.brief);
    expect(screen.getByText(`${countWords(template?.brief ?? "")} words`)).toBeInTheDocument();
    // The templates step aside once there is a brief.
    expect(screen.queryByRole("button", { name: "Book a table" })).not.toBeInTheDocument();

    fireEvent.change(numberField(), { target: { value: "8005550188" } });
    placeCall();
    expect(
      screen.getByText("Replace the parts in [brackets] with your details."),
    ).toBeInTheDocument();
    expect(briefField()).toHaveFocus();
  });

  it("ships three well-formed templates", () => {
    expect(BRIEF_TEMPLATES.map((item) => item.label)).toEqual([
      "Reschedule an appointment",
      "Negotiate a bill",
      "Book a table",
    ]);
    for (const template of BRIEF_TEMPLATES) {
      const words = countWords(template.brief);
      expect(words).toBeGreaterThanOrEqual(80);
      expect(words).toBeLessThanOrEqual(130);
      expect(findPlaceholder(template.brief)).not.toBeNull();
    }
    expect(findPlaceholder("See [the menu](https://example.com) first.")).toBeNull();
    expect(findPlaceholder("- [ ] confirm the fee\nReference: [A-1234]")).toBeNull();
  });

  it("turns My voice off for someone without a cloned voice", async () => {
    await renderComposer((me) => ({
      ...me,
      user: { ...me.user, default_voice_id: null, voice_clone_enabled: false },
    }));

    expect(screen.getByRole("radio", { name: "My voice" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Default" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Assistant voice" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Set up your voice" })).toHaveAttribute(
      "href",
      hrefFor("/voice"),
    );
  });

  it("offers My voice to someone who has one", async () => {
    await renderComposer();
    const mine = screen.getByRole("radio", { name: "My voice" });
    expect(mine).toBeEnabled();
    fireEvent.click(mine);
    expect(mine).toBeChecked();
    expect(
      screen.getByText("Your agent speaks in your cloned voice on this call."),
    ).toBeInTheDocument();
  });

  it("summarises the profile vault and defaults to the preferred language", async () => {
    await renderComposer();
    expect(
      await screen.findByText(
        "Name, date of birth, SSN last 4, address, email, phone and 3 accounts.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Review" })).toHaveAttribute(
      "href",
      hrefFor("/profile"),
    );
    expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "Share my profile" })).toBeChecked();
    expect(screen.getByRole("combobox", { name: "Caller ID" })).toHaveTextContent(
      "Main line · (415) 555-0101",
    );
  });

  it("fills the number from the address", async () => {
    enterDemo("/calls/new?to=%2B14155550111");
    await renderComposer();
    expect(numberField()).toHaveValue("(415) 555-0111");
    // The saved contact is named once the contacts have loaded.
    expect(await screen.findByText(/^Mom ·/)).toHaveTextContent("Mom · +1 (415) 555-0111");
    expect(screen.getByRole("button", { name: "Mom" })).toHaveAttribute("aria-pressed", "true");
  });

  it("starts from an earlier call when asked to call again", async () => {
    enterDemo("/calls/new?from=call_taqueria_es");
    await renderComposer();

    await waitFor(() => expect(numberField()).toHaveValue("(415) 555-0186"));
    expect((briefField() as HTMLTextAreaElement).value).toMatch(/Taqueria La Paloma/);
    expect(screen.getByRole("radio", { name: "Spanish" })).toBeChecked();
    expect(screen.getByText(/Filled in from your call on/)).toBeInTheDocument();
  });

  it("shows why the server refused the call", async () => {
    await renderComposer((me) => ({
      ...me,
      numbers: [{ ...me.numbers[0], id: "num_released" }],
    }));
    fireEvent.change(numberField(), { target: { value: "4155550123" } });
    fireEvent.change(briefField(), { target: { value: "Ask about opening hours." } });
    placeCall();

    expect(
      await screen.findByText("Choose one of your numbers to call from."),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe(hrefFor("/calls/new"));
    expect(screen.getByRole("button", { name: "Place call" })).toBeEnabled();
  });

  it("needs a phone number on the line before a call can be placed", async () => {
    await renderComposer((me) => ({ ...me, numbers: [] }));

    expect(screen.getByText("You need a phone number to place calls")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get a number" })).toHaveAttribute(
      "href",
      hrefFor("/numbers"),
    );
    expect(screen.getByRole("button", { name: "Place call" })).toBeDisabled();
    expect(screen.queryByRole("combobox", { name: "Caller ID" })).not.toBeInTheDocument();
  });
});
