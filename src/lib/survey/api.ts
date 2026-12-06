import { supabase } from "@/integrations/supabase/client";
import type { SurveyPath } from "./logic";

export type SeatStatus = "reserved" | "waitlist" | "ineligible";
export interface SeatResult { status: SeatStatus; seatNo: number | null }

/** Sends one response. The id is made on the device because visitors cannot read the table back. */
export const submitSurveyResponse = async (r: { id: string; path: SurveyPath; answers: Record<string, string | string[]>; name: string | null; utm: Record<string, string>; durationS: number | null; clientId: string }) => {
  const { error } = await supabase.from("survey_responses").insert({ id: r.id, path: r.path, answers: r.answers, name: r.name, utm: Object.keys(r.utm).length ? r.utm : null, duration_s: r.durationS, client_id: r.clientId.slice(0, 64) });
  if (error) throw error;
};

export const reserveSeat = async (responseId: string | null, utm: Record<string, string>): Promise<SeatResult> => {
  const { data, error } = await supabase.rpc("reserve_seat", { response_id: responseId ?? undefined, utm: Object.keys(utm).length ? utm : undefined });
  if (error) throw error;
  const d = (data ?? {}) as { status?: SeatStatus; seat_no?: number | null };
  return { status: d.status ?? "ineligible", seatNo: d.seat_no ?? null };
};

/** The signed-in person's own membership, or null. */
export const fetchMySeat = async (userId: string): Promise<SeatResult | null> => {
  const { data, error } = await supabase.from("founding_seats").select("seat_no").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data ? { status: data.seat_no == null ? "waitlist" : "reserved", seatNo: data.seat_no } : null;
};

export const fetchSeatsLeft = async (): Promise<number> => {
  const { data, error } = await supabase.rpc("seats_left");
  if (error) throw error;
  return Number(data ?? 0);
};

/** True for partner and admin accounts, which cannot hold a founding membership. */
export const fetchIsStaffAccount = async (userId: string): Promise<boolean> => {
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw error;
  return (data ?? []).some(r => r.role === "vendor" || r.role === "admin");
};

export const fetchMyFirstName = async (userId: string): Promise<string> => {
  const { data } = await supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle();
  return String(data?.display_name ?? "").trim().split(/\s+/)[0] || "";
};
