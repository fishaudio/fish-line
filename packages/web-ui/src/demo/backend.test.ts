import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  AvailablePhoneNumber,
  CallDetail,
  CallListenResponse,
  CallRecordingResponse,
  CallSummary,
  Capabilities,
  CreateCallResponse,
  InboundContext,
  MeResponse,
  OnboardingSamplesResponse,
  OnboardingSessionStatus,
  OnboardingSseEvent,
  OnboardingStartResponse,
  PhoneNumber,
  TestCallPhoneResponse,
  TestCallWebResponse,
  UserProfile,
  UserSummary,
  VoiceUploadResponse,
} from "../lib/api";
import { getDemoSpeaker, handleDemoRequest, openDemoEventStream, resetDemo } from "./backend";
import { createDemoState } from "./fixtures";

const NOW = new Date("2026-12-04T18:00:00Z").getTime();
const HERO = "/api/v1/calls/call_live_delta";

function get<T>(path: string): Promise<T> {
  return handleDemoRequest<T>(path);
}

function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  return handleDemoRequest<T>(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function post<T>(path: string, body?: unknown): Promise<T> {
  return send<T>("POST", path, body);
}

function pass(ms: number): void {
  vi.advanceTimersByTime(ms);
}

function timeOf(iso: string | null | undefined): number {
  return new Date(iso ?? "").getTime();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  resetDemo();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("session", () => {
  it("starts signed in as Alex with two numbers", async () => {
    const me = await get<MeResponse>("/api/v1/me");
    expect(me.user.display_name).toBe("Alex Chen");
    expect(me.user.onboarding_status).toBe("completed");
    expect(me.has_profile).toBe(true);
    expect(me.numbers.map((number) => number.e164)).toEqual(["+14155550101", "+12125550147"]);
  });

  it("rejects /me after signing out, and signs back in with any token but 'wrong'", async () => {
    await post("/api/v1/auth/logout");
    await expect(get("/api/v1/me")).rejects.toMatchObject({ status: 401, code: "unauthorized" });
    await expect(post("/api/v1/auth/local-login", { token: "wrong" })).rejects.toMatchObject({
      status: 401,
      code: "invalid_token",
    });
    await expect(post("/api/v1/auth/local-login", { token: " " })).rejects.toMatchObject({
      status: 400,
    });
    const user = await post<UserSummary>("/api/v1/auth/local-login", { token: "fl_demo" });
    expect(user.email).toBe("alex@example.com");
    await expect(get<MeResponse>("/api/v1/me")).resolves.toMatchObject({ has_profile: true });
  });

  it("reports a hosted line by default and updates the user", async () => {
    const capabilities = await get<Capabilities>("/api/v1/capabilities");
    expect(capabilities).toMatchObject({
      deployment_mode: "cloud",
      auth_mode: "saas_auth",
      onboarding_dial_in_e164: "+14155550100",
      supported_languages: ["en", "es"],
    });
    const user = await send<UserSummary>("PATCH", "/api/v1/me", {
      display_name: "Alex C.",
      personal_phone_e164: null,
      voice_clone_enabled: false,
    });
    expect(user).toMatchObject({
      display_name: "Alex C.",
      personal_phone_e164: null,
      voice_clone_enabled: false,
    });
  });

  it("previews a self-hosted server when the page asks for it, and keeps the choice", async () => {
    const selfHosted = { deployment_mode: "self_host", auth_mode: "local_token" };
    window.location.hash = "#/app/login?auth=local_token";
    try {
      await expect(get<Capabilities>("/api/v1/capabilities")).resolves.toMatchObject(selfHosted);
      // The choice holds after the address moves on, and capabilities stay public signed out.
      window.location.hash = "#/app/login";
      await post("/api/v1/auth/logout");
      await expect(get<Capabilities>("/api/v1/capabilities")).resolves.toMatchObject(selfHosted);

      window.location.hash = "#/app/login?auth=saas_auth";
      await expect(get<Capabilities>("/api/v1/capabilities")).resolves.toMatchObject({
        deployment_mode: "cloud",
        auth_mode: "saas_auth",
      });
    } finally {
      window.location.hash = "";
    }
  });

  it("opens signed out when the page asks for it", async () => {
    window.location.hash = "#/?signedout=1";
    try {
      resetDemo();
      await expect(get("/api/v1/me")).rejects.toMatchObject({ status: 401 });
    } finally {
      window.location.hash = "";
      resetDemo();
    }
  });

  it("answers unknown routes with 404 and hands out copies of its state", async () => {
    await expect(get("/api/v1/nope")).rejects.toMatchObject({ status: 404, code: "not_found" });
    const first = await get<UserProfile>("/api/v1/profile");
    first.accounts.delta_skymiles = "changed";
    const second = await get<UserProfile>("/api/v1/profile");
    expect(second.accounts.delta_skymiles).toBe("9912345678");
  });

  it("approves well-formed device codes only", async () => {
    for (const user_code of ["ABCD-1234", "abcd1234", " wxyz-0000 "]) {
      await expect(post("/api/v1/auth/device/approve", { user_code })).resolves.toBeUndefined();
    }
    for (const user_code of ["EXPI-RED0", "nope"]) {
      await expect(post("/api/v1/auth/device/approve", { user_code })).rejects.toMatchObject({
        status: 404,
        code: "device_code_not_found",
      });
    }
  });
});

describe("calls", () => {
  it("lists every status, newest first, with one active and one queued call", async () => {
    const calls = await get<CallSummary[]>("/api/v1/calls?limit=50");
    expect(calls).toHaveLength(10);
    const withStatus = (status: string) => calls.filter((call) => call.status === status);
    expect(withStatus("active").map((call) => call.id)).toEqual(["call_live_delta"]);
    expect(withStatus("queued").map((call) => call.id)).toEqual(["call_queued_pharmacy"]);
    expect(new Set(calls.map((call) => call.status))).toEqual(
      new Set(["queued", "active", "completed", "failed"]),
    );
    const created = calls.map((call) => timeOf(call.created_at));
    expect(created).toEqual([...created].sort((a, b) => b - a));
    expect(calls.every((call) => call.fish_session_id)).toBe(true);
    await expect(get<CallSummary[]>("/api/v1/calls?limit=3")).resolves.toHaveLength(3);
  });

  it("shows the live call waiting on one question, and its transcript keeps growing", async () => {
    const before = await get<CallDetail>(HERO);
    expect(before.status).toBe("active");
    expect(before.duration_ms).toBeNull();
    const pending = before.consults.filter((consult) => consult.status === "pending");
    expect(pending).toHaveLength(1);
    expect(pending[0].id).toBe("req_live_fare");
    expect(timeOf(pending[0].expires_at)).toBeGreaterThan(NOW);
    expect(before.consults.filter((consult) => consult.status === "answered")).toHaveLength(1);

    pass(20_000);
    const after = await get<CallDetail>(HERO);
    expect(after.transcript.length).toBe(before.transcript.length + 2);
    expect(after.transcript.at(-1)?.text).toBe("No problem, take your time.");
  });

  it("carries on from a reply and wraps the call up with a recording", async () => {
    const text = "Take Sunday at 12:00 PM, no extra charge";
    await post("/api/v1/consults/req_live_fare/reply", { action: "reply", text });
    const answered = await get<CallDetail>(HERO);
    expect(answered.consults.find((consult) => consult.id === "req_live_fare")).toMatchObject({
      status: "answered",
      routed_to: "web_ui",
      reply_action: "reply",
      reply_text: text,
      answered_at: new Date(NOW).toISOString(),
    });
    await expect(
      post("/api/v1/consults/req_live_fare/reply", { action: "reply", text }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      post("/api/v1/consults/req_missing/reply", { action: "reply", text }),
    ).rejects.toMatchObject({ status: 404 });

    pass(3000);
    const speaking = await get<CallDetail>(HERO);
    expect(speaking.transcript.at(-1)?.text).toContain(text);
    expect(getDemoSpeaker("call_live_delta")).toBe("agent");

    pass(17_000);
    const done = await get<CallDetail>(HERO);
    expect(done.status).toBe("completed");
    expect(done.summary).toContain(text);
    expect(done.summary).toContain("GK7H2Q");
    expect(done.duration_ms).toBe(130_000 + 17_000);
    expect(done.analysis).toMatchObject({ outcome: "success" });
    expect(getDemoSpeaker("call_live_delta")).toBe("none");

    const recording = await get<CallRecordingResponse>(`${HERO}/recording`);
    expect(recording.status).toBe("ready");
    expect(recording.tracks.map((track) => track.role)).toEqual(["agent", "user"]);
    for (const track of recording.tracks) {
      expect(track.url).toMatch(/^blob:/);
      expect(track.duration_ms).toBe(done.duration_ms);
    }
  });

  it("hands the call over on a transfer, with a third recording track", async () => {
    await post("/api/v1/consults/req_live_fare/reply", { action: "transfer_to_owner", text: "" });
    pass(10_000);
    const ringing = await get<CallDetail>(HERO);
    expect(ringing.status).toBe("active");
    expect(ringing.transcript.slice(-3).map((turn) => turn.role)).toEqual([
      "tool",
      "tool",
      "human",
    ]);
    pass(4000);
    const done = await get<CallDetail>(HERO);
    expect(done.status).toBe("completed");
    expect(done.analysis).toMatchObject({ outcome: "transferred" });
    const recording = await get<CallRecordingResponse>(`${HERO}/recording`);
    expect(recording.tracks.map((track) => track.role)).toEqual(["agent", "user", "human"]);
  });

  it("says goodbye and hangs up when told to", async () => {
    await post("/api/v1/consults/req_live_fare/reply", { action: "hangup", text: "" });
    pass(5000);
    const done = await get<CallDetail>(HERO);
    expect(done.status).toBe("completed");
    expect(done.transcript.at(-1)?.role).toBe("agent");
  });

  it("times the question out when nobody answers", async () => {
    const before = await get<CallDetail>(HERO);
    const pending = before.consults.find((consult) => consult.id === "req_live_fare");
    const untilExpiry = timeOf(pending?.expires_at) - NOW;
    expect(untilExpiry).toBe(158_000);

    pass(untilExpiry + 1000);
    const expired = await get<CallDetail>(HERO);
    expect(expired.status).toBe("active");
    expect(expired.consults.find((consult) => consult.id === "req_live_fare")).toMatchObject({
      status: "timed_out",
      routed_to: "offline_fallback",
      reply_text: null,
    });
    // Eight lines of small talk, and no more, while the question was open.
    expect(expired.transcript.length).toBe(before.transcript.length + 8);

    pass(6000);
    const done = await get<CallDetail>(HERO);
    expect(done.status).toBe("completed");
    expect(done.transcript.at(-1)?.text).toContain("call you back");
    expect(done.analysis).toMatchObject({ outcome: "partial" });
  });

  it("lets a listener join an active call only", async () => {
    const grant = await post<CallListenResponse>(`${HERO}/listen`);
    expect(grant).toMatchObject({
      call_id: "call_live_delta",
      room_name: "call-call_live_delta",
      livekit_url: "wss://demo.invalid",
      token: "demo-listen-token",
      identity: "listener-web",
      expires_in_seconds: 600,
    });
    await expect(post("/api/v1/calls/call_xfinity_bill/listen")).rejects.toMatchObject({
      status: 409,
      code: "call_not_active",
    });
    await expect(post("/api/v1/calls/call_queued_pharmacy/listen")).rejects.toMatchObject({
      status: 409,
    });
  });

  it("ends the live call once", async () => {
    await expect(post(`${HERO}/end`)).resolves.toBeUndefined();
    const ended = await get<CallDetail>(HERO);
    expect(ended).toMatchObject({
      status: "completed",
      ended_at: new Date(NOW).toISOString(),
      duration_ms: 130_000,
    });
    expect(ended.summary).toContain("ended this call early");
    expect(ended.consults.some((consult) => consult.status === "pending")).toBe(false);
    await expect(post(`${HERO}/end`)).rejects.toMatchObject({ status: 409 });

    pass(60_000);
    const later = await get<CallDetail>(HERO);
    expect(later.transcript).toHaveLength(ended.transcript.length);
  });

  it("serves recordings for finished calls only", async () => {
    await expect(get(`${HERO}/recording`)).rejects.toMatchObject({
      status: 409,
      code: "recording_not_ready",
    });
    await expect(get("/api/v1/calls/call_queued_pharmacy/recording")).rejects.toMatchObject({
      status: 409,
    });
    await expect(
      get<CallRecordingResponse>("/api/v1/calls/call_failed_dmv/recording"),
    ).resolves.toEqual({ call_id: "call_failed_dmv", status: "unavailable", tracks: [] });
    const mom = await get<CallRecordingResponse>("/api/v1/calls/call_inbound_mom/recording");
    expect(mom.tracks.map((track) => track.role)).toEqual(["agent", "user", "human"]);
    await expect(get("/api/v1/calls/call_missing")).rejects.toMatchObject({
      status: 404,
      message: "That call was not found.",
    });
  });

  it("connects the queued pharmacy call after 20 seconds and finishes it 50 later", async () => {
    pass(19_000);
    await expect(get<CallDetail>("/api/v1/calls/call_queued_pharmacy")).resolves.toMatchObject({
      status: "queued",
      transcript: [],
    });
    pass(2000);
    await expect(get<CallDetail>("/api/v1/calls/call_queued_pharmacy")).resolves.toMatchObject({
      status: "active",
    });
    pass(50_000);
    const done = await get<CallDetail>("/api/v1/calls/call_queued_pharmacy");
    expect(done.status).toBe("completed");
    expect(done.transcript).toHaveLength(8);
    expect(done.summary).toContain("3:00 PM");
  });

  it("places a new call: queued, then active, then completed", async () => {
    const brief = "Ask whether they are open on Sunday.";
    await expect(
      post("/api/v1/calls", { to_e164: "415-555-0123", brief_markdown: brief }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      post("/api/v1/calls", { to_e164: "+14155550123", brief_markdown: "  " }),
    ).rejects.toMatchObject({ status: 400 });

    const created = await post<CreateCallResponse>("/api/v1/calls", {
      to_e164: "+14155550123",
      brief_markdown: brief,
      voice_mode: "assistant",
    });
    expect(created).toMatchObject({ status: "queued", used_cloned_voice: false });

    const calls = await get<CallSummary[]>("/api/v1/calls");
    expect(calls).toHaveLength(11);
    expect(calls[0]).toMatchObject({
      id: created.call_id,
      status: "queued",
      purpose: "mission",
      counterparty_e164: "+14155550123",
    });

    pass(5000);
    const active = await get<CallDetail>(`/api/v1/calls/${created.call_id}`);
    expect(active.status).toBe("active");
    expect(active.brief_markdown).toBe(brief);
    expect(active.transcript).toHaveLength(1);

    pass(55_000);
    const done = await get<CallDetail>(`/api/v1/calls/${created.call_id}`);
    expect(done.status).toBe("completed");
    expect(done.transcript).toHaveLength(8);
    expect(done.transcript[1].text).toContain("on behalf of Alex");
    expect(done.duration_ms).toBe(44_000);
    expect(done.summary).toBeTruthy();
  });

  it("tells who is speaking from the latest turn", async () => {
    // The last seeded line ended a few seconds ago.
    expect(getDemoSpeaker("call_live_delta")).toBe("none");
    pass(9500);
    expect(getDemoSpeaker("call_live_delta")).toBe("agent");
    expect(getDemoSpeaker(undefined)).toBe("agent");
    pass(9000);
    expect(getDemoSpeaker("call_live_delta")).toBe("caller");
    pass(5000);
    expect(getDemoSpeaker("call_live_delta")).toBe("none");
    expect(getDemoSpeaker("call_xfinity_bill")).toBe("none");
    expect(getDemoSpeaker("call_missing")).toBe("none");
  });
});

describe("numbers", () => {
  const search = (query: string) =>
    get<AvailablePhoneNumber[]>(`/api/v1/numbers/available?country=US&${query}`);

  it("searches fictional numbers by area code and digits", async () => {
    const owned = (await get<PhoneNumber[]>("/api/v1/numbers")).map((number) => number.e164);
    const found = await search("area_code=415");
    expect(found).toHaveLength(8);
    expect(new Set(found.map((number) => number.e164)).size).toBe(8);
    for (const number of found) {
      expect(number.e164).toMatch(/^\+141555501\d\d$/);
      expect(number).toMatchObject({ locality: "San Francisco", region: "CA" });
      expect(owned).not.toContain(number.e164);
    }
    await expect(search("area_code=415")).resolves.toEqual(found);
    await expect(search("")).resolves.toEqual(found);

    const unknown = await search("area_code=907");
    expect(unknown).toHaveLength(8);
    expect(unknown[0]).toMatchObject({ locality: null, region: null });

    const filtered = await search("area_code=212&contains=0142");
    expect(filtered.map((number) => number.e164)).toEqual(["+12125550142"]);
    await expect(search("area_code=212&contains=999")).resolves.toEqual([]);
    // Numbers already on the account are never offered.
    await expect(search("area_code=212&contains=0147")).resolves.toEqual([]);

    for (const bad of ["41", "4155", "abc"]) {
      await expect(search(`area_code=${bad}`)).rejects.toMatchObject({
        status: 400,
        code: "invalid_area_code",
      });
    }
  });

  it("adds a purchased number and removes a released one", async () => {
    const [first] = await search("area_code=305");
    const bought = await post<PhoneNumber>("/api/v1/numbers", {
      phone_number: first.e164,
      label: "Miami office",
    });
    expect(bought).toMatchObject({
      e164: first.e164,
      area_code: "305",
      label: "Miami office",
      status: "active",
      created_at: new Date(NOW).toISOString(),
    });
    await expect(get<PhoneNumber[]>("/api/v1/numbers")).resolves.toHaveLength(3);
    await expect(
      post("/api/v1/numbers", { phone_number: first.e164, label: null }),
    ).rejects.toMatchObject({ status: 409 });
    const again = await search("area_code=305");
    expect(again).toHaveLength(8);
    expect(again.map((number) => number.e164)).not.toContain(first.e164);

    await expect(send("DELETE", `/api/v1/numbers/${bought.id}`)).resolves.toBeUndefined();
    const left = await get<PhoneNumber[]>("/api/v1/numbers");
    expect(left.map((number) => number.id)).not.toContain(bought.id);
    await expect(send("DELETE", `/api/v1/numbers/${bought.id}`)).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("profile and inbound rules", () => {
  it("merges profile patches: null clears, and null removes an account", async () => {
    const before = await get<UserProfile>("/api/v1/profile");
    expect(before).toMatchObject({ full_name: "Alex Chen", ssn_last4: "4829", zip_code: "94104" });

    const patched = await send<UserProfile>("PATCH", "/api/v1/profile", {
      ssn_last4: null,
      city: "Oakland",
      preferred_language: "es",
      accounts: { insurance_member_id: null, costco_member: "1118 2200 4567" },
    });
    expect(patched.ssn_last4).toBeNull();
    expect(patched.city).toBe("Oakland");
    expect(patched.preferred_language).toBe("es");
    expect(patched.full_name).toBe("Alex Chen");
    expect(patched.accounts).toEqual({
      delta_skymiles: "9912345678",
      xfinity_account: "8155 30 004 1187342",
      costco_member: "1118 2200 4567",
    });
    await expect(get<UserProfile>("/api/v1/profile")).resolves.toEqual(patched);
  });

  it("round-trips the inbound rules", async () => {
    const context = await get<InboundContext>("/api/v1/inbound-context");
    expect(context.vip_contacts.map((contact) => contact.name)).toEqual([
      "Mom",
      "Dr. Patel's office",
      "Jordan (landlord)",
      "Maya Chen",
    ]);
    expect(context.vip_contacts[1].ring_through).toBe(false);

    const next: InboundContext = {
      dnd_enabled: true,
      custom_greeting_note: null,
      vip_contacts: [
        { ...context.vip_contacts[1], ring_through: true },
        { name: "Sam", phone_e164: "+14155550155", notes: null, ring_through: false },
      ],
    };
    await expect(send<InboundContext>("PUT", "/api/v1/inbound-context", next)).resolves.toEqual(
      next,
    );
    await expect(get<InboundContext>("/api/v1/inbound-context")).resolves.toEqual(next);
    await expect(get("/api/v1/presence")).resolves.toEqual({
      web_online: true,
      cli_interactive_online: false,
      cli_daemon_online: true,
    });
  });
});

describe("onboarding", () => {
  const start = (body: Record<string, unknown>) =>
    post<OnboardingStartResponse>("/api/v1/onboarding/start", body);

  function listen(id: string) {
    const events: OnboardingSseEvent[] = [];
    const stream = openDemoEventStream(`/api/v1/onboarding/${id}/events`, (event) => {
      events.push(event as OnboardingSseEvent);
    });
    return { events, stream, types: () => events.map((event) => event.type) };
  }

  function upload(onboardingId?: string): Promise<VoiceUploadResponse> {
    const form = new FormData();
    form.append("audio", new Blob(["voice"], { type: "audio/wav" }), "voice.wav");
    if (onboardingId) form.append("onboarding_id", onboardingId);
    return handleDemoRequest<VoiceUploadResponse>("/api/v1/onboarding/voice/upload", {
      method: "POST",
      body: form,
    });
  }

  it("starts each mode with what that mode needs", async () => {
    const web = await start({ mode: "web_dial_in" });
    expect(web).toMatchObject({
      onboarding_id: "onb_demo_1",
      mode: "web_dial_in",
      livekit_url: "wss://demo.invalid",
      livekit_token: "demo-onboarding-token",
      dial_in_number: null,
      pairing_code: null,
    });
    expect(web.fish_session_id).toBeTruthy();

    await expect(start({ mode: "user_calls_ai" })).resolves.toMatchObject({
      onboarding_id: "onb_demo_2",
      dial_in_number: "+14155550100",
      pairing_code: "482913",
      livekit_url: null,
      livekit_token: null,
    });

    await expect(start({ mode: "ai_calls_user" })).rejects.toMatchObject({ status: 400 });
    await expect(start({ mode: "ai_calls_user", phone_e164: "555" })).rejects.toMatchObject({
      status: 400,
    });
    const phone = await start({ mode: "ai_calls_user", phone_e164: "+14155550199" });
    expect(phone).toMatchObject({ livekit_url: null, dial_in_number: null, pairing_code: null });
    expect(phone.fish_session_id).toBeTruthy();

    await expect(start({ mode: "manual", language: "es" })).resolves.toEqual({
      onboarding_id: "onb_demo_4",
      mode: "manual",
      fish_session_id: null,
      livekit_url: null,
      livekit_token: null,
      dial_in_number: null,
      pairing_code: null,
    });
    await expect(start({ mode: "carrier_pigeon" })).rejects.toMatchObject({ status: 400 });
    await expect(get("/api/v1/onboarding/onb_missing")).rejects.toMatchObject({ status: 404 });
  });

  it("streams a browser setup in order, in step with the status endpoint", async () => {
    const { onboarding_id: id } = await start({ mode: "web_dial_in" });
    const status = () => get<OnboardingSessionStatus>(`/api/v1/onboarding/${id}`);
    const { events, types } = listen(id);
    expect(types()).toEqual(["snapshot"]);
    expect(events[0]).toMatchObject({ onboarding_id: id, voice_clone_status: "none" });

    pass(3000);
    expect(events[1]).toEqual({
      type: "profile_updated",
      onboarding_id: id,
      fields: ["full_name", "preferred_name"],
      voice_clone_consent: false,
    });
    pass(3000);
    expect(events[2]).toMatchObject({ fields: ["dob", "zip_code"], voice_clone_consent: false });
    await expect(status()).resolves.toMatchObject({ voice_clone_consent: false });
    pass(3000);
    expect(events[3]).toMatchObject({
      fields: ["callback_phone", "email"],
      voice_clone_consent: true,
    });
    await expect(status()).resolves.toMatchObject({
      voice_clone_consent: true,
      voice_clone_status: "none",
    });

    pass(3000);
    expect(types().at(-1)).toBe("voice_clone_pending");
    await expect(status()).resolves.toMatchObject({ voice_clone_status: "pending" });

    pass(5000);
    expect(events.at(-1)).toEqual({
      type: "voice_clone_ready",
      onboarding_id: id,
      voice_id: "voice_alex_7f3a91c2",
    });
    await expect(status()).resolves.toMatchObject({
      voice_clone_status: "ready",
      voice_id: "voice_alex_7f3a91c2",
      sample_en_url: null,
    });

    pass(3000);
    expect(types()).toEqual([
      "snapshot",
      "profile_updated",
      "profile_updated",
      "profile_updated",
      "voice_clone_pending",
      "voice_clone_ready",
      "samples_ready",
    ]);
    const samples = events.at(-1) as Extract<OnboardingSseEvent, { type: "samples_ready" }>;
    expect(samples.en_url).toMatch(/^blob:/);
    expect(samples.es_url).toMatch(/^blob:/);
    await expect(status()).resolves.toMatchObject({
      sample_en_url: samples.en_url,
      sample_es_url: samples.es_url,
    });

    pass(60_000);
    expect(events).toHaveLength(7);
    // A stream opened late starts from a snapshot of where things stand.
    const late = listen(id);
    expect(late.events).toEqual([{ type: "snapshot", ...(await status()) }]);
  });

  it("stops sending events once the stream is closed", async () => {
    const { onboarding_id: id } = await start({ mode: "user_calls_ai" });
    const { events, stream } = listen(id);
    pass(10_000);
    expect(events).toHaveLength(4);
    stream.close();
    pass(30_000);
    expect(events).toHaveLength(4);
  });

  it("waits for an upload in manual mode, then clones from the upload", async () => {
    const { onboarding_id: id } = await start({ mode: "manual" });
    const { types } = listen(id);
    pass(30_000);
    expect(types()).toEqual(["snapshot"]);
    await expect(get<OnboardingSamplesResponse>(`/api/v1/onboarding/${id}/samples`)).resolves
      .toMatchObject({ voice_clone_status: "none", en_url: null, es_url: null });

    await expect(upload(id)).resolves.toEqual({
      onboarding_id: id,
      voice_id: "voice_alex_7f3a91c2",
      voice_clone_status: "pending",
      en_url: null,
      es_url: null,
    });
    expect(types()).toEqual(["snapshot"]);
    pass(1000);
    expect(types()).toEqual(["snapshot", "voice_clone_pending"]);
    pass(4000);
    expect(types().at(-1)).toBe("voice_clone_ready");

    // A second listener joins after the upload: its clock still runs from the upload.
    const late = listen(id);
    expect(late.events[0]).toMatchObject({ type: "snapshot", voice_clone_status: "ready" });
    pass(3000);
    expect(late.types()).toEqual(["snapshot", "samples_ready"]);
    expect(types()).toEqual([
      "snapshot",
      "voice_clone_pending",
      "voice_clone_ready",
      "samples_ready",
    ]);
  });

  it("rejects an upload with no audio and starts a session when none was given", async () => {
    await expect(
      handleDemoRequest("/api/v1/onboarding/voice/upload", {
        method: "POST",
        body: new FormData(),
      }),
    ).rejects.toMatchObject({ status: 400 });
    const uploaded = await upload();
    expect(uploaded.onboarding_id).toBe("onb_demo_1");
    await expect(
      get<OnboardingSessionStatus>(`/api/v1/onboarding/${uploaded.onboarding_id}`),
    ).resolves.toMatchObject({ mode: "manual", voice_clone_status: "pending" });
  });

  it("serves the samples of the current voice and of a finished session", async () => {
    const current = await get<OnboardingSamplesResponse>("/api/v1/onboarding/current/samples");
    expect(current).toMatchObject({
      onboarding_id: "current",
      voice_clone_status: "ready",
      voice_id: "voice_alex_7f3a91c2",
      scenario: "Booking a table for four on Friday at 7:30 PM",
    });
    expect(current.en_url).toMatch(/^blob:/);
    expect(current.es_url).toMatch(/^blob:/);

    const { onboarding_id: id } = await start({ mode: "web_dial_in" });
    pass(17_000);
    await expect(get<OnboardingSamplesResponse>(`/api/v1/onboarding/${id}/samples`)).resolves
      .toMatchObject({ voice_clone_status: "ready", en_url: current.en_url });
    await expect(get("/api/v1/onboarding/onb_missing/samples")).rejects.toMatchObject({
      status: 404,
    });
  });

  it("runs a phone test call: queued, active after 3 seconds, done 25 later", async () => {
    const test = await post<TestCallPhoneResponse>("/api/v1/onboarding/test-call/phone", {});
    expect(test).toMatchObject({ to_e164: "+14155550199", used_cloned_voice: true });
    const detail = () => get<CallDetail>(`/api/v1/calls/${test.call_id}`);
    await expect(detail()).resolves.toMatchObject({
      status: "queued",
      purpose: "self_test",
      direction: "outbound",
    });
    pass(3000);
    await expect(detail()).resolves.toMatchObject({ status: "active" });
    pass(25_000);
    await expect(detail()).resolves.toMatchObject({ status: "completed", duration_ms: 28_000 });

    await send("PATCH", "/api/v1/me", { personal_phone_e164: null });
    await expect(post("/api/v1/onboarding/test-call/phone", {})).rejects.toMatchObject({
      status: 400,
    });
  });

  it("runs a browser test call that is active at once and done after a minute", async () => {
    const test = await post<TestCallWebResponse>("/api/v1/onboarding/test-call/web", {
      voice_mode: "assistant",
    });
    expect(test).toMatchObject({
      livekit_url: "wss://demo.invalid",
      livekit_token: "demo-selftest-token",
      used_cloned_voice: false,
    });
    const detail = () => get<CallDetail>(`/api/v1/calls/${test.call_id}`);
    await expect(detail()).resolves.toMatchObject({
      status: "active",
      purpose: "self_test",
      direction: "web_dial_in",
      counterparty_e164: null,
    });
    pass(60_000);
    await expect(detail()).resolves.toMatchObject({ status: "completed" });
  });
});

describe("seed data", () => {
  const state = createDemoState(NOW);
  const call = (id: string) => state.calls.find((item) => item.id === id) as CallDetail;

  it("is English and Spanish only, with nothing that should not be on screen", () => {
    const text = JSON.stringify(state);
    expect(text).not.toMatch(/[\u2E80-\u9FFF]/);
    expect(text).not.toContain("Live 3");
  });

  it("is the same on every load", () => {
    expect(createDemoState(NOW)).toEqual(state);
  });

  it("uses fictional phone numbers, apart from three public toll-free lines", () => {
    const publicLines = ["+18005550142", "+18005550188", "+18005550133"];
    const numbers = JSON.stringify(state).match(/\+1\d{10}/g) ?? [];
    expect(numbers.length).toBeGreaterThan(10);
    for (const number of numbers) {
      if (!publicLines.includes(number)) expect(number).toMatch(/^\+1\d{3}55501\d\d$/);
    }
  });

  it("gives every turn a place on the clock, back to back", () => {
    for (const item of state.calls) {
      const createdAt = timeOf(item.created_at);
      let cursor = createdAt;
      for (const turn of item.transcript) {
        expect(timeOf(turn.started_at)).toBeGreaterThanOrEqual(cursor);
        expect(timeOf(turn.ended_at) - timeOf(turn.started_at)).toBeGreaterThanOrEqual(1200);
        cursor = timeOf(turn.ended_at);
      }
      if (item.status === "completed") {
        expect(timeOf(item.transcript[0].started_at)).toBe(createdAt);
        expect(item.duration_ms).toBe(cursor - createdAt);
        expect(timeOf(item.ended_at)).toBe(cursor);
      }
    }
  });

  it("matches the story of each call", () => {
    const seconds = (id: string) => Math.round((call(id).duration_ms ?? 0) / 1000);
    expect(seconds("call_xfinity_bill")).toBe(190);
    expect(seconds("call_dentist_reschedule")).toBe(110);
    expect(seconds("call_inbound_mom")).toBeGreaterThan(40);
    expect(seconds("call_inbound_mom")).toBeLessThan(60);
    expect(seconds("call_taqueria_es")).toBeGreaterThan(80);
    expect(seconds("call_taqueria_es")).toBeLessThan(100);

    expect(call("call_xfinity_bill").transcript.length).toBeGreaterThanOrEqual(14);
    expect(call("call_live_delta").transcript.length).toBeGreaterThanOrEqual(14);
    expect(call("call_taqueria_es").language).toBe("es");
    expect(call("call_failed_dmv")).toMatchObject({
      status: "failed",
      duration_ms: null,
      transcript: [],
    });
    expect(call("call_inbound_mom").analysis).toMatchObject({ outcome: "transferred" });
    const humanTurns = call("call_inbound_mom").transcript.filter((turn) => turn.role === "human");
    expect(humanTurns).toHaveLength(2);
    expect(call("call_inbound_spam").analysis).toMatchObject({ outcome: "screened" });
    expect(call("call_self_test")).toMatchObject({
      direction: "web_dial_in",
      purpose: "self_test",
      counterparty_e164: null,
    });

    const words = (call("call_live_delta").brief_markdown ?? "").split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(250);
    expect(words).toBeLessThanOrEqual(400);
  });

  it("pins each consult to the moment it was asked", () => {
    const hero = call("call_live_delta");
    const [skymiles, fare] = hero.consults;
    expect(timeOf(skymiles.created_at) - timeOf(hero.created_at)).toBe(55_000);
    expect(timeOf(skymiles.answered_at) - timeOf(skymiles.created_at)).toBe(9000);
    expect(skymiles).toMatchObject({ status: "answered", routed_to: "daemon_cli" });
    expect(NOW - timeOf(fare.created_at)).toBe(22_000);
    expect(timeOf(fare.expires_at) - timeOf(fare.created_at)).toBe(180_000);

    const [lock] = call("call_xfinity_bill").consults;
    expect(lock).toMatchObject({ status: "answered", routed_to: "web_ui", reply_action: "reply" });
    expect(timeOf(lock.answered_at) - timeOf(lock.created_at)).toBe(14_000);

    expect(call("call_inbound_courier").consults).toMatchObject([
      { status: "timed_out", routed_to: "offline_fallback", reply_action: null, reply_text: null },
    ]);
  });
});

describe("hosted sign-in return leg", () => {
  it("opens the sample account for any code and refuses an expired one", async () => {
    await handleDemoRequest("/api/v1/auth/logout", { method: "POST" });
    const post = (body: object) =>
      handleDemoRequest("/api/v1/auth/oauth/callback", {
        method: "POST",
        body: JSON.stringify(body),
      });

    await expect(post({ code: "expired", state: "s" })).rejects.toMatchObject({ status: 400 });
    await expect(post({ code: "abc" })).rejects.toMatchObject({ status: 400 });
    await expect(handleDemoRequest("/api/v1/me")).rejects.toMatchObject({ status: 401 });

    await expect(post({ code: "abc", state: "s" })).resolves.toMatchObject({
      email: "alex@example.com",
      return_to: "/app",
    });
    await expect(handleDemoRequest("/api/v1/me")).resolves.toMatchObject({
      user: { email: "alex@example.com" },
    });
  });
});
