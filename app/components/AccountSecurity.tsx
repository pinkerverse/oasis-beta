"use client";

import { useEffect, useState } from "react";

import AuthenticatorDialog from "@/app/components/AuthenticatorDialog";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";

export default function AccountSecurity({ mfaRequired }: { mfaRequired: boolean }) {
  const [hasAuthenticator, setHasAuthenticator] = useState<boolean | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      const { data, error } = await createBrowserSupabaseClient().auth.mfa.listFactors();
      if (error) throw error;
      if (active) setHasAuthenticator(data.totp.length > 0);
    }).catch(() => {
      if (active) setError("Your account security status could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  async function signOutOtherDevices() {
    setWorking(true);
    setError("");
    setMessage("");

    try {
      const { error } = await createBrowserSupabaseClient().auth.signOut({ scope: "others" });
      if (error) throw error;
      setMessage("Other OASIS sessions have been signed out.");
    } catch {
      setError("Other sessions could not be signed out. Please try again.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 p-5">
      <h3 className="text-lg font-bold text-slate-900">Account security</h3>
      <p className="mt-1 text-sm leading-6 text-slate-500">
        {hasAuthenticator
          ? "Your authenticator is set up. OASIS will ask for a code when a protected action requires it."
          : mfaRequired
            ? "Set up an authenticator to manage invitations, people, and permissions."
            : "Add an authenticator for extra protection, especially on shared school devices."}
      </p>

      {hasAuthenticator === false && (
        <button type="button" onClick={() => setShowSetup(true)} className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
          Set up authenticator
        </button>
      )}

      <div className="mt-5 border-t border-slate-200 pt-4">
        <button type="button" onClick={() => void signOutOtherDevices()} disabled={working} className="text-sm font-semibold text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-red-700 disabled:opacity-50">
          Sign out all other devices
        </button>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Use this immediately if a school device is lost or someone may still be signed in.
        </p>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
      {showSetup && <AuthenticatorDialog onFinish={(verified) => {
        setShowSetup(false);
        if (verified) {
          setHasAuthenticator(true);
          setMessage("Authenticator set up.");
        }
      }} />}
    </section>
  );
}
