// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/sms.ts
//
// Provider-agnostic SMS adapter. NO provider is implemented: the registry is
// empty, so every configuration resolves to the DISABLED adapter and callers
// fail closed. Adding a provider = adding one entry to PROVIDERS after its API
// contract is validated (accepted = provider returned a message id; this is
// NOT a delivery receipt).

export type SmsOutcome =
  | { status: "accepted"; providerRef: string }
  | { status: "rejected" }
  /** Timeout / network failure: the provider may or may not have queued it. */
  | { status: "unknown" };

export interface SmsProvider {
  readonly enabled: boolean;
  send(toE164: string, body: string, signal: AbortSignal): Promise<SmsOutcome>;
}

export const disabledSms: SmsProvider = {
  enabled: false,
  send: () => Promise.resolve({ status: "rejected" }),
};

type Env = (name: string) => string | undefined;
type Factory = (env: Env) => SmsProvider | null;

/** Intentionally empty until a provider is chosen and validated. */
const PROVIDERS: Record<string, Factory> = {};

export function createSmsProvider(env: Env): SmsProvider {
  const name = (env("SMS_PROVIDER") ?? "").trim().toLowerCase();
  const factory = name ? PROVIDERS[name] : undefined;
  return (factory && factory(env)) || disabledSms;
}

const REF_RE = /^[A-Za-z0-9._:-]{1,128}$/;

/** Bounded send. Throws/timeouts map to 'unknown'; malformed refs to 'unknown'. */
export async function sendWithTimeout(provider: SmsProvider, to: string, body: string, ms = 8000): Promise<SmsOutcome> {
  if (!provider.enabled) return { status: "rejected" };
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<SmsOutcome>((resolve) => {
    timer = setTimeout(() => { ctrl.abort(); resolve({ status: "unknown" }); }, ms);
  });
  try {
    const result = await Promise.race([provider.send(to, body, ctrl.signal), timeout]);
    if (result.status === "accepted" && !REF_RE.test(result.providerRef)) return { status: "unknown" };
    return result;
  } catch {
    return { status: "unknown" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
