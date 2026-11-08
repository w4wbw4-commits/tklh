/**
 * Invitation data model + local store.
 * Lives on this device until the backend tables (staged in review/invitations)
 * are approved — nothing here touches the live database.
 */
export interface TimelineItem { time: string; title: string }
export interface InvitationData {
  id: string;
  slug: string;
  templateId: string;
  hosts: string; // e.g. "عائلة الفلاني"
  names: string; // e.g. "سعود & نورة"
  headline: string; // e.g. "يتشرفون بدعوتكم لحضور حفل زفاف"
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  venue: string;
  city: string;
  mapUrl: string;
  section: "none" | "men" | "women" | "both";
  letter: string;
  showLetter: boolean;
  timeline: TimelineItem[];
  showTimeline: boolean;
  dressColors: string[];
  dressNote: string;
  showDress: boolean;
  notes: string[];
  showNotes: boolean;
  rsvpEnabled: boolean;
  maxGuests: number | null; // null = open
  fullMessage: string;
  musicUrl: string;
  /** imported templates: first / second name shown in the design */
  name1?: string;
  name2?: string;
  /** imported templates: customer's own wording per text in the design */
  tplTexts?: Record<string, string>;
  /** imported templates: customer's own wording for the English version */
  tplTextsEn?: Record<string, string>;
  /** language the invitation opens in (guests can switch) */
  lang?: "ar" | "en";
  /** imported templates: play the design's own music */
  musicOn?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Rsvp {
  id: string;
  invitationId: string;
  guestName: string;
  phone: string;
  status: "confirmed" | "declined" | "maybe";
  seats: number;
  note: string;
  /** full answers from an imported template's reply form */
  answers?: Record<string, unknown>;
  createdAt: string;
}

const INV_KEY = "tklh.invitations.v1";
const RSVP_KEY = "tklh.invitation_rsvps.v1";

const read = <T,>(key: string): T[] => {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; }
};
const write = (key: string, v: unknown) => localStorage.setItem(key, JSON.stringify(v));

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));

export const makeSlug = (names: string) => {
  const base = names.trim().toLowerCase().replace(/[&،,]+/g, "-").replace(/\s+/g, "-").replace(/[^\p{L}\p{N}-]/gu, "").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${base || "invite"}-${Math.random().toString(36).slice(2, 6)}`;
};

export const blankInvitation = (templateId: string): InvitationData => {
  const now = new Date().toISOString();
  return {
    id: uid(), slug: "", templateId,
    hosts: "عائلة الراشد وعائلة المالكي",
    names: "سعود & نورة",
    headline: "يتشرفون بدعوتكم لحضور حفل زفاف",
    date: "", time: "20:00", venue: "", city: "الرياض", mapUrl: "",
    section: "none",
    letter: "بكل الحب والامتنان، يسعدنا أن تشاركونا فرحتنا وتكونوا جزءًا من ليلة العمر.",
    showLetter: true,
    timeline: [
      { time: "20:00", title: "الاستقبال" },
      { time: "21:30", title: "الزفّة" },
      { time: "23:00", title: "العشاء" },
    ],
    showTimeline: true,
    dressColors: ["#163726", "#A08553", "#F1EBDD"],
    dressNote: "رسمي — نرجو الالتزام بألوان الحفل",
    showDress: true,
    notes: ["نعتذر عن اصطحاب الأطفال", "يُمنع التصوير داخل القاعة"],
    showNotes: true,
    rsvpEnabled: true,
    maxGuests: 200,
    fullMessage: "اكتمل العدد — شكرًا لمحبتكم، ونسعد بدعواتكم",
    musicUrl: "",
    createdAt: now, updatedAt: now,
  };
};

export const listInvitations = () => read<InvitationData>(INV_KEY);
export const getInvitationBySlug = (slug: string) => listInvitations().find((i) => i.slug === slug) ?? null;
export const getInvitation = (id: string) => listInvitations().find((i) => i.id === id) ?? null;

export const saveInvitation = (inv: InvitationData): InvitationData => {
  const all = listInvitations();
  const next = { ...inv, slug: inv.slug || makeSlug(inv.names), updatedAt: new Date().toISOString() };
  const idx = all.findIndex((i) => i.id === inv.id);
  if (idx >= 0) all[idx] = next; else all.unshift(next);
  write(INV_KEY, all);
  return next;
};

export const deleteInvitation = (id: string) => {
  write(INV_KEY, listInvitations().filter((i) => i.id !== id));
  write(RSVP_KEY, read<Rsvp>(RSVP_KEY).filter((r) => r.invitationId !== id));
};

export const listRsvps = (invitationId: string) => read<Rsvp>(RSVP_KEY).filter((r) => r.invitationId === invitationId);

export const confirmedSeats = (rsvps: Rsvp[]) =>
  rsvps.filter((r) => r.status === "confirmed").reduce((s, r) => s + r.seats, 0);

export const normPhone = (p: string) => p.replace(/\D/g, "").replace(/^(966|0)/, "");

export type RsvpResult = { ok: true; rsvp: Rsvp } | { ok: false; reason: "closed" | "full" | "seat_limit" | "invalid" };

/**
 * Pure capacity rule. A guest replying again (same phone, or same name when no
 * phone) replaces their earlier reply, so the count never doubles.
 *  - seats must be 1..personalLimit (named link) when confirming
 *  - total confirmed seats may never exceed maxGuests
 */
export const evaluateRsvp = (
  inv: Pick<InvitationData, "id" | "rsvpEnabled" | "maxGuests">,
  existing: Rsvp[],
  input: { guestName: string; phone: string; status: Rsvp["status"]; seats: number; note?: string; answers?: Record<string, unknown> },
  personalLimit?: number | null,
): RsvpResult => {
  if (!inv.rsvpEnabled) return { ok: false, reason: "closed" };
  const name = input.guestName.trim();
  if (!name || name.length > 80) return { ok: false, reason: "invalid" };
  const seats = input.status === "confirmed" ? Math.floor(input.seats) : 0;
  if (input.status === "confirmed" && (seats < 1 || seats > 20)) return { ok: false, reason: "invalid" };
  if (personalLimit && seats > personalLimit) return { ok: false, reason: "seat_limit" };

  const phone = normPhone(input.phone);
  const same = (r: Rsvp) => (phone ? normPhone(r.phone) === phone : r.guestName.trim() === name);
  const prior = existing.find(same);
  const others = existing.filter((r) => r !== prior);
  if (input.status === "confirmed" && inv.maxGuests != null && confirmedSeats(others) + seats > inv.maxGuests) {
    return { ok: false, reason: "full" };
  }
  return {
    ok: true,
    rsvp: {
      id: prior?.id ?? uid(), invitationId: inv.id, guestName: name, phone: input.phone.trim(),
      status: input.status, seats, note: (input.note ?? "").slice(0, 300),
      ...(input.answers ? { answers: input.answers } : {}),
      createdAt: new Date().toISOString(),
    },
  };
};

export const submitRsvp = (
  inv: InvitationData,
  input: { guestName: string; phone: string; status: Rsvp["status"]; seats: number; note?: string; answers?: Record<string, unknown> },
  personalLimit?: number | null,
): RsvpResult => {
  const all = read<Rsvp>(RSVP_KEY);
  const mine = all.filter((r) => r.invitationId === inv.id);
  const res = evaluateRsvp(inv, mine, input, personalLimit);
  if (res.ok) {
    const rest = all.filter((r) => r.id !== res.rsvp.id);
    write(RSVP_KEY, [...rest, res.rsvp]);
  }
  return res;
};

export const isFull = (inv: InvitationData, rsvps: Rsvp[]) =>
  inv.maxGuests != null && confirmedSeats(rsvps) >= inv.maxGuests;

export const RSVP_STATUS_LABEL: Record<Rsvp["status"], string> = { confirmed: "حاضر", declined: "معتذر", maybe: "سيرد لاحقًا" };

export const exportRsvpsCsv = (inv: InvitationData, rsvps: Rsvp[]) => {
  const rows = [["الاسم", "الجوال", "الحالة", "عدد الحضور", "ملاحظة", "التاريخ"],
    ...rsvps.map((r) => [r.guestName, r.phone, RSVP_STATUS_LABEL[r.status], String(r.seats), r.note, r.createdAt.slice(0, 10)])];
  const csv = "\ufeff" + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `ضيوف-${inv.slug}.csv`;
  a.click();
};
