// Phase 1 isolated integration (copied from review/phase1-db/frontend).
// Target: src/domain/drafts/service.ts. Requires migrations 008 + 011.
// The RPC is not in the generated types until 011 is applied, hence the narrow cast.
import { supabase } from "@/integrations/supabase/client";
import type { DraftPayload, ServerDraft } from "./draftSync";

type SaveRow = { status: "saved" | "conflict"; version: number; payload: DraftPayload; client_updated_at: string };
const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args: Record<string, unknown>) =>
  Promise<{ data: SaveRow[] | null; error: { message: string } | null }>;
const table = () => (supabase as unknown as { from: (t: string) => any }).from("customer_drafts");

export async function fetchServerDraft(): Promise<ServerDraft | null> {
  const { data, error } = await table().select("payload, version, client_updated_at").maybeSingle();
  if (error || !data) return null;
  return { payload: data.payload, version: data.version, clientUpdatedAt: data.client_updated_at };
}

export async function saveServerDraft(payload: DraftPayload, baseVersion: number | null) {
  const { data, error } = await rpc("save_customer_draft", {
    _payload: payload, _base_version: baseVersion, _client_updated_at: new Date().toISOString(),
  });
  if (error || !data?.[0]) throw new Error(error?.message ?? "draft_save_failed");
  const r = data[0];
  return { status: r.status, draft: { payload: r.payload, version: r.version, clientUpdatedAt: r.client_updated_at } as ServerDraft };
}

export async function deleteServerDraft() {
  await table().delete().neq("id", "00000000-0000-0000-0000-000000000000"); // RLS limits to own row
}
