"use client";

import { useState } from "react";
import Link from "next/link";

import { authClient } from "@/lib/better-auth/client";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";

/** Cooldown UX murni client-side, pola sama `AcceptInviteForm.tsx` (T-110). */
const RESEND_COOLDOWN_SECONDS = 30;

export function VerifyEmailCard({ email }: { email: string }) {
  const [error, setError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  function startResendCooldown() {
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
    const interval = setInterval(() => {
      setResendCooldown((current) => {
        if (current <= 1) {
          clearInterval(interval);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
  }

  async function handleResend() {
    setError(null);
    setIsResending(true);

    const { error: resendError } = await authClient.sendVerificationEmail({
      email,
      callbackURL: "/publish",
    });

    setIsResending(false);

    if (resendError) {
      setError(
        resendError.message ??
          "Could not resend the verification email. Try again.",
      );
      return;
    }

    startResendCooldown();
  }

  return (
    <>
      <Text variant="h3">Verify your email</Text>
      <Text variant="muted">
        We sent a verification link to{" "}
        <strong className="font-semibold text-foreground">{email}</strong>.
        Click the link to activate your account.
      </Text>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      ) : null}

      <Button
        className="w-full"
        disabled={isResending || resendCooldown > 0}
        onClick={handleResend}
      >
        {isResending ? <Spinner /> : null}
        {resendCooldown > 0
          ? `Resend email (${resendCooldown}s)`
          : "Resend email"}
      </Button>

      <Text variant="muted">
        Wrong email address?{" "}
        <Link
          href="/register"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Back to sign up
        </Link>
      </Text>
    </>
  );
}
