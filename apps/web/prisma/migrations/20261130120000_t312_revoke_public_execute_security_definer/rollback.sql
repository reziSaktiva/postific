-- Rollback for T-312.3 (KI-110). NOT run by `prisma migrate`; apply by hand only.
-- Restores the exact grants read from staging (ndcrkzqgqukqfmekgoze) on 2026-11-30:
--   lookups: postgres, anon, authenticated, service_role, app_runtime (no PUBLIC)
--   helpers: postgres, PUBLIC, anon, authenticated, service_role (no explicit app_runtime)
-- Re-opens the Data API exposure; use only to recover from a broken flow.
-- Order: migration.sql was applied by hand, so until the staging deploy runs it (or
-- `prisma migrate resolve --applied` records it) a deploy re-applies it and undoes this rollback.

GRANT EXECUTE ON FUNCTION "public"."analytics_list_active_connected_accounts"() TO "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."import_list_accounts_for_periodic_sync"() TO "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."webhook_find_account_owner_by_outstand_account_id"(text) TO "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."webhook_find_post_targets_by_outstand_post_id"(text) TO "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."current_user_email"() TO PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."current_user_workspace_ids"() TO PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."has_accepted_invitation"(uuid, text, text) TO PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."is_first_member_of_workspace"(uuid) TO PUBLIC, "anon", "authenticated";

-- app_runtime had no explicit grant on the four helpers (it reached them through PUBLIC).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
    REVOKE EXECUTE ON FUNCTION "public"."current_user_email"() FROM "app_runtime";
    REVOKE EXECUTE ON FUNCTION "public"."current_user_workspace_ids"() FROM "app_runtime";
    REVOKE EXECUTE ON FUNCTION "public"."has_accepted_invitation"(uuid, text, text) FROM "app_runtime";
    REVOKE EXECUTE ON FUNCTION "public"."is_first_member_of_workspace"(uuid) FROM "app_runtime";
  END IF;
END
$$;
