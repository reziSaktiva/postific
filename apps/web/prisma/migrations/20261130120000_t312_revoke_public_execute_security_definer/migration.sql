-- T-312.3 (KI-110): close the Data API (/rest/v1/rpc) exposure of eight
-- SECURITY DEFINER functions (Supabase lints 0028 and 0029). Decision: T-312.2.
-- Details and the findings table live in project-os/tickets/known-issues.md § T-312.
-- Only privileges change here: no function body, owner, or SECURITY mode is touched.
-- Every statement is idempotent (REVOKE/GRANT can be re-run).
-- Rollback: rollback.sql in this folder (restores the grants read from staging on 2026-11-30).
-- Lesson of 20260925094500_restore_webhook_lookup_privileges: grants are re-asserted
-- explicitly after each REVOKE, so no later step can leave app_runtime without EXECUTE.

-- 1. System lookups: only app_runtime (and service_role, untouched) may execute.
REVOKE EXECUTE ON FUNCTION "public"."analytics_list_active_connected_accounts"() FROM PUBLIC, "anon", "authenticated";
REVOKE EXECUTE ON FUNCTION "public"."import_list_accounts_for_periodic_sync"() FROM PUBLIC, "anon", "authenticated";
REVOKE EXECUTE ON FUNCTION "public"."webhook_find_account_owner_by_outstand_account_id"(text) FROM PUBLIC, "anon", "authenticated";
REVOKE EXECUTE ON FUNCTION "public"."webhook_find_post_targets_by_outstand_post_id"(text) FROM PUBLIC, "anon", "authenticated";

-- 2. RLS helpers: remove PUBLIC and anon; authenticated (Realtime, sign-in, invitations)
--    and app_runtime keep EXECUTE explicitly, because PUBLIC was what app_runtime relied on.
REVOKE EXECUTE ON FUNCTION "public"."current_user_email"() FROM PUBLIC, "anon";
REVOKE EXECUTE ON FUNCTION "public"."current_user_workspace_ids"() FROM PUBLIC, "anon";
REVOKE EXECUTE ON FUNCTION "public"."has_accepted_invitation"(uuid, text, text) FROM PUBLIC, "anon";
REVOKE EXECUTE ON FUNCTION "public"."is_first_member_of_workspace"(uuid) FROM PUBLIC, "anon";

GRANT EXECUTE ON FUNCTION "public"."current_user_email"() TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."current_user_workspace_ids"() TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."has_accepted_invitation"(uuid, text, text) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."is_first_member_of_workspace"(uuid) TO "authenticated";

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
    GRANT EXECUTE ON FUNCTION "public"."analytics_list_active_connected_accounts"() TO "app_runtime";
    GRANT EXECUTE ON FUNCTION "public"."import_list_accounts_for_periodic_sync"() TO "app_runtime";
    GRANT EXECUTE ON FUNCTION "public"."webhook_find_account_owner_by_outstand_account_id"(text) TO "app_runtime";
    GRANT EXECUTE ON FUNCTION "public"."webhook_find_post_targets_by_outstand_post_id"(text) TO "app_runtime";
    GRANT EXECUTE ON FUNCTION "public"."current_user_email"() TO "app_runtime";
    GRANT EXECUTE ON FUNCTION "public"."current_user_workspace_ids"() TO "app_runtime";
    GRANT EXECUTE ON FUNCTION "public"."has_accepted_invitation"(uuid, text, text) TO "app_runtime";
    GRANT EXECUTE ON FUNCTION "public"."is_first_member_of_workspace"(uuid) TO "app_runtime";
  END IF;
END
$$;
