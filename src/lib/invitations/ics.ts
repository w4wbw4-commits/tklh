import type { InvitationData } from "./store";

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");

export const buildIcs = (inv: InvitationData) => {
  const [y, m, d] = (inv.date || "2027-01-01").split("-");
  const [hh, mm] = (inv.time || "20:00").split(":");
  const start = `${y}${m}${d}T${hh}${mm}00`;
  const endH = String(Math.min(23, Number(hh) + 4)).padStart(2, "0");
  const end = `${y}${m}${d}T${endH}${mm}00`;
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TKLH//Invitations//AR",
    "BEGIN:VEVENT",
    `UID:${inv.id}@tklh.sa`,
    `DTSTART;TZID=Asia/Riyadh:${start}`,
    `DTEND;TZID=Asia/Riyadh:${end}`,
    `SUMMARY:${esc(inv.names)}`,
    `LOCATION:${esc([inv.venue, inv.city].filter(Boolean).join("، "))}`,
    `DESCRIPTION:${esc(inv.headline)}`,
    "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:تذكير", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
};

export const downloadIcs = (inv: InvitationData) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buildIcs(inv)], { type: "text/calendar" }));
  a.download = `${inv.slug || "invite"}.ics`;
  a.click();
};

export const googleCalendarUrl = (inv: InvitationData) => {
  const [y, m, d] = (inv.date || "2027-01-01").split("-");
  const [hh, mm] = (inv.time || "20:00").split(":");
  const s = `${y}${m}${d}T${hh}${mm}00`;
  const e = `${y}${m}${d}T${String(Math.min(23, Number(hh) + 4)).padStart(2, "0")}${mm}00`;
  const p = new URLSearchParams({ action: "TEMPLATE", text: inv.names, dates: `${s}/${e}`, ctz: "Asia/Riyadh", location: [inv.venue, inv.city].filter(Boolean).join("، "), details: inv.headline });
  return `https://calendar.google.com/calendar/render?${p}`;
};

export const formatArabicDate = (iso: string) => {
  if (!iso) return "";
  const dt = new Date(iso + "T12:00:00");
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(dt);
};

export const formatTime12 = (t: string) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "مساءً" : "صباحًا";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
};
