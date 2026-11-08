// bun test review/remaining/tests/unit
import { describe, expect, test } from "bun:test";
import { MockEmailProvider, runOnce, type OutboxRow } from "../../functions/_shared/outboxCore";
import { KNOWN_TEMPLATES, render } from "../../functions/_shared/emailTemplates";
import { checkHead, objectPath, sniff } from "../../app-overlay/src/lib/uploads/validateUpload";

const row = (over: Partial<OutboxRow> = {}): OutboxRow => ({ id: crypto.randomUUID(), channel: "email", recipient_user: "u1", recipient_role: "customer", template: "booking_confirmed", payload: { booking_id: "abcdef12-0000", event_date: "2031-07-08" }, attempts: 1, ...over });
function deps(rows: OutboxRow[], email = new MockEmailProvider(), contact: string | null = "c1@test.invalid") {
  const log = { complete: [] as string[], fail: [] as [string, string][] };
  return { log, email, d: {
    claim: async () => rows.splice(0),
    complete: async (id: string) => { log.complete.push(id); },
    fail: async (id: string, e: string) => { log.fail.push([id, e]); return "failed"; },
    recipient: async () => ({ email: contact, display_name: "عميل", lang: "ar" }),
    email,
  } };
}

describe("templates", () => {
  test("every booking event has Arabic RTL and English copies", () => {
    for (const t of KNOWN_TEMPLATES) {
      const ar = render(t, "ar", { booking_id: "x", event_date: "2031-01-01", amount: 1 })!;
      const en = render(t, "en", { booking_id: "x", event_date: "2031-01-01", amount: 1 })!;
      expect(ar.html).toContain('dir="rtl"'); expect(en.html).toContain('dir="ltr"');
      expect(ar.subject.length).toBeGreaterThan(3); expect(en.subject.length).toBeGreaterThan(3);
    }
  });
  test("payload values are escaped (no HTML injection)", () => {
    expect(render("booking_confirmed", "ar", { booking_id: "x", event_date: "<script>x</script>" })!.html).not.toContain("<script>");
  });
  test("every template the database queues has a copy", () => {
    const queued = ["booking_pending","booking_confirmed","booking_rejected","booking_cancelled","booking_completed","booking_reassigned","booking_reassigned_away",
      "payment_received","payment_released","refund_requested","refund_approved","refund_completed","refund_failed","refund_voided"];
    for (const t of queued) expect(KNOWN_TEMPLATES).toContain(t);
  });
  test("unknown template → null (never guessed)", () => expect(render("nope", "ar", {})).toBeNull());
});

describe("worker", () => {
  test("email sent once and completed", async () => {
    const { d, log, email } = deps([row()]);
    const s = await runOnce(d);
    expect(s.sent).toBe(1); expect(email.sent).toHaveLength(1); expect(log.complete).toHaveLength(1);
    expect(email.sent[0].idempotencyKey).toMatch(/^outbox-/);
  });
  test("provider outage → fail recorded (retry later), message text scrubbed", async () => {
    const { d, log } = deps([row()], new MockEmailProvider({ failTimes: 1 }));
    const s = await runOnce(d);
    expect(s.failed).toBe(1); expect(log.fail[0][1]).toStartWith("retryable:"); expect(log.fail[0][1]).not.toContain("@");
  });
  test("crash after send, before complete → redelivery deduped by the provider key", async () => {
    const email = new MockEmailProvider(); const r = row();
    await email.send({ to: "c1@test.invalid", subject: "s", html: "h", text: "t", idempotencyKey: `outbox-${r.id}` });
    const { d } = deps([r], email);
    await runOnce(d);
    expect(email.sent).toHaveLength(1);
  });
  test("no contact e-mail → failed as no_contact_email, nothing sent", async () => {
    const { d, log, email } = deps([row()], new MockEmailProvider(), null);
    await runOnce(d); expect(email.sent).toHaveLength(0); expect(log.fail[0][1]).toBe("no_contact_email");
  });
  test("in-app rows are completed without sending e-mail", async () => {
    const { d, email, log } = deps([row({ channel: "in_app" })]);
    await runOnce(d); expect(email.sent).toHaveLength(0); expect(log.complete).toHaveLength(1);
  });
  test("unknown template fails instead of sending a generic mail", async () => {
    const { d, email, log } = deps([row({ template: "mystery" })]);
    await runOnce(d); expect(email.sent).toHaveLength(0); expect(log.fail[0][1]).toBe("unknown_template:mystery");
  });
});

const bytes = (...xs: (number | string)[]) => new Uint8Array(xs.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));
describe("upload check", () => {
  const PDF = bytes("%PDF-1.7"), JPG = bytes(0xff, 0xd8, 0xff, 0xe0), PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), HTML = bytes("<html>");
  test("magic bytes", () => { expect(sniff(PDF)).toBe("pdf"); expect(sniff(JPG)).toBe("jpeg"); expect(sniff(PNG)).toBe("png"); expect(sniff(HTML)).toBeNull(); });
  test("a real PDF document passes", () => expect(checkHead("cr.pdf", 1000, PDF, "document")).toBeNull());
  test("HTML renamed to .pdf is refused", () => expect(checkHead("cr.pdf", 1000, HTML, "document")).toBe("content"));
  test("SVG is never accepted", () => expect(checkHead("logo.svg", 1000, bytes("<svg"), "image")).toBe("extension"));
  test("PNG named .jpg is refused (mismatch)", () => expect(checkHead("a.jpg", 1000, PNG, "image")).toBe("mismatch"));
  test("11 MB document refused", () => expect(checkHead("a.pdf", 11 * 1024 * 1024, PDF, "document")).toBe("too_large"));
  test("empty file refused", () => expect(checkHead("a.pdf", 0, PDF, "document")).toBe("empty"));
  test("object path never reuses the original name", () => {
    const p = objectPath("u-1", "cr", "../../evil name.PDF", 1, 0.5);
    expect(p.startsWith("u-1/cr-1-")).toBe(true); expect(p.endsWith(".pdf")).toBe(true); expect(p).not.toContain("..");
  });
});
