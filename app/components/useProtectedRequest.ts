"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export default function useProtectedRequest() {
  const [verificationOpen, setVerificationOpen] = useState(false);
  const pending = useRef<{ promise: Promise<boolean>; resolve: (verified: boolean) => void } | null>(null);

  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.resolve(false);
      pending.current = null;
    };
  }, []);

  const finishVerification = useCallback((verified: boolean) => {
    pending.current?.resolve(verified);
    pending.current = null;
    setVerificationOpen(false);
  }, []);

  const request = useCallback(async (url: string, init?: RequestInit) => {
    const send = async () => {
      try {
        const response = await fetch(url, init);
        const result = await response.json().catch(() => ({}));
        return { ok: response.ok, result, verificationRequired: response.status === 428 && result?.code === "mfa_required", verificationCancelled: false };
      } catch {
        return { ok: false, result: {}, verificationRequired: false, verificationCancelled: false };
      }
    };

    const initial = await send();
    if (!initial.verificationRequired || !mounted.current) return initial;

    if (!pending.current) {
      let resolvePrompt!: (verified: boolean) => void;
      const promise = new Promise<boolean>((resolve) => { resolvePrompt = resolve; });
      pending.current = { promise, resolve: resolvePrompt };
      setVerificationOpen(true);
    }
    // These endpoints refuse the request before taking any action when MFA is needed.
    return await pending.current.promise ? send() : { ...initial, verificationCancelled: true };
  }, []);

  return { request, verificationOpen, finishVerification };
}
