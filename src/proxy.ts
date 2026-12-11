import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionRole } from "@/lib/session";

// Tout le site est privé, sauf la page de connexion et les routes du cron
// (protégées par leur propre secret CRON_SECRET). Le navigateur demande le manifeste sans cookie :
// il est public et ne contient que le nom et l'icône.
const PUBLIC_PATHS = ["/login", "/manifest.webmanifest"];
const PUBLIC_PREFIXES = ["/api/cron/"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const role = sessionRole(request.cookies.get(SESSION_COOKIE)?.value);
  if (role === "owner") return NextResponse.next();
  // Invité : lecture seule.
  if (role === "guest") {
    if (request.method === "GET" || request.method === "HEAD") return NextResponse.next();
    return NextResponse.json({ error: "Lecture seule" }, { status: 403 });
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // Exclut les fichiers statiques, les images, le worker MapLibre (public/maplibre/) et le service worker
  // des notifications (public/sw.js), qui ne contient rien de privé.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|maplibre/|sw\\.js$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
