import { NextResponse, type NextRequest } from "next/server";

// The private dashboard and its APIs exist only where the server is explicitly set up for them (AMBIENTAR_DASHBOARD=on, e.g. in .env.local).
// The public website deployment never sets it, so these paths answer 404 there. Real login comes with the production phase.
export function middleware(req: NextRequest) {
  if (process.env.AMBIENTAR_DASHBOARD === "on") return NextResponse.next();
  const url = req.nextUrl.clone(); url.pathname = "/_not-found";
  return NextResponse.rewrite(url, { status: 404 });
}
export const config = { matcher: ["/dashboard/:path*", "/api/dashboard/:path*", "/api/webhooks/:path*", "/api/studio/:path*", "/api/worker/:path*", "/api/auth/:path*", "/auth/:path*", "/entrar"] };
