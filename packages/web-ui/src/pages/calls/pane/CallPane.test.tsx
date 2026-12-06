import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../../lib/api";
import { fetchMe, getCallDetail, type MeResponse } from "../../../lib/api";
import { hrefFor } from "../../../lib/router";
import { enterDemo, leaveDemo, renderWithProviders } from "../../../test/render";
import { CallPane } from "../CallPane";

const LIVE = "call_live_delta";
const FARE_QUESTION = /Saturday has a \$180 fare difference/;

let me: MeResponse;

beforeEach(async () => {
  enterDemo(`/calls/${LIVE}`);
  me = await fetchMe();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  leaveDemo();
});

function open(callId: string) {
  return renderWithProviders(<CallPane callId={callId} me={me} />);
}

async function composer(): Promise<HTMLElement> {
  const heading = await screen.findByRole("heading", { name: "Your agent is asking" });
  return heading.closest("section") as HTMLElement;
}

function inspector(): HTMLElement {
  return screen.getByRole("complementary", { name: "Call details" });
}

function conversation(): HTMLElement {
  return screen.getByRole("region", { name: "Conversation" });
}

async function dialogGone() {
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

function reply(): HTMLElement {
  return screen.getByRole("textbox", { name: "Your reply" });
}

async function composerGone() {
  await waitFor(() =>
    expect(screen.queryByRole("textbox", { name: "Your reply" })).not.toBeInTheDocument(),
  );
}

describe("a live call", () => {
  it("shows the newest turns and the question the agent is waiting on", async () => {
    const { container } = open(LIVE);

    expect(await screen.findByText("I appreciate it. This should not take long.")).toBeVisible();
    const header = container.querySelector("header") as HTMLElement;
    expect(header).toHaveTextContent(/Live · \d+:\d\d/);
    expect(screen.getByText("Live transcript")).toBeInTheDocument();

    const asking = await composer();
    expect(within(asking).getByText(FARE_QUESTION)).toBeInTheDocument();
    expect(within(asking).getByText(/The brief allows up to \$75/)).toBeInTheDocument();
    expect(within(asking).getByText(/^2:\d\d left$/)).toBeInTheDocument();
    expect(within(asking).getByText(/Also reachable: terminal listener/)).toBeInTheDocument();
    expect(reply()).toHaveFocus();

    // The earlier question, answered from a terminal, is already part of the record.
    expect(within(inspector()).getByText("Answered by terminal listener")).toBeInTheDocument();
    expect(within(inspector()).getByText("Waiting for you")).toBeInTheDocument();
  });

  it("sends a typed reply, and the answer joins the record", async () => {
    open(LIVE);
    const asking = await composer();
    const send = within(asking).getByRole("button", { name: "Send reply" });
    expect(send).toBeDisabled();

    fireEvent.change(reply(), { target: { value: "Take Sunday at noon. Do not pay the $180." } });
    expect(send).toBeEnabled();
    fireEvent.click(send);

    await composerGone();
    const questions = within(inspector());
    expect(await questions.findByText("Answered here")).toBeInTheDocument();
    expect(questions.getByText("Take Sunday at noon. Do not pay the $180.")).toBeInTheDocument();
    expect(questions.queryByText("Waiting for you")).not.toBeInTheDocument();
  });

  it("sends on Enter and keeps Shift+Enter for a new line", async () => {
    open(LIVE);
    await composer();
    fireEvent.change(reply(), { target: { value: "Sunday works." } });

    fireEvent.keyDown(reply(), { key: "Enter", shiftKey: true });
    expect(reply()).toBeInTheDocument();
    expect((await getCallDetail(LIVE)).consults.some((c) => c.status === "pending")).toBe(true);

    fireEvent.keyDown(reply(), { key: "Enter" });
    await composerGone();
    const consult = (await getCallDetail(LIVE)).consults.find((c) => c.id === "req_live_fare");
    expect(consult).toMatchObject({ reply_action: "reply", reply_text: "Sunday works." });
  });

  it("finishes a few seconds after the reply, with a summary that quotes it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open(LIVE);
    await composer();
    fireEvent.change(reply(), { target: { value: "Take the free Sunday flight." } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    await composerGone();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(21_000);
    });

    expect(await screen.findByText("Completed")).toBeInTheDocument();
    expect(
      await screen.findByText(/following your instruction: "Take the free Sunday flight\."/),
    ).toBeInTheDocument();
    expect(screen.getByText("Goal reached")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "End call" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Call again" })).toBeInTheDocument();
  });

  it("transfers the call to the owner", async () => {
    open(LIVE);
    const asking = await composer();
    expect(within(asking).queryByText(/Add your mobile/)).not.toBeInTheDocument();
    fireEvent.click(within(asking).getByRole("button", { name: "Transfer to me" }));
    await composerGone();

    const consult = (await getCallDetail(LIVE)).consults.find((c) => c.id === "req_live_fare");
    expect(consult).toMatchObject({
      status: "answered",
      reply_action: "transfer_to_owner",
      reply_text: "Transfer the call to me.",
    });
    expect(await within(inspector()).findByText("Transferred to you")).toBeInTheDocument();
  });

  it("does not offer a transfer that has nowhere to go", async () => {
    const replyConsult = vi.spyOn(api, "replyConsult");
    const withoutMobile = { ...me, user: { ...me.user, personal_phone_e164: null } };
    renderWithProviders(<CallPane callId={LIVE} me={withoutMobile} />);
    const asking = await composer();

    const transfer = within(asking).getByRole("button", { name: "Transfer to me" });
    expect(transfer).toBeDisabled();
    expect(transfer).toHaveAccessibleDescription(
      "Add your mobile in Screening to take calls yourself.",
    );
    expect(within(asking).getByRole("link", { name: "Screening" })).toHaveAttribute(
      "href",
      hrefFor("/screening"),
    );
    fireEvent.click(transfer);
    expect(replyConsult).not.toHaveBeenCalled();

    // The answers that do work stay available.
    expect(within(asking).getByRole("button", { name: "Hang up" })).toBeEnabled();
    fireEvent.change(reply(), { target: { value: "Take a message instead." } });
    expect(within(asking).getByRole("button", { name: "Send reply" })).toBeEnabled();
  });

  it("hangs up with the typed instruction", async () => {
    open(LIVE);
    const asking = await composer();
    fireEvent.change(reply(), { target: { value: "Say thanks and that we will call back." } });
    fireEvent.click(within(asking).getByRole("button", { name: "Hang up" }));
    await composerGone();

    const consult = (await getCallDetail(LIVE)).consults.find((c) => c.id === "req_live_fare");
    expect(consult).toMatchObject({
      status: "answered",
      reply_action: "hangup",
      reply_text: "Say thanks and that we will call back.",
    });
    expect(await within(inspector()).findByText("Hung up")).toBeInTheDocument();
  });

  it("listens in read-only, without ever asking for the microphone", async () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });

    open(LIVE);
    const listen = await screen.findByRole("button", { name: "Listen live" });
    expect(listen).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(listen);

    const bar = await screen.findByRole("region", { name: "Live audio" });
    expect(await within(bar).findByText("Listening live", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(within(bar).getByText("Read-only: your microphone stays off")).toBeInTheDocument();
    expect(within(bar).getByText("Your agent")).toBeInTheDocument();
    expect(within(bar).getByText("They")).toBeInTheDocument();
    expect(listen).toHaveAttribute("aria-pressed", "true");

    const mute = within(bar).getByRole("button", { name: "Mute on this device" });
    expect(mute).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(mute);
    expect(mute).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(mute);
    expect(mute).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(within(bar).getByRole("button", { name: "Stop listening" }));
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Live audio" })).not.toBeInTheDocument(),
    );
    expect(listen).toHaveAttribute("aria-pressed", "false");
    // The bar took its buttons with it; focus is back on the control that opened it.
    expect(listen).toHaveFocus();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("ends the call only after confirmation", async () => {
    open(LIVE);
    fireEvent.click(await screen.findByRole("button", { name: "End call" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("End this call?")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Your agent stops talking and hangs up right away.");
    expect((await getCallDetail(LIVE)).status).toBe("active");

    fireEvent.click(within(dialog).getByRole("button", { name: "End call" }));

    expect(await screen.findByText("Completed")).toBeInTheDocument();
    expect(await screen.findByText(/You ended this call early/)).toBeInTheDocument();
    expect((await getCallDetail(LIVE)).status).toBe("completed");
    await dialogGone();
    // "End call" is gone with the live header; focus lands on the conversation, not the page.
    expect(screen.queryByRole("button", { name: "End call" })).not.toBeInTheDocument();
    await waitFor(() => expect(conversation()).toHaveFocus());
  });

  it("keeps the call going when the confirmation is dismissed", async () => {
    open(LIVE);
    const endCall = await screen.findByRole("button", { name: "End call" });
    endCall.focus();
    fireEvent.click(endCall);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep going" }));

    await dialogGone();
    expect((await getCallDetail(LIVE)).status).toBe("active");
    // Focus returns to the button that opened the confirmation.
    await waitFor(() => expect(endCall).toHaveFocus());
  });
});

describe("a call that is dialing", () => {
  it("waits calmly and can be cancelled", async () => {
    open("call_queued_pharmacy");

    expect(await screen.findByText("Your agent starts when someone picks up.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Dialing (415) 555-0173" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Listen live" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel call" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel call" }));

    expect(await screen.findByText(/before it connected/)).toBeInTheDocument();
  });
});

describe("a finished call", () => {
  it("shows the outcome, the recording, the transcript and the answered question", async () => {
    open("call_xfinity_bill");

    expect(await screen.findByText(/Lowered your Bay Fiber internet bill/)).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Goal reached")).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Key facts" })).toBeInTheDocument();
    expect(screen.getByText("New rate")).toBeInTheDocument();
    const reference = screen.getByText("XF-7731942", { selector: "span" });
    expect(reference).toHaveClass("font-code");
    expect(screen.getByRole("heading", { name: "Follow-ups" })).toBeInTheDocument();
    expect(screen.getByText(/first bill after the 18th/)).toBeInTheDocument();

    const play = await screen.findByRole("button", { name: "Play recording" });
    expect(play.parentElement).toHaveTextContent("0:00 / 3:10");
    const lanes = screen.getAllByRole("slider");
    expect(lanes.map((lane) => lane.getAttribute("aria-label"))).toEqual([
      "Seek recording, Your agent track",
      "Seek recording, They track",
    ]);

    expect(screen.getAllByRole("group", { name: /^Your agent, \d+:\d\d$/ }).length).toBeGreaterThan(3);
    expect(screen.getAllByRole("group", { name: /^They, \d+:\d\d$/ }).length).toBeGreaterThan(3);
    expect(screen.getByText("Pressed 1 for billing")).toBeInTheDocument();

    const asked = screen.getByRole("article", { name: "Question from your agent" });
    expect(within(asked).getByText(/12-month price lock/)).toBeInTheDocument();
    expect(within(asked).getByText("Answered here")).toBeInTheDocument();
    expect(within(asked).getByText("14s")).toBeInTheDocument();
    expect(within(asked).getByText(/no early termination fee/)).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Call again" })).toHaveAttribute(
      "href",
      hrefFor("/calls/new?from=call_xfinity_bill"),
    );
  });

  it("plays, seeks with the keyboard and mutes one side", async () => {
    open("call_xfinity_bill");
    const play = await screen.findByRole("button", { name: "Play recording" });

    fireEvent.click(play);
    expect(await screen.findByRole("button", { name: "Pause recording" })).toBeInTheDocument();

    const [agentLane] = screen.getAllByRole("slider");
    fireEvent.keyDown(agentLane, { key: "ArrowRight" });
    await waitFor(() => expect(agentLane).toHaveAttribute("aria-valuetext", "0:09 of 3:10"));

    const mute = screen.getByRole("button", { name: "Mute They" });
    expect(mute).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(mute);
    expect(mute).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Pause recording" }));
    expect(await screen.findByRole("button", { name: "Play recording" })).toBeInTheDocument();
  });

  it("shows the three sides of a transferred inbound call", async () => {
    open("call_inbound_mom");

    expect(await screen.findByRole("heading", { name: "Mom" })).toBeInTheDocument();
    expect(screen.getByText("Screened call")).toBeInTheDocument();
    expect(screen.getByText("Transferred to you")).toBeInTheDocument();

    await screen.findByRole("button", { name: "Play recording" });
    expect(screen.getAllByRole("slider").map((lane) => lane.getAttribute("aria-label"))).toEqual([
      "Seek recording, Your agent track",
      "Seek recording, Mom track",
      "Seek recording, You track",
    ]);

    expect(screen.getAllByRole("group", { name: /^You, \d+:\d\d$/ })).toHaveLength(2);
    expect(screen.getByText("Hey Mom, it's me. What's up?")).toBeInTheDocument();
    expect(screen.getByText(/Warm transfer to \(415\) 555-0199/)).toBeInTheDocument();
    // Inbound calls are not errands, so there is nothing to place again.
    expect(screen.queryByRole("link", { name: "Call again" })).not.toBeInTheDocument();
  });

  it("records a question nobody answered", async () => {
    open("call_inbound_courier");

    const asked = await screen.findByRole("article", { name: "Question from your agent" });
    expect(within(asked).getByText(/building gate code/)).toBeInTheDocument();
    expect(within(asked).getByText("No one answered")).toBeInTheDocument();
    expect(within(asked).getByText("8s")).toBeInTheDocument();
    expect(within(inspector()).getByText("No one answered")).toBeInTheDocument();
  });

  it("explains a failed call and offers no recording", async () => {
    open("call_failed_dmv");

    // The reason is a section of the pane, one level under the call's own heading.
    expect(
      await screen.findByRole("heading", { level: 3, name: "This call did not go through" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/No answer after 45 seconds/)).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Call again" }).length).toBeGreaterThan(0);

    expect(screen.queryByRole("heading", { name: "Recording" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Transcript" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Play recording" })).not.toBeInTheDocument();
  });

  it("marks a Spanish call", async () => {
    const { container } = open("call_taqueria_es");

    await screen.findByText(/Booked a table for four/);
    const header = container.querySelector("header") as HTMLElement;
    expect(within(header).getByText("Spanish")).toBeInTheDocument();
    expect(screen.getByText(/Taquería La Paloma, buenas tardes/)).toBeInTheDocument();
  });

  it("says so when a call has no questions", async () => {
    open("call_taqueria_es");
    expect(
      await within(await screen.findByRole("complementary")).findByText(
        "No questions. Your agent asks when something is outside the brief.",
      ),
    ).toBeInTheDocument();
  });

  it("does not point at a brief on a call that had none", async () => {
    open("call_inbound_spam");
    const details = await screen.findByRole("complementary");
    expect(
      await within(details).findByText(
        "No questions. Your agent did not need to check with you on this call.",
      ),
    ).toBeInTheDocument();
    expect(within(details).queryByRole("heading", { name: "Brief" })).not.toBeInTheDocument();
    expect(within(details).queryByText(/outside the brief/)).not.toBeInTheDocument();
  });
});

describe("the inspector", () => {
  it("renders the brief as headings and lists, not raw markdown", async () => {
    open(LIVE);
    await composer();
    const details = inspector();

    expect(
      within(details).getByRole("heading", { name: "Move my Friday flight to the weekend" }),
    ).toBeInTheDocument();
    expect(within(details).getByRole("heading", { name: "Goal" })).toBeInTheDocument();
    expect(within(details).getByText("Passenger: Alex Chen").tagName).toBe("LI");
    expect(within(details).getByText("HX4PQL").tagName).toBe("STRONG");
    expect(details.textContent).not.toMatch(/#|\*\*/);

    const toggle = within(details).getByRole("button", { name: "Show full brief" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(within(details).getByRole("button", { name: "Show less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("lists the facts of the call, with the line it ran on", async () => {
    open(LIVE);
    await composer();
    const details = within(inspector());

    expect(details.getByText("Main line", { exact: false })).toBeInTheDocument();
    expect(details.getByText("(415) 555-0101")).toBeInTheDocument();
    expect(details.getByText("(800) 555-0142")).toBeInTheDocument();
    expect(details.getByText(LIVE)).toBeInTheDocument();
    expect(details.getByRole("button", { name: "Copy call ID" })).toBeInTheDocument();
    expect(details.getByRole("button", { name: "Copy number" })).toBeInTheDocument();
  });

  it("opens in a drawer from the Details button", async () => {
    open(LIVE);
    fireEvent.click(await screen.findByRole("button", { name: "Details" }));

    const drawer = await screen.findByRole("dialog", { name: "Call details" });
    expect(within(drawer).getByRole("heading", { name: "Questions" })).toBeInTheDocument();
    expect(within(drawer).getByRole("heading", { name: "Details" })).toBeInTheDocument();
  });

  it("gives focus back to the Details button when the drawer closes", async () => {
    open(LIVE);
    const details = await screen.findByRole("button", { name: "Details" });
    details.focus();
    fireEvent.click(details);

    const drawer = await screen.findByRole("dialog", { name: "Call details" });
    fireEvent.click(within(drawer).getByRole("button", { name: "Close" }));

    await dialogGone();
    await waitFor(() => expect(details).toHaveFocus());
  });
});

describe("a call that cannot be shown", () => {
  it("says when the call does not exist", async () => {
    open("call_does_not_exist");

    expect(await screen.findByText("Call not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to calls" })).toHaveAttribute(
      "href",
      hrefFor("/calls"),
    );
  });
});
