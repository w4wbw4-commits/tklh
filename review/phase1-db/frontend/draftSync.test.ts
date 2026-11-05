import { describe, expect, it, vi } from "vitest";
import { createAutosaver, resolveDraft, type LocalDraft, type ServerDraft } from "./draftSync";

const studio = { v: 2, items: [{ id: "sofa-1", x: 1 }] };
const local = (payload: object, baseVersion: number | null = null): LocalDraft =>
  ({ payload: payload as never, baseVersion, clientUpdatedAt: "2026-11-05T10:00:00Z", clientRequestId: "r1" });
const server = (payload: object, version = 3): ServerDraft =>
  ({ payload: payload as never, version, clientUpdatedAt: "2026-11-05T09:00:00Z" });

describe("resolveDraft", () => {
  it("nothing anywhere", () => expect(resolveDraft(null, null).kind).toBe("nothing"));
  it("guest draft, empty account -> migrated to server", () =>
    expect(resolveDraft(local({ step: 2, studio }), null).kind).toBe("push-local"));
  it("second device with no local copy -> server draft incl. Studio V2", () => {
    const r = resolveDraft(null, server({ step: 4, studio }));
    expect(r.kind).toBe("use-server");
    expect(r.kind === "use-server" && (r.draft.payload.studio as typeof studio).v).toBe(2);
  });
  it("identical content -> server (keeps version)", () =>
    expect(resolveDraft(local({ step: 1 }), server({ step: 1 })).kind).toBe("use-server"));
  it("local edits on top of current server version -> push", () =>
    expect(resolveDraft(local({ step: 5 }, 3), server({ step: 4 }, 3)).kind).toBe("push-local"));
  it("guest draft vs different account draft -> ask, never discard", () =>
    expect(resolveDraft(local({ step: 2 }), server({ step: 6 })).kind).toBe("ask-user"));
  it("stale local base -> ask", () =>
    expect(resolveDraft(local({ step: 2 }, 1), server({ step: 6 }, 3)).kind).toBe("ask-user"));
});

describe("createAutosaver", () => {
  it("coalesces rapid edits into one save of the latest value after 1.5s", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const a = createAutosaver<number>(save);
    a.schedule(1); a.schedule(2); a.schedule(3);
    await vi.advanceTimersByTimeAsync(1499);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(3);
    vi.useRealTimers();
  });
  it("never runs two saves concurrently and keeps the newest edit", async () => {
    vi.useFakeTimers();
    let release!: () => void; let active = 0, maxActive = 0;
    const save = vi.fn(() => { active++; maxActive = Math.max(maxActive, active);
      return new Promise<void>((r) => { release = () => { active--; r(); }; }); });
    const a = createAutosaver<number>(save, 100);
    a.schedule(1); await vi.advanceTimersByTimeAsync(100);
    a.schedule(2); await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(1);
    release(); await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenLastCalledWith(2);
    release(); expect(maxActive).toBe(1);
    vi.useRealTimers();
  });
  it("flush saves immediately (e.g. before submit)", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const a = createAutosaver<number>(save, 10_000);
    a.schedule(7); await a.flush();
    expect(save).toHaveBeenCalledWith(7);
  });
});
