import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const siteUrl = "https://www.useoasis.app";
const deliveryError = "The invitation email could not be sent.";

export async function sendOasisInvitation(
  email: string,
  options: {
    redirectTo: string;
    invitationId: string;
    existingAccountId?: string;
    data: Record<string, unknown> & { invitation_type: "platform_beta" | "school" };
  }
): Promise<{ data: { user: User | null }; error: Error | null }> {
  const apiKey = process.env.SMTP2GO_INVITE_API_KEY?.trim();
  if (!apiKey) return { data: { user: null }, error: new Error(deliveryError) };

  try {
    const template = await readFile(join(process.cwd(), "supabase/email-templates/invite.html"), "utf8");
    const verificationType = options.existingAccountId ? "magiclink" : "invite";
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
      type: verificationType,
      email,
      options: { redirectTo: options.redirectTo, data: options.data },
    });
    if (error) return { data: { user: null }, error };

    const token = data.properties?.hashed_token;
    if (!data.user || (options.existingAccountId && data.user.id !== options.existingAccountId) ||
      !token || !/^[A-Za-z0-9._~-]{20,512}$/.test(token)) {
      return { data: { user: null }, error: new Error(deliveryError) };
    }
    const beta = options.data.invitation_type === "platform_beta";
    const confirmation = new URL("/confirm-invitation", siteUrl);
    confirmation.searchParams.set("token_hash", token);
    confirmation.searchParams.set("type", verificationType);
    confirmation.searchParams.set("invitation", options.invitationId);
    if (beta) confirmation.searchParams.set("kind", "beta");

    const html = template
      .replace(/{{ if eq \.Data\.invitation_type "platform_beta" }}([\s\S]*?){{ else }}([\s\S]*?){{ end }}/g, (_, betaBody, schoolBody) =>
        beta ? betaBody : schoolBody
      )
      .replace(/href="\{\{ \.SiteURL \}\}\/confirm-invitation\?[^"]+"/g, `href="${confirmation.toString().replaceAll("&", "&amp;")}"`)
      .replace(/<a href=/g, "<a data-no-track href=");

    const response = await fetch("https://api.smtp2go.com/v3/email/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Smtp2go-Api-Key": apiKey,
      },
      body: JSON.stringify({
        sender: "OASIS <accounts@mail.useoasis.app>",
        to: [email],
        subject: "You’ve been invited to join OASIS",
        html_body: html,
        text_body: `Review and accept your OASIS invitation: ${confirmation}\n\nIf you were not expecting this invitation, you can ignore this email.`,
        custom_headers: [{ header: "Reply-To", value: "steffen@useoasis.app" }],
        fastaccept: false,
      }),
      signal: AbortSignal.timeout(12_000),
    });
    const result = await response.json();
    if (response.ok && result.data?.succeeded === 1 && result.data?.failed === 0) {
      return { data: { user: data.user }, error: null };
    }
  } catch {
    // Avoid including recipient details, credentials or invitation links in logs or responses.
  }
  return { data: { user: null }, error: new Error(deliveryError) };
}
