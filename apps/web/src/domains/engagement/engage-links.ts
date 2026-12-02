import type { PostId } from "@postific/shared";

/** The Engage inbox route (KSP-06). */
export const ENGAGE_PATH = "/engage";

/**
 * Where "View comments" and the Weekly Takeaways "Engage" button go. A post
 * adds `postId`, so Engage can open that post's comments once it reads the
 * parameter (the link is stable now; the Engage side is a separate ticket).
 * Callers build the link here and never spell the route themselves.
 */
export function engagePostHref(postId?: PostId): string {
  if (!postId) return ENGAGE_PATH;
  return `${ENGAGE_PATH}?postId=${encodeURIComponent(postId)}`;
}
