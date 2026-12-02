-- T-330 (S-010, ADR-169 addendum): one stored follower count per connected
-- account per UTC day, filled by the analytics sync. No backfill.
--
-- RLS (ADR-141, ADR-167): same workspace-isolation policy as the sibling
-- analytics tables (T-017), so `withCurrentUser` reads and writes only the
-- workspaces the acting user is an active member of. `anon` and
-- `authenticated` get no other policy and are denied by default. The app
-- writes through the analytics repository inside `withCurrentUser`, which
-- sets the acting user id; the policy holds whether the app role bypasses RLS
-- or not (ADR-167).
--
-- Rollback:
--   DROP TABLE "analytics_daily_follower_counts";

-- CreateTable
CREATE TABLE "analytics_daily_follower_counts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "connected_account_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "followers_count" INTEGER NOT NULL,
    "captured_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analytics_daily_follower_counts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "analytics_daily_follower_counts_workspace_id_idx" ON "analytics_daily_follower_counts"("workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "analytics_daily_follower_counts_connected_account_id_day_key" ON "analytics_daily_follower_counts"("connected_account_id", "day");

-- AddForeignKey
ALTER TABLE "analytics_daily_follower_counts" ADD CONSTRAINT "analytics_daily_follower_counts_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_daily_follower_counts" ADD CONSTRAINT "analytics_daily_follower_counts_connected_account_id_fkey" FOREIGN KEY ("connected_account_id") REFERENCES "workspace_connected_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS: enable plus the workspace-isolation policy (pattern of T-017).
ALTER TABLE "analytics_daily_follower_counts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "analytics_daily_follower_counts_workspace_isolation"
  ON "analytics_daily_follower_counts"
  FOR ALL
  USING (
    "workspace_id" IN (
      SELECT wm."workspace_id"
      FROM "workspace_members" wm
      WHERE wm."user_id" = current_setting('app.current_user_id', true)
        AND wm."status" = 'active'
    )
  );
