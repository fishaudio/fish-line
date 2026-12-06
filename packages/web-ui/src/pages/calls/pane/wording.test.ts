import { describe, expect, it } from "vitest";

import type { ConsultRequestRecord } from "../../../lib/api";
import { questionStatus } from "./wording";

const ASKED_AT = "2026-12-04T15:00:00.000Z";

function answeredBy(routedTo: string | null): ConsultRequestRecord {
  return {
    id: "req_1",
    call_id: "call_1",
    question: "Is a 4:00 PM slot fine?",
    status: "answered",
    routed_to: routedTo,
    reply_action: "reply",
    reply_text: "Yes.",
    created_at: ASKED_AT,
    answered_at: "2026-12-04T15:00:14.000Z",
  };
}

const call = { status: "completed" as const, ended_at: "2026-12-04T15:05:00.000Z" };

describe("who answered a question", () => {
  it("names the terminal listener under both ids the server has used for it", () => {
    // `daemon_cli` is what the server writes today; `daemon` is the older spelling.
    expect(questionStatus(answeredBy("daemon_cli"), call).label).toBe(
      "Answered by terminal listener",
    );
    expect(questionStatus(answeredBy("daemon"), call).label).toBe("Answered by terminal listener");
  });

  it("names the other places an answer can come from", () => {
    expect(questionStatus(answeredBy("web_ui"), call).label).toBe("Answered here");
    expect(questionStatus(answeredBy("interactive_cli"), call).label).toBe(
      "Answered from terminal",
    );
    expect(questionStatus(answeredBy(null), call).label).toBe("Answered");
    expect(questionStatus(answeredBy("web_ui"), call).took).toEqual({
      prefix: "in",
      duration: "14s",
    });
  });
});
