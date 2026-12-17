import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { safeAuthNextPath } from "@/lib/auth-redirect";
import { findInvitationAccount, invitationDestination, invitationTable, isInvitationId, pendingInvitation } from "@/lib/invitation-continuation";
import { sendOasisInvitation } from "@/lib/send-oasis-invitation";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type");
  const isInvitation = type === "invite";
  const isRecovery = type === "recovery";
  const next = safeAuthNextPath(
    requestUrl.searchParams.get("next"),
    isRecovery ? "/reset-password" : "/accept-invitation"
  );

  if (tokenHash && (isInvitation || isRecovery)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: isRecovery ? "recovery" : "invite",
    });

    if (!error) {
      return NextResponse.redirect(new URL(next, requestUrl.origin));
    }
  }

  if (isInvitation) {
    const kind = new URL(next, requestUrl.origin).searchParams.get("kind") === "beta" ? "beta" : "school";
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const invitation = user?.email ? await pendingInvitation(kind, null, user.email) : null;
      if (invitation && user && (!invitation.auth_user_id || invitation.auth_user_id === user.id)) {
        return NextResponse.redirect(new URL(invitationDestination(kind), requestUrl.origin));
      }
      if (user) {
        const { data: accepted } = await supabaseAdmin.from(invitationTable(kind))
          .select("id")
          .eq("auth_user_id", user.id)
          .eq("status", "accepted")
          .limit(1)
          .maybeSingle();
        if (accepted) return NextResponse.redirect(new URL("/", requestUrl.origin));
      }
    } catch {
      // A legacy link has no invitation ID to resume without an authenticated account.
    }
    const confirmation = new URL("/confirm-invitation", requestUrl.origin);
    confirmation.searchParams.set("status", "legacy");
    if (kind === "beta") confirmation.searchParams.set("kind", "beta");
    return NextResponse.redirect(confirmation);
  }

  const loginUrl = new URL("/login", requestUrl.origin);
  loginUrl.searchParams.set(
    "error",
    isRecovery
      ? "That password-reset link is invalid or has expired. Please request a new one."
      : "This verification link has already been used or has expired. If your setup is incomplete, ask your inviter to send a fresh link to the same email."
  );
  return NextResponse.redirect(loginUrl);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  if (request.headers.get("origin") !== url.origin) {
    return new Response("This request could not be verified.", { status: 403 });
  }

  const form = await request.formData().catch(() => null);
  const id = String(form?.get("invitation") ?? "");
  const kind = form?.get("kind") === "beta" ? "beta" : "school";
  const type = form?.get("type");
  const token = String(form?.get("token_hash") ?? "");
  const refresh = form?.get("action") === "refresh";
  const email = refresh && !id ? String(form?.get("email") ?? "").trim().toLowerCase() : "";
  const legacyRecovery = refresh && !id;

  function back(status: "unavailable" | "refresh" | "sent" | "wait" | "error") {
    const confirmation = new URL("/confirm-invitation", url.origin);
    confirmation.searchParams.set("invitation", id);
    if (kind === "beta") confirmation.searchParams.set("kind", "beta");
    // Email-only recovery never discloses whether the address has an invitation.
    confirmation.searchParams.set("status", legacyRecovery ? "legacy-sent" : status);
    return NextResponse.redirect(confirmation, 303);
  }

  try {
    if (legacyRecovery && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return back("unavailable");
    }
    const invitation = await pendingInvitation(kind, id || null, email);
    if (!invitation) {
      if (isInvitationId(id)) {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data: accepted } = await supabaseAdmin.from(invitationTable(kind))
            .select("id")
            .eq("id", id)
            .eq("status", "accepted")
            .eq("auth_user_id", user.id)
            .maybeSingle();
          if (accepted) return NextResponse.redirect(new URL("/", url.origin), 303);
        }
      }
      return back("unavailable");
    }
    if (id && (await pendingInvitation(kind, null, invitation.email))?.id !== id) {
      return back("unavailable");
    }

    const supabase = await createClient();
    const destination = new URL(invitationDestination(kind), url.origin);
    const matchesAccount = (user: { id: string; email?: string } | null) =>
      !!user && user.email?.trim().toLowerCase() === invitation.email.trim().toLowerCase() &&
      (!invitation.auth_user_id || user.id === invitation.auth_user_id);

    const { data: { user } } = await supabase.auth.getUser();
    if (matchesAccount(user)) return NextResponse.redirect(destination, 303);

    if (!refresh) {
      if ((type !== "invite" && type !== "magiclink") || !/^[A-Za-z0-9._~-]{20,512}$/.test(token)) {
        return back("refresh");
      }
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: token, type });
      if (error) return back("refresh");
      if (!matchesAccount(data.user)) {
        await supabase.auth.signOut({ scope: "local" });
        return back("refresh");
      }
      return NextResponse.redirect(destination, 303);
    }

    const account = await findInvitationAccount(invitation.email);
    if (!account || account.has_school_access ||
      (invitation.auth_user_id && invitation.auth_user_id !== account.account_id)) {
      return back("unavailable");
    }

    // Reserve one email attempt per invitation per minute across server instances.
    const cutoff = new Date(Date.now() - 60_000).toISOString();
    const { data: reservation, error } = await supabaseAdmin.from(invitationTable(kind))
      .update({ updated_at: new Date().toISOString() })
      .eq("id", invitation.id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .lt("updated_at", cutoff)
      .select("id")
      .maybeSingle();
    if (error) return back("error");
    if (!reservation) return back("wait");

    const { error: mailError } = await sendOasisInvitation(invitation.email, {
      redirectTo: destination.toString(),
      invitationId: invitation.id,
      existingAccountId: account.account_id,
      data: { invitation_type: kind === "beta" ? "platform_beta" : "school" },
    });
    return back(mailError ? "error" : "sent");
  } catch {
    return back("error");
  }
}
