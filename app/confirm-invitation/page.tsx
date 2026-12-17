import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { isInvitationId } from "@/lib/invitation-continuation";

export const metadata: Metadata = {
  title: "Confirm your invitation · OASIS",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

function singleValue(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

function isValidTokenHash(value: string) {
  return (
    value.length >= 20 &&
    value.length <= 512 &&
    /^[A-Za-z0-9._~-]+$/.test(value)
  );
}

export default async function ConfirmInvitationPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const query = await searchParams;
  const tokenHash = singleValue(query.token_hash);
  const kind = singleValue(query.kind) === "beta" ? "beta" : "school";
  const invitationId = singleValue(query.invitation);
  const type = singleValue(query.type);
  const status = singleValue(query.status);
  const legacyRecovery = status === "legacy" || status === "legacy-sent";
  const resumable = isInvitationId(invitationId);
  const hasToken = isValidTokenHash(tokenHash) && (type === "invite" || (resumable && type === "magiclink"));
  const destination = kind === "beta" ? "/accept-invitation?kind=beta" : "/accept-invitation";
  const legacyHref = !resumable && hasToken
    ? `/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=invite&next=${encodeURIComponent(destination)}`
    : "";
  const button = "mt-6 block w-full rounded-xl bg-slate-900 px-4 py-3 text-center font-semibold text-white transition hover:bg-slate-700";
  const notices = new Map([
    ["refresh", "That verification link has already been used or has expired. If your signup is still pending, you can request a fresh email below."],
    ["sent", "Check your inbox for a fresh verification link. It goes to the email address on this invitation."],
    ["wait", "Please wait a minute before requesting another verification link."],
    ["error", "OASIS could not finish that request. Please try again in a minute."],
  ]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-cyan-50 via-slate-50 to-indigo-100 px-5 py-10">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="bg-gradient-to-r from-cyan-50 via-white to-indigo-50 px-7 pb-6 pt-7">
          <div className="relative mx-auto h-20 w-32">
            <Image
              src="/oasis-logo.png"
              alt="OASIS"
              fill
              sizes="128px"
              className="object-contain"
              priority
            />
          </div>
        </div>

        <div className="px-7 pb-8 pt-6">
          {(resumable && status !== "unavailable") || legacyHref ? (
            <>
              <p className="text-sm font-semibold text-cyan-800">
                {kind === "beta" ? "Secure OASIS beta invitation" : "Secure school invitation"}
              </p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">You’ve been invited to OASIS</h1>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Continue to confirm your email and finish setting up your account. You can reopen this invitation while your signup is pending.
              </p>
              {notices.get(status) && <p role="status" className="mt-4 rounded-xl bg-cyan-50 p-3 text-sm text-cyan-900">{notices.get(status)}</p>}

              {resumable ? (
                <form action="/auth/confirm" method="post">
                  <input type="hidden" name="invitation" value={invitationId} />
                  <input type="hidden" name="kind" value={kind} />
                  {hasToken && <>
                    <input type="hidden" name="type" value={type} />
                    <input type="hidden" name="token_hash" value={tokenHash} />
                  </>}
                  <button type="submit" name="action" value={hasToken ? "continue" : "refresh"} className={button}>
                    {hasToken ? "Continue securely" : "Email a fresh verification link"}
                  </button>
                </form>
              ) : (
                <a href={legacyHref} rel="nofollow" className={button}>Accept invitation securely</a>
              )}
            </>
          ) : legacyRecovery ? (
            <>
              <h1 className="text-2xl font-bold text-slate-900">Continue your invitation</h1>
              {status === "legacy-sent" ? (
                <p role="status" className="mt-3 text-sm leading-6 text-slate-600">
                  If there’s a pending invitation for that address, a fresh link will arrive by email. Check your inbox or try again in a minute.
                </p>
              ) : (
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  This verification link has already been used or has expired. Enter the email address you were invited with to continue an unfinished signup.
                </p>
              )}
              <form action="/auth/confirm" method="post" className="mt-4">
                <input type="hidden" name="kind" value={kind} />
                <label className="block text-sm font-semibold text-slate-700">
                  Invited email address
                  <input name="email" type="email" autoComplete="email" required maxLength={254} className="mt-1 block w-full rounded-xl border border-slate-300 px-4 py-3" />
                </label>
                <button type="submit" name="action" value="refresh" className={button}>Email a fresh verification link</button>
              </form>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-amber-700">Invitation unavailable</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">This invitation is no longer pending</h1>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                If you already chose a password, sign in with the same email to pick up where you left off. Otherwise, ask the person who invited you for a fresh invitation.
              </p>
            </>
          )}

          <p className="mt-6 text-center text-xs leading-5 text-slate-500">
            Already have access?{" "}
            <Link href="/login" className="font-semibold text-slate-700 underline">
              Sign in to OASIS
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
