import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Optimistic check only: is there a session cookie at all? Pages and route
// handlers still verify the session (requireUser / getSession).
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

// Host-only areas. /live/* stays open: participants may join as guests.
export const config = {
  matcher: ["/dashboard/:path*"],
};
