import { asPostId, type PostId } from "@postific/shared";

/** The Engage inbox route (KSP-06). */
export const ENGAGE_PATH = "/engage";

/**
 * Where "View comments" and the Weekly Takeaways "Engage" button go. A post
 * adds `postId`; Engage reads it back with `parseEngagePostId` (T-334).
 * Callers build the link here and never spell the route themselves.
 */
export function engagePostHref(postId?: PostId): string {
  if (!postId) return ENGAGE_PATH;
  return `${ENGAGE_PATH}?postId=${encodeURIComponent(postId)}`;
}

const POST_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Reads the `postId` search param of `/engage` (T-334). Anything that is not
 * one post id (missing, repeated, empty, not a UUID) gives `null`, so the page
 * opens the plain inbox without an error. Whether the post belongs to the
 * workspace is decided later by the service, never here.
 */
export function parseEngagePostId(
  value: string | string[] | undefined,
): PostId | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return POST_ID_PATTERN.test(trimmed) ? asPostId(trimmed.toLowerCase()) : null;
}
