"use client";

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import DialogCloseButton from "@/app/components/DialogCloseButton";
import useModalFocus from "@/app/components/useModalFocus";
import { closeModalOnBackdropPress } from "@/lib/modal-backdrop";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";

type TotpFactor = {
  id: string;
  friendly_name?: string;
};

type TotpEnrollment = {
  factorId: string;
  qrCode: string;
  secret: string;
};

function qrCodeSource(value: string) {
  if (value.startsWith("data:")) return value;
  return `data:image/svg+xml;utf8,${encodeURIComponent(value)}`;
}

export default function AuthenticatorDialog({
  onFinish,
}: {
  onFinish: (verified: boolean) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [verifiedFactor, setVerifiedFactor] = useState<TotpFactor | null>(null);
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const titleId = useId();
  const descriptionId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const close = () => { if (!working) onFinish(false); };
  const focusRef = useModalFocus<HTMLDivElement>(true, close);

  useEffect(() => {
    if (!loading) inputRef.current?.focus({ preventScroll: true });
  }, [loading, verifiedFactor, enrollment]);

  const loadSecurityStatus = useCallback(async () => {
    setLoading(true);
    setStatusLoaded(false);
    setError("");
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      setVerifiedFactor(data.totp[0] ?? null);
      setStatusLoaded(true);
    } catch {
      setError("Your authenticator could not be loaded. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void loadSecurityStatus(), 0);
    return () => window.clearTimeout(timeout);
  }, [loadSecurityStatus]);

  async function startEnrollment() {
    setWorking(true);
    setError("");

    try {
      const supabase = createBrowserSupabaseClient();
      const factorsResult = await supabase.auth.mfa.listFactors();

      if (factorsResult.error) throw factorsResult.error;

      const staleFactors = factorsResult.data.all.filter(
        (factor) =>
          factor.factor_type === "totp" && factor.status === "unverified"
      );

      for (const factor of staleFactors) {
        const { error: removeError } = await supabase.auth.mfa.unenroll({
          factorId: factor.id,
        });
        if (removeError) throw removeError;
      }

      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "OASIS authenticator",
      });

      if (enrollError) throw enrollError;

      setEnrollment({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setCode("");
    } catch (enrollmentError) {
      setError(
        enrollmentError instanceof Error
          ? enrollmentError.message
          : "Authenticator setup could not be started."
      );
    } finally {
      setWorking(false);
    }
  }

  async function verifyAuthenticator(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    const factorId = enrollment?.factorId ?? verifiedFactor?.id;

    if (!factorId || !/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setWorking(true);
    setError("");

    try {
      const supabase = createBrowserSupabaseClient();
      const { error: verificationError } =
        await supabase.auth.mfa.challengeAndVerify({
          factorId,
          code,
        });

      if (verificationError) throw verificationError;

      onFinish(true);
    } catch (verificationError) {
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : "That code could not be verified."
      );
    } finally {
      setWorking(false);
    }
  }

  return createPortal(
    <div
      className="oasis-modal-backdrop fixed inset-0 z-[150] flex justify-center bg-black/45 p-3 backdrop-blur-sm sm:p-6"
      onPointerDown={(event) => closeModalOnBackdropPress(event, close)}
    >
      <div
        ref={focusRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="oasis-modal-surface w-full max-w-md rounded-3xl bg-white shadow-2xl"
      >
        <header className="oasis-modal-header flex items-start justify-between gap-3 rounded-t-3xl border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <h2 id={titleId} className="text-xl font-bold text-slate-900">Verify your account</h2>
            <p id={descriptionId} className="mt-1 text-sm text-slate-600">
              {verifiedFactor ? "Enter the six-digit code from your authenticator app to continue." : "Use an authenticator app to continue."}
            </p>
          </div>
          <DialogCloseButton label="Close account verification" onClose={close} busy={working} />
        </header>
        <div className="p-5">
          {loading ? (
            <p role="status" className="text-sm text-slate-600">Checking your authenticator…</p>
          ) : !statusLoaded ? (
            <button type="button" onClick={() => void loadSecurityStatus()} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">
              Try again
            </button>
          ) : !verifiedFactor && !enrollment ? (
            <button type="button" onClick={() => void startEnrollment()} disabled={working} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {working ? "Preparing…" : "Set up authenticator"}
            </button>
          ) : (
            <form onSubmit={verifyAuthenticator} className="space-y-4">
              {enrollment && (
                <div className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4">
                  <p className="text-sm font-semibold text-slate-900">Scan this code with your authenticator app.</p>
                  <Image src={qrCodeSource(enrollment.qrCode)} width={176} height={176} alt="OASIS authenticator QR code" unoptimized className="my-3 rounded-lg bg-[#fff] p-2" />
                  <p className="text-xs font-semibold text-slate-700">Manual setup key</p>
                  <p className="mt-1 break-all font-mono text-xs text-slate-700">{enrollment.secret}</p>
                </div>
              )}
              <label className="block text-sm font-semibold text-slate-700">
                6-digit authenticator code
                <input
                  ref={inputRef}
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                    setError("");
                  }}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  disabled={working}
                  className="mt-2 block w-full rounded-xl border border-slate-300 px-4 py-3 font-mono tracking-widest text-slate-900"
                />
              </label>
              <button type="submit" disabled={working || code.length !== 6} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {working ? "Verifying…" : "Verify and continue"}
              </button>
            </form>
          )}
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        </div>
      </div>
    </div>,
    document.body
  );
}
