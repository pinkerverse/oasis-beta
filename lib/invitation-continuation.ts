import "server-only";

import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type InvitationKind = "school" | "beta";

export function invitationDestination(kind: InvitationKind) {
  return `/accept-invitation?kind=${kind}`;
}

export async function findInvitationAccount(email: string) {
  const { data, error } = await supabaseAdmin.rpc("find_invitation_account", { invited_email: email }).maybeSingle<{
    account_id: string; has_school_access: boolean;
  }>();
  if (error) throw error;
  return data;
}

export function invitationTable(kind: InvitationKind) {
  return kind === "beta" ? "platform_invitations" : "school_invitations";
}

export function isInvitationId(value: string) {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export async function pendingInvitation(kind: InvitationKind, id: string | null, email?: string) {
  if (id && !isInvitationId(id)) return null;
  if (!id && !email) return null;

  let query = supabaseAdmin.from(invitationTable(kind))
    .select("id, email, auth_user_id, updated_at")
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString());
  query = id ? query.eq("id", id) : query.eq("email", email?.trim().toLowerCase() ?? "");

  const { data, error } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}
