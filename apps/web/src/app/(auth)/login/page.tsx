import Link from "next/link";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { googleOAuthEnabled } from "@/lib/env";

import { LoginForm } from "./components/LoginForm";

export default function LoginPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>
          Manage your workspace&apos;s content and publishing schedule
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <LoginForm isGoogleEnabled={googleOAuthEnabled()} />

        {/* eslint-disable-next-line no-restricted-syntax -- T-097.1: file ini
            sudah dimigrasi ke komposisi Tailwind shadcn (ADR-097), bukan lagi
            HStack Astryx. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/forgot-password"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
          <Text variant="muted">
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Sign up
            </Link>
          </Text>
        </div>
      </CardContent>
    </Card>
  );
}
