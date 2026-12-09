import { db } from "@/domain/client";

// ---------------------------------------------------------------------------
// storage domain — one place that knows the bucket names and their privacy.
// ---------------------------------------------------------------------------

export const BUCKETS = {
  vendorDocuments: "vendor-documents",
  ibanDocuments: "iban-documents",
  vendorPortfolios: "vendor-portfolios",
  platformPackageMedia: "platform-package-media",
  incidentAttachments: "incident-attachments",
  visionRefs: "vision-refs",
} as const;

export type BucketName = (typeof BUCKETS)[keyof typeof BUCKETS];

export const upload = (bucket: BucketName, path: string, file: File, upsert = true) =>
  db.storage.from(bucket).upload(path, file, { upsert });

export const publicUrl = (bucket: BucketName, path: string) =>
  db.storage.from(bucket).getPublicUrl(path).data.publicUrl;

export const signedUrl = (bucket: BucketName, path: string, expiresIn = 3600) =>
  db.storage.from(bucket).createSignedUrl(path, expiresIn);

export const remove = (bucket: BucketName, paths: string[]) =>
  db.storage.from(bucket).remove(paths);

/**
 * Visitor idea photo or video: the server checks the file and issues a
 * one-file upload ticket, so no sign-in is needed and the browser holds no
 * general upload permission on the bucket.
 */
export const uploadVisionRef = async (file: File): Promise<{ path: string | null; error: boolean }> => {
  const { data, error } = await db.functions.invoke("vision-upload", {
    body: { name: file.name, type: file.type, size: file.size },
  });
  const path = typeof data?.path === "string" ? data.path : null;
  const token = typeof data?.token === "string" ? data.token : null;
  if (error || !path || !token) return { path: null, error: true };
  const sent = await db.storage
    .from(BUCKETS.visionRefs)
    .uploadToSignedUrl(path, token, file, { contentType: file.type });
  return sent.error ? { path: null, error: true } : { path, error: false };
};
