import { describe, expect, it } from "vitest";
import { rsvpFromTemplate, replacePairs, frameData } from "@/lib/invitations/reference";
import { blankInvitation, evaluateRsvp } from "@/lib/invitations/store";
import { INVITATION_TEMPLATES } from "@/lib/invitations/templates";
import { REFERENCE_TEMPLATES } from "@/lib/invitations/referenceManifest";

describe("imported invitation designs", () => {
  it("links all 15 reference designs and keeps the 4 Saudi designs", () => {
    const imported = INVITATION_TEMPLATES.filter((t) => t.ref);
    expect(imported).toHaveLength(15);
    imported.forEach((t) => expect(REFERENCE_TEMPLATES[t.ref!]).toBeDefined());
    expect(INVITATION_TEMPLATES.filter((t) => t.saudi && !t.ref)).toHaveLength(4);
  });

  it("a guest coming with a partner and two children takes 4 seats", () => {
    const r = rsvpFromTemplate({ name: "خالد", come: "yes", plus: "منى", kid: ["سارة 5", "علي 3"], at: "x" });
    expect(r).toMatchObject({ guestName: "خالد", status: "confirmed", seats: 4 });
  });

  it("'no' is a decline and 'later' takes no seats", () => {
    expect(rsvpFromTemplate({ name: "a", come: "no" })).toMatchObject({ status: "declined", seats: 0 });
    expect(rsvpFromTemplate({ name: "a", come: "later", plus: "b" })).toMatchObject({ status: "maybe", seats: 0 });
  });

  it("a reply that would pass the seat cap is refused", () => {
    const inv = { id: "i", rsvpEnabled: true, maxGuests: 3 };
    expect(evaluateRsvp(inv, [], rsvpFromTemplate({ name: "a", come: "yes", plus: "b", kid: ["c", "d"] }))).toEqual({ ok: false, reason: "full" });
  });

  it("a named link for 2 refuses a reply for 3", () => {
    const inv = { id: "i", rsvpEnabled: true, maxGuests: null };
    expect(evaluateRsvp(inv, [], rsvpFromTemplate({ name: "a", come: "yes", plus: "b", kid: ["c"] }), 2)).toEqual({ ok: false, reason: "seat_limit" });
  });

  it("customer names replace the design's sample names; untouched design stays original", () => {
    const inv = blankInvitation("white-swan");
    expect(replacePairs(inv)).toEqual([]);
    expect(replacePairs({ ...inv, name1: "نورة", name2: "سعود" })).toEqual([
      { from: "Maria", to: "نورة" }, { from: "Victor", to: "سعود" },
    ]);
  });

  it("date and time set the design's event start and a 4 hour end", () => {
    const d = frameData({ ...blankInvitation("white-swan"), date: "2027-05-01", time: "21:30" }, "guest");
    expect(d.event.start).toBe("2027-05-01T21:30:00");
    expect(d.event.end).toBe("2027-05-02T01:30:00");
  });
});
