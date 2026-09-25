import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { vendorsService } from "@/domain";
import { serviceWording } from "./serviceWording";

// ---------------------------------------------------------------------------
// Shared invoice rendering. Both the manual booking invoice (from the calendar)
// and the standalone invoice issued from the invoices page use these helpers so
// every PDF carries the same logo, tax number, IBAN and cancellation policy.
// ---------------------------------------------------------------------------

export const PAYMENT_METHOD_EN: Record<string, string> = {
  bank_transfer: "Bank transfer", mada: "mada", visa_mastercard: "Visa / Mastercard",
  apple_pay: "Apple Pay", stc_pay: "STC Pay", sadad: "SADAD", cash: "Cash",
};

/** Load a remote image as a PNG data URL (null if CORS/network fails). */
export const loadImageData = (url: string) =>
  new Promise<{ data: string; w: number; h: number } | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext("2d")!.drawImage(img, 0, 0);
        resolve({ data: c.toDataURL("image/png"), w: c.width, h: c.height });
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

/**
 * Render right-to-left Arabic text into an image — jsPDF's built-in fonts
 * can't shape Arabic, the browser canvas can.
 */
export const arabicTextImage = (text: string, width: number, size: number, bold = false) => {
  const scale = 2;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const font = (b: boolean) => `${b ? "bold " : ""}${size * scale}px Tahoma, Arial, sans-serif`;
  const maxW = width * scale;
  const lines: Array<{ t: string; b: boolean }> = [];
  text.split("\n").forEach((para, i) => {
    const b = bold || (i === 0 && text.includes("\n"));
    ctx.font = font(b);
    let cur = "";
    for (const word of para.split(/\s+/)) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > maxW && cur) { lines.push({ t: cur, b }); cur = word; }
      else cur = test;
    }
    lines.push({ t: cur, b });
  });
  const lh = size * scale * 1.7;
  c.width = maxW;
  c.height = Math.ceil(lines.length * lh + size * scale * 0.6);
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#1f2a24";
  lines.forEach((l, i) => { ctx.font = font(l.b); ctx.fillText(l.t, maxW, i * lh); });
  return { data: c.toDataURL("image/png"), w: c.width, h: c.height };
};

export interface SimpleInvoice {
  invoice_number: string;
  issue_date: string;
  customer_name: string | null;
  customer_phone: string | null;
  subtotal: number;
  vat_amount: number;
  total: number;
  paid_amount?: number | null;
  final_payment_due_date?: string | null;
  status: string;
  vendor_vat_number?: string | null;
}

const money = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Full tax invoice for an invoice row: partner logo, tax number, IBAN,
 * accepted payment methods, deposit/remaining and the approved cancellation
 * policy — the same content as the booking invoice.
 */
export const renderInvoicePdf = async (
  inv: SimpleInvoice,
  vendor: { id: string; business_name: string; category?: string | null; vat_number?: string | null },
) => {
  const profile = await vendorsService.getVendorInvoiceProfile(vendor.id).catch(() => null);
  const doc = new jsPDF();

  if (profile?.logo_url) {
    const logo = await loadImageData(profile.logo_url);
    if (logo) {
      const h = 16;
      const w = Math.min(40, (logo.w / logo.h) * h);
      doc.addImage(logo.data, "PNG", 14, 6, w, h);
    }
  }
  const nameImg = vendor.business_name ? arabicTextImage(vendor.business_name, 480, 14, true) : null;
  if (nameImg) doc.addImage(nameImg.data, "PNG", 196 - 60, 7, 60, (nameImg.h / nameImg.w) * 60);

  doc.setFontSize(20);
  doc.text("TAX INVOICE", 105, 22, { align: "center" });
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Provider", 14, 34);
  doc.setFont("helvetica", "normal");
  doc.text("Establishment:", 14, 40);
  if (nameImg) doc.addImage(nameImg.data, "PNG", 42, 36.5, 50, (nameImg.h / nameImg.w) * 50);
  doc.text(`VAT No: ${inv.vendor_vat_number || vendor.vat_number || "-"}`, 14, 46);

  doc.setFont("helvetica", "bold");
  doc.text("Customer & Invoice", 110, 34);
  doc.setFont("helvetica", "normal");
  doc.text(`Invoice #: ${inv.invoice_number}`, 110, 40);
  doc.text(`Issued: ${inv.issue_date}`, 110, 46);
  doc.text(`Customer: ${inv.customer_name ?? "-"}`, 110, 52);
  doc.text(`Phone: ${inv.customer_phone ?? "-"}`, 110, 58);

  const paid = Number(inv.paid_amount ?? 0);
  const remaining = Math.max(0, Number(inv.total) - paid);
  if (remaining > 0) {
    doc.text(`Payment status: ${paid > 0 ? "Deposit received" : "Unpaid"}`, 14, 58);
    if (inv.final_payment_due_date) doc.text(`Final payment due: ${inv.final_payment_due_date}`, 14, 64);
  } else {
    doc.text("Payment status: Paid in full", 14, 58);
  }

  autoTable(doc, {
    startY: 74,
    head: [["Description", "Subtotal", "VAT 15%", "Total (SAR)"]],
    body: [[serviceWording(vendor.category).invoiceLine, money(inv.subtotal), money(inv.vat_amount), money(inv.total)]],
    theme: "grid",
    styles: { fontSize: 9 },
    headStyles: { fillColor: [22, 55, 38] },
  });

  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFont("helvetica", "bold");
  doc.text(`TOTAL: ${money(inv.total)} SAR`, 196, y, { align: "right" });
  if (remaining > 0) {
    doc.setFont("helvetica", "normal");
    y += 6;
    doc.text(`Paid: ${money(paid)} SAR`, 196, y, { align: "right" });
    y += 6;
    doc.text(`Remaining: ${money(remaining)} SAR`, 196, y, { align: "right" });
  }

  y += 12;
  doc.setFont("helvetica", "bold");
  doc.text("Payment details", 14, y);
  doc.setFont("helvetica", "normal");
  y += 6;
  doc.text(`IBAN: ${profile?.iban || "-"}`, 14, y);
  const methods = (profile?.payment_methods ?? []).map((m) => PAYMENT_METHOD_EN[m] ?? m).join(", ");
  y += 6;
  doc.text(`Accepted methods: ${methods || "-"}`, 14, y);

  if (profile?.policy) {
    y += 10;
    const img = arabicTextImage(`سياسة الإلغاء والاسترجاع والغرامات\n${profile.policy}`, 900, 13);
    if (img) {
      const w = 182;
      let h = (img.h / img.w) * w;
      if (y + h > 278) { doc.addPage(); y = 14; }
      h = Math.min(h, 264);
      doc.addImage(img.data, "PNG", 14, y, w, h);
    }
  }
  doc.setPage(1);
  doc.setFontSize(9);
  doc.text("Generated by TKLH — tklh.sa", 196, 285, { align: "right" });
  doc.save(`${inv.invoice_number}.pdf`);
};
