# OASIS authentication email setup

## Sending identity

- Sending domain: `mail.useoasis.app`
- Sender name: `OASIS`
- Sender address: `accounts@mail.useoasis.app`
- Invite subject: `You’ve been invited to join OASIS`

## Supabase configuration

1. Set the Auth Site URL to `https://www.useoasis.app`.
2. Keep `https://www.useoasis.app/accept-invitation` in the redirect allow list.
3. Connect the verified Resend domain as the custom email provider.
4. In **Invite user → Source**, select all existing body content and replace it
   with the complete contents of `invite.html`. Do not append it to the old
   template. Use the subject above, save, then reload the editor to verify the
   saved body contains one HTML document and one invitation card.
5. Disable provider click tracking for authentication email links.

The invitation template links to `/confirm-invitation` with the Supabase token
hash. That page requires a deliberate second click before the one-time token is
verified, reducing the chance that an automated school email scanner consumes
the invitation.

## Release check

Auth email templates are deployed in Supabase, separately from the Next.js/Vercel
application. A Git commit or Vercel deployment alone does not update the live
email body. Treat `invite.html` as the canonical source for a full replacement.

Check both school and platform-beta variants: each rendered email must contain
one invitation heading and one action button. The beta link retains `kind=beta`;
both variants retain the `/confirm-invitation` scanner-protection step. Supabase's
HTML preview may display Go-template conditionals literally, so preview text is
not evidence that both conditional branches will be sent.

On 9 December 2026, the live body was found to contain an old school invitation
followed by the current template. This caused two cards in one email, rather than
two separate invitation sends. Replace the full body when publishing revisions.

Test one new invitation with each of the following before a wider beta:

- a personal Gmail address;
- a Microsoft/Outlook address;
- a school-managed address.

Confirm the provider reports each message as delivered and that the OASIS
acceptance flow reaches the correct school and class.
