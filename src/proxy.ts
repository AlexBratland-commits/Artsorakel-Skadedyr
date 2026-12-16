import { NextResponse, type NextRequest } from "next/server";
import { lesTilgang, tilgangNektet, type Tilgang } from "@/lib/server/access";
import { erOffentlig, INNLOGGING, NOINDEX, tryggNeste } from "@/lib/server/beskyttelse";

/**
 * Passordbeskyttelse av hele Artsorakel, kontrollert på serveren for hver
 * forespørsel (Next.js 16: proxy.ts kjører i Node.js-runtime).
 *
 * - Sider og filer uten gyldig sesjon → videresendes til /logg-inn.
 * - API-er uten gyldig sesjon → 401, uten at forespørselen når API-et.
 * - Innlogget på /logg-inn → videre til siden brukeren ville til.
 *
 * Sesjonen er den signerte HttpOnly-cookien fra /api/tilgang
 * (src/lib/server/access.ts). API-ene sjekker den i tillegg selv, så
 * beskyttelsen ikke hviler på proxy-en alene.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const tilgang = sjekk(request);

  if (pathname === INNLOGGING && tilgang.ok && tilgang.kreves) {
    const neste = tryggNeste(request.nextUrl.searchParams.get("neste"));
    return noindex(NextResponse.redirect(new URL(neste, request.url)));
  }
  if (tilgang.ok || erOffentlig(pathname)) return noindex(NextResponse.next());

  if (pathname.startsWith("/api/")) return noindex(tilgangNektet());

  const til = new URL(INNLOGGING, request.url);
  til.search = "";
  til.searchParams.set("neste", `${pathname}${search}`);
  return noindex(NextResponse.redirect(til));
}

/** Leser sesjonen. Feil i oppsettet (f.eks. manglende hemmelighet) gir aldri tilgang. */
function sjekk(request: NextRequest): Tilgang {
  try {
    return lesTilgang(request);
  } catch {
    return { kreves: true, ok: false };
  }
}

function noindex<T extends NextResponse>(res: T): T {
  res.headers.set("X-Robots-Tag", NOINDEX);
  return res;
}

export const config = {
  // Alt unntatt byggets egne, statiske JS-/CSS-filer (trengs for å vise innloggingssiden).
  matcher: ["/((?!_next/static|_next/image).*)"],
};
