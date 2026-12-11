import { Resend } from "resend";

const invitationAddress = "accounts@mail.useoasis.app";
// Keep automatic responses to forwarded copies out of the invitation reply route.
const forwardingSender = "OASIS replies <invite-forwarder@mail.useoasis.app>";
const replyMailbox = "steffen@useoasis.app";

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_INVITE_FORWARDING_API_KEY;
  const webhookSecret = process.env.RESEND_INVITE_FORWARDING_WEBHOOK_SECRET;
  if (!apiKey || !webhookSecret) {
    return new Response(null, { status: 503 });
  }

  const id = request.headers.get("svix-id");
  const timestamp = request.headers.get("svix-timestamp");
  const signature = request.headers.get("svix-signature");
  if (!id || !timestamp || !signature) {
    return new Response(null, { status: 401 });
  }

  const resend = new Resend(apiKey);
  const payload = await request.text();
  let event;
  try {
    event = resend.webhooks.verify({
      payload,
      headers: { id, timestamp, signature },
      webhookSecret,
    });
  } catch {
    return new Response(null, { status: 401 });
  }

  if (event.type !== "email.received") {
    return new Response(null, { status: 204 });
  }

  const { data } = event;
  // The SMTP envelope identifies the recipient. The message's To header is sender-controlled.
  if (!Array.isArray(data?.received_for) || typeof data.email_id !== "string") {
    return new Response(null, { status: 422 });
  }
  if (!data.received_for.some((address) => address.toLowerCase() === invitationAddress)) {
    return new Response(null, { status: 204 });
  }

  const result = await resend.emails.receiving.forward(
    {
      emailId: data.email_id,
      from: forwardingSender,
      to: replyMailbox,
      passthrough: false,
      text: "A reply to an OASIS invitation is attached as the original message.",
    },
    { idempotencyKey: `oasis-invite-reply/${data.email_id}` },
  );

  return new Response(null, { status: result.error ? 502 : 204 });
}
