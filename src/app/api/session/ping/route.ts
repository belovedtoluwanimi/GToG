import { getCurrentUser } from "@/lib/auth/session";

/**
 * "Still here": sent by the browser while someone is actively using a page, so reading or scrolling
 * without navigating still counts as activity for automatic sign-out.
 */
export async function POST() {
  const user = await getCurrentUser();
  return new Response(null, { status: user ? 204 : 401, headers: { "Cache-Control": "no-store" } });
}
