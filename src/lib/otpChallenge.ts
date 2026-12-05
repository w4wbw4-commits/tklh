// The server ties every verification code to the request that asked for it and
// returns an unguessable reference. Only the browser holding that reference can
// spend the code's attempts, so nobody else can exhaust another person's code.
const KEY = "tklh.otpChallenge";
const memory: Record<string, string> = {};

const read = (): Record<string, string> => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
};

export const rememberChallenge = (phoneE164: string, challengeId?: string | null) => {
  if (!challengeId) return;
  memory[phoneE164] = challengeId;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...read(), [phoneE164]: challengeId }));
  } catch {
    // Storage unavailable (private mode): the in-memory copy is enough.
  }
};

export const challengeFor = (phoneE164: string): string | undefined =>
  memory[phoneE164] ?? read()[phoneE164];
