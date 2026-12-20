import { NextResponse, type NextRequest } from 'next/server';

const H2H_PATH = /^\/h2h\/[^/]+\/[^/]+\/?$/;

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith('/rank/')) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  if (pathname === '/threats' || pathname.startsWith('/threats/')) {
    return NextResponse.redirect(new URL('/#threats', req.url));
  }
  if (pathname === '/effective-ownership' || pathname.startsWith('/effective-ownership/')) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  // Bare /rivals was folded into the home dashboard. /rivals/<leagueId> is a
  // real route that /leagues links to, so it must not be redirected.
  if (pathname === '/rivals' || pathname === '/rivals/') {
    return NextResponse.redirect(new URL('/#rivals', req.url));
  }
  // /h2h/<a>/<b> is served by the static /h2h shell; the view parses the ids
  // from window.location.pathname. Sidesteps a next-on-pages bug where the
  // edge-runtime dynamic route's RSC flight payload is chunked mid-string,
  // breaking the JS parser at hydration (issue #194).
  if (H2H_PATH.test(pathname)) {
    return NextResponse.rewrite(new URL('/h2h', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/rank/:path*',
    '/threats',
    '/threats/:path*',
    '/effective-ownership',
    '/effective-ownership/:path*',
    '/rivals',
    '/h2h/:path*',
  ],
};
