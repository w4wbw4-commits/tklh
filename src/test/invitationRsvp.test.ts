import { describe, expect, it } from "vitest";
import { evaluateRsvp, type Rsvp } from "@/lib/invitations/store";
import { INVITATION_TEMPLATES } from "@/lib/invitations/templates";

const inv = { id: "inv1", rsvpEnabled: true, maxGuests: 10 };
const r = (name: string, seats: number, phone = "", status: Rsvp["status"] = "confirmed"): Rsvp =>
  ({ id: name, invitationId: "inv1", guestName: name, phone, status, seats, note: "", createdAt: "" });

describe("invitation RSVP rules", () => {
  it("accepts a reply that fits within the guest cap", () => {
    expect(evaluateRsvp(inv, [r("a", 8)], { guestName: "b", phone: "", status: "confirmed", seats: 2 }).ok).toBe(true);
  });
  it("rejects a reply that would exceed the guest cap", () => {
    const res = evaluateRsvp(inv, [r("a", 9)], { guestName: "b", phone: "", status: "confirmed", seats: 2 });
    expect(res).toEqual({ ok: false, reason: "full" });
  });
  it("a declined reply is always accepted even when full", () => {
    expect(evaluateRsvp(inv, [r("a", 10)], { guestName: "b", phone: "", status: "declined", seats: 3 }).ok).toBe(true);
  });
  it("a named link cannot confirm more seats than it was given", () => {
    expect(evaluateRsvp(inv, [], { guestName: "b", phone: "", status: "confirmed", seats: 3 }, 2)).toEqual({ ok: false, reason: "seat_limit" });
  });
  it("changing a reply with the same phone replaces it instead of doubling", () => {
    const res = evaluateRsvp(inv, [r("a", 6, "0551234567")], { guestName: "a", phone: "+966551234567", status: "confirmed", seats: 10 });
    expect(res.ok && res.rsvp.id).toBe("a");
  });
  it("rejects replies when RSVP is turned off", () => {
    expect(evaluateRsvp({ ...inv, rsvpEnabled: false }, [], { guestName: "b", phone: "", status: "confirmed", seats: 1 })).toEqual({ ok: false, reason: "closed" });
  });
  it("ships 15 reference-inspired and 4 Saudi templates", () => {
    expect(INVITATION_TEMPLATES).toHaveLength(19);
    expect(INVITATION_TEMPLATES.filter((t) => t.saudi)).toHaveLength(4);
  });
});
