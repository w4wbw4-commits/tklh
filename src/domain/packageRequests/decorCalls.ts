import { db } from "@/domain/client";
import { CALLS, type DecorCall } from "@/lib/decorStudio";

export async function submitDecorCall(slot: string, phone: string): Promise<DecorCall> {
  if (!CALLS.includes(slot) || !/^05\d{8}$/.test(phone)) throw new Error("Invalid call details");
  const id = crypto.randomUUID();
  const token = crypto.randomUUID();
  const { error } = await db.from("decor_call_requests").insert({ id, slot, phone, link_token: token });
  if (error) throw error;
  return { id, token, slot };
}