// App-side upload check (second line of defence; the storage policy in 027 and the bucket settings are the
// real gate). Reads the first bytes and accepts only known signatures that match the extension and the
// bucket's allow-list. SVG/HTML are never accepted (script risk). Pure except for reading the File head.

export type UploadKind = "document" | "image" | "video" | "media";
export const LIMITS: Record<UploadKind, { maxBytes: number; types: string[] }> = {
  document: { maxBytes: 10 * 1024 * 1024, types: ["pdf", "jpeg", "png", "webp"] },
  image: { maxBytes: 5 * 1024 * 1024, types: ["jpeg", "png", "webp"] },
  video: { maxBytes: 100 * 1024 * 1024, types: ["mp4", "mov", "webm"] },
  media: { maxBytes: 100 * 1024 * 1024, types: ["jpeg", "png", "webp", "mp4", "mov", "webm"] },
};
const EXT: Record<string, string> = { pdf: "pdf", jpg: "jpeg", jpeg: "jpeg", png: "png", webp: "webp", mp4: "mp4", m4v: "mp4", mov: "mov", webm: "webm" };

/** Detects the real type from magic bytes. */
export function sniff(b: Uint8Array): string | null {
  const at = (o: number, ...xs: number[]) => xs.every((x, i) => b[o + i] === x);
  const ascii = (o: number, s: string) => [...s].every((c, i) => b[o + i] === c.charCodeAt(0));
  if (ascii(0, "%PDF-")) return "pdf";
  if (at(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "webp";
  if (at(0, 0x1a, 0x45, 0xdf, 0xa3)) return "webm";
  if (ascii(4, "ftyp")) return ascii(8, "qt  ") ? "mov" : "mp4";
  return null;
}

export type UploadError = "empty" | "too_large" | "extension" | "content" | "mismatch";
export const UPLOAD_MESSAGE: Record<UploadError, [string, string]> = {
  empty: ["الملف فارغ", "The file is empty"],
  too_large: ["حجم الملف أكبر من المسموح", "The file is too large"],
  extension: ["نوع الملف غير مسموح", "File type not allowed"],
  content: ["محتوى الملف لا يطابق صيغة معروفة", "File content is not a recognised format"],
  mismatch: ["امتداد الملف لا يطابق محتواه", "File extension does not match its content"],
};

export function checkHead(name: string, size: number, head: Uint8Array, kind: UploadKind): UploadError | null {
  const lim = LIMITS[kind];
  if (size <= 0) return "empty";
  if (size > lim.maxBytes) return "too_large";
  const ext = EXT[(name.split(".").pop() ?? "").toLowerCase()];
  if (!ext || !lim.types.includes(ext)) return "extension";
  const real = sniff(head);
  if (!real || !lim.types.includes(real)) return "content";
  if (real !== ext && !(ext === "mp4" && real === "mov") && !(ext === "mov" && real === "mp4")) return "mismatch";
  return null;
}

export async function validateUpload(file: File, kind: UploadKind): Promise<UploadError | null> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  return checkHead(file.name, file.size, head, kind);
}

/** Safe object name: "<uid>/<kind>-<time>-<random>.<ext>" — never the original file name. */
export function objectPath(userId: string, kind: string, fileName: string, now = Date.now(), rnd = Math.random()) {
  const ext = (fileName.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
  return `${userId}/${kind.replace(/[^a-z0-9-]/g, "")}-${now}-${rnd.toString(36).slice(2, 8)}.${ext}`;
}
