import type { InvitationData } from "./store";

/** Until the backend is approved the link carries the invitation itself. */
export const encodeInvitation = (inv: InvitationData) => {
  const bytes = new TextEncoder().encode(JSON.stringify(inv));
  let bin = ""; bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export const decodeInvitation = (s: string): InvitationData | null => {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const obj = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    return obj && typeof obj.names === "string" && typeof obj.templateId === "string" ? obj : null;
  } catch { return null; }
};

export const inviteLink = (inv: InvitationData, guest?: { name: string; seats?: number }) => {
  const q = new URLSearchParams();
  if (guest?.name) q.set("g", guest.name.slice(0, 60));
  if (guest?.seats) q.set("seats", String(guest.seats));
  const qs = q.toString();
  return `${window.location.origin}/invite/${inv.slug}${qs ? `?${qs}` : ""}#d=${encodeInvitation(inv)}`;
};

export const whatsappLink = (inv: InvitationData, guest?: { name: string; seats?: number }) => {
  const greeting = guest?.name ? `${guest.name}، ` : "";
  const msg = `${greeting}${inv.hosts} ${inv.headline} ${inv.names}\n${inviteLink(inv, guest)}`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
};
