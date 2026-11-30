import { redirect } from "next/navigation";

import { getCachedSession } from "@/lib/better-auth/session";

/**
 * Root route (`/`, T-315, ADR-168): Publish is the default page after
 * sign-in, so `/` only forwards. The Home screen (KSP-01, T-042) was removed
 * because Analyze already shows every number it showed. Redirects elsewhere
 * (proxy, onboarding, workspace switch) still target `/` and land on
 * `/publish` through this one redirect.
 *
 * No data is fetched here (AGENTS.md rule 3). The proxy already sends a
 * visitor without a session to `/login`; the check below is a second layer.
 */
export default async function Page() {
  const session = await getCachedSession();
  if (!session) {
    redirect("/login");
  }
  redirect("/publish");
}
