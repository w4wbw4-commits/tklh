// Outbox worker core (provider-agnostic, pure orchestration). The queue lives in the database (024):
// claim → deliver → complete / fail (backoff, dead letter after max attempts). Delivery is idempotent per
// message id (passed to the provider as the idempotency key), so a crash between send and complete never
// produces a second e-mail at a provider that honours the key.
import { render, type Locale } from "./emailTemplates.ts";

export interface OutboxRow { id: string; channel: "in_app" | "email"; recipient_user: string; recipient_role: string; template: string; locale?: Locale; payload: Record<string, unknown>; attempts: number }
export interface EmailMessage { to: string; subject: string; html: string; text: string; idempotencyKey: string }
export type SendResult = { ok: true; providerId: string } | { ok: false; retryable: boolean; error: string };
export interface EmailProvider { name: string; send(m: EmailMessage): Promise<SendResult> }
export interface OutboxDeps {
  claim(batch: number): Promise<OutboxRow[]>;
  complete(id: string): Promise<void>;
  fail(id: string, error: string): Promise<string>;
  recipient(userId: string): Promise<{ email: string | null; display_name: string | null; lang?: string | null } | null>;
  email: EmailProvider;
}
export interface RunSummary { claimed: number; sent: number; failed: number; skipped: number; errors: string[] }

const scrub = (s: string) => s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<addr>").replace(/\+?\d{6,}/g, "#").slice(0, 280);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function runOnce(deps: OutboxDeps, batch = 20): Promise<RunSummary> {
  const out: RunSummary = { claimed: 0, sent: 0, failed: 0, skipped: 0, errors: [] };
  const rows = await deps.claim(batch);
  out.claimed = rows.length;
  for (const r of rows) {
    try {
      if (r.channel === "in_app") {
        // booking in-app notices are written by the existing database triggers; the outbox row is the delivery
        // record. Only `in_app_retry` re-delivers a notice that failed (done inside outbox_complete).
        await deps.complete(r.id); out.sent++; continue;
      }
      const who = await deps.recipient(r.recipient_user);
      if (!who?.email || !EMAIL_RE.test(who.email)) { await deps.fail(r.id, "no_contact_email"); out.skipped++; continue; }
      const locale: Locale = (r.locale ?? who.lang) === "en" ? "en" : "ar";
      const msg = render(r.template, locale, r.payload, who.display_name);
      if (!msg) { await deps.fail(r.id, `unknown_template:${r.template}`); out.failed++; continue; }
      const res = await deps.email.send({ to: who.email, ...msg, idempotencyKey: `outbox-${r.id}` });
      if (res.ok) { await deps.complete(r.id); out.sent++; }
      else { await deps.fail(r.id, `${res.retryable ? "retryable" : "permanent"}:${scrub(res.error)}`); out.failed++; }
    } catch (e) {
      const m = scrub(e instanceof Error ? e.message : String(e));
      out.errors.push(m);
      try { await deps.fail(r.id, `worker:${m}`); } catch { /* lease expiry re-queues it */ }
      out.failed++;
    }
  }
  return out;
}

/** Test/isolation provider: records messages, can fail on demand. Never talks to the network. */
export class MockEmailProvider implements EmailProvider {
  name = "mock";
  sent: EmailMessage[] = [];
  private seen = new Set<string>();
  constructor(private plan: { failTimes?: number; permanent?: boolean } = {}) {}
  async send(m: EmailMessage): Promise<SendResult> {
    if ((this.plan.failTimes ?? 0) > 0) { this.plan.failTimes!--; return { ok: false, retryable: !this.plan.permanent, error: "mock outage for x@y.invalid" }; }
    if (this.seen.has(m.idempotencyKey)) return { ok: true, providerId: `dup-${m.idempotencyKey}` };   // provider-side dedupe
    this.seen.add(m.idempotencyKey); this.sent.push(m);
    return { ok: true, providerId: `mock-${this.sent.length}` };
  }
}
