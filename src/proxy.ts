import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/tickets", "/orders", "/account", "/organizer", "/checkout", "/admin"];

/**
 * Optimistic auth gate: redirects obviously signed-out visitors away from private areas before
 * rendering. Real authorization happens in every page, action and query (see lib/auth/session.ts).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const headers = new Headers(request.headers);
  headers.set("x-grove-path", pathname + search);

  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !request.cookies.has("grove_session")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/|brand/|icon.svg|apple-icon|opengraph-image|robots.txt|sitemap.xml).*)"],
};
