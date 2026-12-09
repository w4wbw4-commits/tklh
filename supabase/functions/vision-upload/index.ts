// ---------------------------------------------------------------------------
// vision-upload — the only door for visitor idea photos and videos.
// Visitors (signed in or not) ask here for a one-file upload ticket; the
// server checks the file kind and size and chooses the storage path itself,
// so the browser never gets a general "add files" permission on the bucket.
// ---------------------------------------------------------------------------
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { isAllowedOrigin, withCors } from "../_shared/cors.ts";

const BUCKET = "vision-refs";
const MAX_BYTES = 25 * 1024 * 1024;

const Body = z.object({
  name: z.string().min(1).max(200),
  type: z.string().regex(/^(image|video)\/[A-Za-z0-9.+-]{1,60}$/),
  size: z.number().int().positive().max(MAX_BYTES),
});

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(withCors(async (req) => {
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  if (!isAllowedOrigin(req.headers.get("Origin"))) return reply({ error: "forbidden" }, 403);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return reply({ error: "unavailable" }, 503);

  let input: unknown;
  try {
    input = await req.json();
  } catch {
    return reply({ error: "invalid_request" }, 400);
  }
  const parsed = Body.safeParse(input);
  if (!parsed.success) return reply({ error: "invalid_file" }, 400);

  const ext = /\.([A-Za-z0-9]{1,5})$/.exec(parsed.data.name)?.[1]?.toLowerCase() ?? "bin";
  const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;

  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data?.token) {
    console.error("vision-upload ticket failed");
    return reply({ error: "unavailable" }, 503);
  }
  return reply({ path, token: data.token });
}));
