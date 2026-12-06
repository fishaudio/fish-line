import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../lib/api";
import { fetchProfile, type UserProfile } from "../../lib/api";
import { enterDemo, leaveDemo, renderWithProviders } from "../../test/render";
import { ProfilePage } from "./ProfilePage";

beforeEach(() => enterDemo("/profile"));
afterEach(() => {
  vi.restoreAllMocks();
  leaveDemo();
});

describe("Profile vault on a server without notes", () => {
  it("hides Notes instead of accepting text the server would drop", async () => {
    const { notes: _notes, ...withoutNotes } = await fetchProfile();
    const stored: UserProfile = withoutNotes;
    vi.spyOn(api, "fetchProfile").mockImplementation(async () => structuredClone(stored));
    const patch = vi
      .spyOn(api, "patchProfile")
      .mockImplementation(async (change) => ({ ...structuredClone(stored), ...change }) as UserProfile);

    renderWithProviders(<ProfilePage />);
    await screen.findByLabelText("Full legal name");
    expect(screen.queryByRole("textbox", { name: "Notes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Notes" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Preferred name"), { target: { value: "Al" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    expect(patch.mock.calls[0][0]).toEqual({ preferred_name: "Al" });
  });

  it("shows Notes when the server returns the field, even empty", async () => {
    const stored: UserProfile = { ...(await fetchProfile()), notes: null };
    vi.spyOn(api, "fetchProfile").mockImplementation(async () => structuredClone(stored));

    renderWithProviders(<ProfilePage />);
    expect(await screen.findByRole("textbox", { name: "Notes" })).toHaveValue("");
  });
});
