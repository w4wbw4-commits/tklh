import type { InvitationData } from "./store";
import { FONT_STACK, getTemplate } from "./templates";
import { formatArabicDate, formatTime12 } from "./ics";

/**
 * Renders a 9:16 animated invitation (≈12 s) on a canvas and records it in the
 * browser with MediaRecorder — no server involved. Every frame carries the
 * TKLH watermark.
 */
export const supportsVideoExport = () =>
  typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";

const pickMime = () => {
  const options = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
  return options.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? "video/webm";
};

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));

export async function recordInvitationVideo(inv: InvitationData, onProgress?: (p: number) => void): Promise<{ blob: Blob; ext: string }> {
  const t = getTemplate(inv.templateId);
  const W = 720, H = 1280, DURATION = 12000;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  await document.fonts?.ready;

  const display = FONT_STACK[t.fontDisplay];
  const date = formatArabicDate(inv.date);
  const place = [inv.venue, inv.city].filter(Boolean).join(" · ");

  const text = (s: string, y: number, size: number, color: string, alpha: number, font = display) => {
    ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.font = `${size}px ${font}`;
    ctx.textAlign = "center"; ctx.direction = "rtl"; ctx.fillText(s, W / 2, y); ctx.globalAlpha = 1;
  };

  const frame = (ms: number) => {
    const p = ms / 1000;
    ctx.fillStyle = t.palette.bg; ctx.fillRect(0, 0, W, H);
    // soft vignette
    const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, H / 1.2);
    g.addColorStop(0, "rgba(255,255,255,0.06)"); g.addColorStop(1, "rgba(0,0,0,0.25)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // frame border
    ctx.strokeStyle = t.palette.accent; ctx.lineWidth = 2; ctx.globalAlpha = ease((p - 2) / 1.5);
    ctx.strokeRect(40, 40, W - 80, H - 80); ctx.strokeRect(52, 52, W - 104, H - 104); ctx.globalAlpha = 1;

    text(inv.hosts, 380, 30, t.palette.soft, ease((p - 2.6) / 1));
    text(inv.headline, 440, 32, t.palette.ink, ease((p - 3.2) / 1));
    // names "written" — reveal by clip from the right
    const w = ease((p - 3.8) / 2) * W;
    ctx.save(); ctx.beginPath(); ctx.rect(W - w, 500, w, 160); ctx.clip();
    text(inv.names, 610, 92, t.palette.ink, 1); ctx.restore();
    // ornament line
    const lw = ease((p - 5.5) / 1) * 220;
    ctx.fillStyle = t.palette.accent; ctx.fillRect(W / 2 - lw / 2, 680, lw, 2);
    text(date, 770, 40, t.palette.ink, ease((p - 6) / 1));
    if (inv.time) text(formatTime12(inv.time), 830, 30, t.palette.soft, ease((p - 6.5) / 1));
    text(place, 900, 30, t.palette.soft, ease((p - 7) / 1));
    text("بانتظاركم", 1040, 44, t.palette.accent, ease((p - 8.5) / 1));

    // opening panels (curtain/velvet) part during 0.4–2.2 s
    const o = ease((p - 0.4) / 1.8);
    if (o < 1) {
      ctx.fillStyle = t.palette.cover;
      ctx.fillRect(-o * W / 2, 0, W / 2, H);
      ctx.fillRect(W / 2 + o * W / 2, 0, W / 2, H);
      ctx.fillStyle = t.palette.accent;
      ctx.fillRect(W / 2 - 3 - o * W / 2, 0, 3, H);
      ctx.fillRect(W / 2 + o * W / 2, 0, 3, H);
      text(inv.names, H / 2, 54, t.palette.ink, 1 - ease(o * 2));
    }

    // watermark — always visible
    ctx.globalAlpha = 0.75; ctx.fillStyle = t.palette.accent;
    ctx.font = `600 28px 'Thmanyah Sans', sans-serif`; ctx.textAlign = "center";
    ctx.fillText("تِكله • TKLH", W / 2, H - 80);
    ctx.font = `20px 'Thmanyah Sans', sans-serif`; ctx.globalAlpha = 0.5;
    ctx.fillText("tklh.sa", W / 2, H - 50); ctx.globalAlpha = 1;
  };

  const mime = pickMime();
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  frame(0);
  rec.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const ms = performance.now() - start;
      frame(Math.min(ms, DURATION));
      onProgress?.(Math.min(1, ms / DURATION));
      if (ms < DURATION) requestAnimationFrame(tick); else resolve();
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  await done;
  return { blob: new Blob(chunks, { type: mime }), ext: mime.includes("mp4") ? "mp4" : "webm" };
}

/**
 * Imported designs: the design's own opening film, framed 9:16, with the
 * customer's names and date written over its last seconds and the TKLH
 * watermark on every frame.
 */
export async function recordReferenceVideo(
  inv: InvitationData,
  film: string,
  names: string,
  fonts: { url: string; weight: string; style: string }[],
  onProgress?: (p: number) => void,
): Promise<{ blob: Blob; ext: string }> {
  const W = 720, H = 1280, MAX = 12000;
  for (const f of fonts) {
    try { const face = new FontFace("TKLH Video Arabic", `url(${f.url})`, { weight: f.weight, style: f.style }); await face.load(); document.fonts.add(face); } catch { /* fallback font */ }
  }
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.crossOrigin = "anonymous"; v.preload = "auto"; v.src = film;
  await new Promise<void>((res, rej) => { v.oncanplay = () => res(); v.onerror = () => rej(new Error("film")); v.load(); });
  const DURATION = Math.min(MAX, Number.isFinite(v.duration) && v.duration > 1 ? v.duration * 1000 : MAX);

  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  const date = formatArabicDate(inv.date);
  const place = [inv.venue, inv.city].filter(Boolean).join(" · ");
  const font = "'TKLH Video Arabic', 'Amiri', Georgia, serif";
  const text = (s: string, y: number, size: number, alpha: number, weight = 400) => {
    if (!s) return;
    ctx.globalAlpha = alpha; ctx.fillStyle = "#fbf5ea"; ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = "center"; ctx.direction = "rtl";
    ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 18; ctx.fillText(s, W / 2, y, W - 80); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  };
  const frame = (ms: number) => {
    const vw = v.videoWidth || W, vh = v.videoHeight || H;
    const s = Math.max(W / vw, H / vh), dw = vw * s, dh = vh * s;
    ctx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh);
    const p = ms / DURATION, a = ease((p - 0.55) / 0.2);
    if (a > 0) {
      const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${0.55 * a})`);
      ctx.fillStyle = g; ctx.fillRect(0, H * 0.45, W, H * 0.55);
      text(names, 900, 76, a, 700);
      text(date, 985, 38, ease((p - 0.65) / 0.2));
      text(place, 1040, 30, ease((p - 0.72) / 0.2));
    }
    ctx.globalAlpha = 0.8; ctx.fillStyle = "#fbf5ea"; ctx.font = `600 28px 'Thmanyah Sans', sans-serif`; ctx.textAlign = "center";
    ctx.fillText("تِكله • TKLH", W / 2, H - 70);
    ctx.font = `20px 'Thmanyah Sans', sans-serif`; ctx.globalAlpha = 0.55; ctx.fillText("tklh.sa", W / 2, H - 42); ctx.globalAlpha = 1;
  };

  const mime = pickMime();
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  v.currentTime = 0;
  await v.play();
  frame(0);
  rec.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const ms = performance.now() - start;
      frame(Math.min(ms, DURATION));
      onProgress?.(Math.min(1, ms / DURATION));
      if (ms < DURATION && !v.ended) requestAnimationFrame(tick); else resolve();
    };
    requestAnimationFrame(tick);
  });
  rec.stop(); v.pause();
  await done;
  return { blob: new Blob(chunks, { type: mime }), ext: mime.includes("mp4") ? "mp4" : "webm" };
}
